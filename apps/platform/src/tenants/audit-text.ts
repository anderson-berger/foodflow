// A auditoria em português: a ação e um resumo do `details`.
import type { PlatformAuditEntry } from '@foodflow/contracts';

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  plan: 'Plano',
  storeModel: 'Modelo',
  notes: 'Observações',
};

const MAX_VALUE = 40;

export function modelLabel(model: string): string {
  return model === 'custom' ? 'Custom' : 'Standard';
}

function show(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'vazio';
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  const text = field === 'storeModel' ? modelLabel(raw) : raw;
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE)}…` : text;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function updateSummary(details: Record<string, unknown>): string | null {
  const before = asRecord(details.before);
  const after = asRecord(details.after);
  // A API guarda todo campo enviado; aqui só aparece o que mudou de fato.
  const lines = Object.keys(after)
    .filter((field) => show(field, before[field]) !== show(field, after[field]))
    .map(
      (field) =>
        `${FIELD_LABELS[field] ?? field}: ${show(field, before[field])} → ${show(field, after[field])}`,
    );
  return lines.length > 0 ? lines.join('; ') : null;
}

export interface AuditText {
  action: string;
  summary: string | null;
}

export function auditText({
  action,
  details,
}: Pick<PlatformAuditEntry, 'action' | 'details'>): AuditText {
  switch (action) {
    case 'tenant.create': {
      const parts = [
        typeof details.slug === 'string' ? `Endereço: ${details.slug}` : null,
        typeof details.ownerEmail === 'string' ? `Dono: ${details.ownerEmail}` : null,
      ].filter((part) => part !== null);
      return { action: 'Cadastrou o restaurante', summary: parts.join('; ') || null };
    }
    case 'tenant.update':
      return { action: 'Editou os dados', summary: updateSummary(details) };
    case 'tenant.suspend':
      return { action: 'Suspendeu o restaurante', summary: null };
    case 'tenant.reactivate':
      return { action: 'Reativou o restaurante', summary: null };
    case 'invite.create':
      return {
        action:
          details.purpose === 'password_reset'
            ? 'Gerou o link de redefinição de senha do dono'
            : 'Gerou o link de primeiro acesso do dono',
        summary: null,
      };
    case 'support.enter':
      return { action: 'Entrou como suporte', summary: null };
    case 'support.leave':
      return { action: 'Saiu do suporte', summary: null };
    default:
      // Ação que esta tela ainda não conhece: mostra o código, sem inventar texto.
      return { action, summary: null };
  }
}
