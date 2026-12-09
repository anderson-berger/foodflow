// Validação do cadastro e da edição no front, com os contratos da API (spec 010, seção 8).
import { ApiError } from '@foodflow/api-client';
import {
  CreateTenantInput,
  UpdateTenantInput,
  type PlatformTenantDetail,
  type StoreModel,
} from '@foodflow/contracts';
import { SLUG_MESSAGES, slugIssue } from './slug';

export interface NewTenantForm {
  name: string;
  slug: string;
  plan: string;
  storeModel: StoreModel;
  notes: string;
  ownerName: string;
  ownerEmail: string;
}

export type FieldErrors = Partial<Record<keyof NewTenantForm, string>>;

export const emptyForm = (): NewTenantForm => ({
  name: '',
  slug: '',
  plan: '',
  storeModel: 'standard',
  notes: '',
  ownerName: '',
  ownerEmail: '',
});

const REQUIRED: Partial<Record<keyof NewTenantForm, string>> = {
  name: 'Informe o nome (de 2 a 80 letras).',
  ownerName: 'Informe o nome do dono (de 2 a 80 letras).',
  ownerEmail: 'Informe um e-mail válido.',
  plan: 'O plano pode ter até 40 letras.',
  notes: 'As observações podem ter até 2000 letras.',
};

const blankToNull = (text: string) => (text.trim() === '' ? null : text);

const asField = (path: string): keyof NewTenantForm | undefined =>
  path in emptyForm() ? (path as keyof NewTenantForm) : undefined;

/** O slug é conferido à parte para dizer "reservado" antes de enviar. */
export function validateNewTenant(
  form: NewTenantForm,
): { ok: true; value: CreateTenantInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const issue = slugIssue(form.slug);
  if (issue) errors.slug = SLUG_MESSAGES[issue];

  const parsed = CreateTenantInput.safeParse({
    ...form,
    plan: blankToNull(form.plan),
    notes: blankToNull(form.notes),
  });
  if (!parsed.success) {
    for (const { path } of parsed.error.issues) {
      const field = asField(String(path[0]));
      if (field && field !== 'slug' && !errors[field])
        errors[field] = REQUIRED[field] ?? 'Valor inválido.';
    }
  }
  if (parsed.success && Object.keys(errors).length === 0) return { ok: true, value: parsed.data };
  return { ok: false, errors };
}

export interface EditForm {
  name: string;
  plan: string;
  storeModel: StoreModel;
  notes: string;
}

export const editFormOf = (tenant: PlatformTenantDetail): EditForm => ({
  name: tenant.name,
  plan: tenant.plan ?? '',
  storeModel: tenant.storeModel,
  notes: tenant.notes ?? '',
});

export function validateEdit(
  form: EditForm,
): { ok: true; value: UpdateTenantInput } | { ok: false; errors: FieldErrors } {
  const parsed = UpdateTenantInput.safeParse({
    name: form.name,
    plan: blankToNull(form.plan),
    storeModel: form.storeModel,
    notes: blankToNull(form.notes),
  });
  if (parsed.success) return { ok: true, value: parsed.data };
  const errors: FieldErrors = {};
  for (const { path } of parsed.error.issues) {
    const field = asField(String(path[0]));
    if (field && !errors[field]) errors[field] = REQUIRED[field] ?? 'Valor inválido.';
  }
  return { ok: false, errors };
}

/** Erros da API que pertencem a um campo do formulário. */
export function apiFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError)) return {};
  if (error.code === 'slug_taken') return { slug: 'Este endereço já está em uso. Escolha outro.' };
  if (error.code === 'slug_reserved') return { slug: SLUG_MESSAGES.reserved };
  if (error.code !== 'validation_failed') return {};
  const errors: FieldErrors = {};
  for (const { path } of error.details ?? []) {
    const field = asField(path);
    if (field)
      errors[field] =
        field === 'slug' ? SLUG_MESSAGES.invalid : (REQUIRED[field] ?? 'Valor inválido.');
  }
  return errors;
}
