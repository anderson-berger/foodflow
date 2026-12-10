<script setup lang="ts">
import { ApiError } from '@foodflow/api-client';
import type { InviteLink, PlatformTenantDetail } from '@foodflow/contracts';
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../boot/api';
import InviteBox from '../components/InviteBox.vue';
import { errorMessage } from '../errors';
import { auditText, modelLabel } from '../tenants/audit-text';
import { formatDateTime } from '../tenants/format';
import { lastOrderText } from '../tenants/situation-text';
import {
  apiFieldErrors,
  editFormOf,
  validateEdit,
  type EditForm,
  type FieldErrors,
} from '../tenants/tenant-form';

const route = useRoute();
const id = String(route.params.id);

const tenant = ref<PlatformTenantDetail | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const actionError = ref<string | null>(null);

const editing = ref(false);
const form = ref<EditForm>({ name: '', plan: '', storeModel: 'standard', notes: '' });
const errors = ref<FieldErrors>({});
const saving = ref(false);

const confirming = ref(false);
const changingStatus = ref(false);

/** O link gerado fica só nesta variável. */
const invite = ref<InviteLink | null>(null);
const inviting = ref(false);

const supporting = ref(false);
const SUPPORT_ERRORS: Partial<Record<string, string>> = {
  already_member: 'Sua conta já é da equipe deste restaurante. Entre no admin com ela.',
  invalid_status: 'Reative o restaurante antes de entrar como suporte.',
};

const suspended = computed(() => tenant.value?.status === 'suspended');
const audit = computed(() =>
  (tenant.value?.audit ?? []).map((entry) => ({ entry, ...auditText(entry) })),
);

async function load() {
  try {
    tenant.value = await api.getTenant(id);
    loadError.value = null;
  } catch (error) {
    loadError.value = errorMessage(error);
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function startEdit() {
  if (!tenant.value) return;
  form.value = editFormOf(tenant.value);
  errors.value = {};
  editing.value = true;
}

async function save() {
  actionError.value = null;
  const checked = validateEdit(form.value);
  errors.value = checked.ok ? {} : checked.errors;
  if (!checked.ok) return;
  saving.value = true;
  try {
    await api.updateTenant(id, checked.value);
    editing.value = false;
    await load();
  } catch (error) {
    errors.value = apiFieldErrors(error);
    if (Object.keys(errors.value).length === 0) actionError.value = errorMessage(error);
  } finally {
    saving.value = false;
  }
}

async function changeStatus() {
  if (!tenant.value) return;
  actionError.value = null;
  changingStatus.value = true;
  try {
    await (suspended.value ? api.reactivateTenant(id) : api.suspendTenant(id));
    confirming.value = false;
    await load();
  } catch (error) {
    confirming.value = false;
    actionError.value = errorMessage(error);
  } finally {
    changingStatus.value = false;
  }
}

async function changeSupport(enter: boolean) {
  actionError.value = null;
  supporting.value = true;
  try {
    await (enter ? api.enterSupport(id) : api.leaveSupport(id));
    await load();
  } catch (error) {
    const code = error instanceof ApiError ? error.code : undefined;
    actionError.value = (code && SUPPORT_ERRORS[code]) || errorMessage(error);
  } finally {
    supporting.value = false;
  }
}

async function generateInvite() {
  actionError.value = null;
  inviting.value = true;
  try {
    invite.value = await api.createOwnerInvite(id);
    await load();
  } catch (error) {
    actionError.value = errorMessage(error);
  } finally {
    inviting.value = false;
  }
}
</script>

<template>
  <q-page class="q-pa-md">
    <div class="page-narrow">
      <q-btn flat dense color="primary" icon="arrow_back" label="Restaurantes" to="/restaurantes" />

      <div v-if="loading" class="text-center q-pa-lg"><q-spinner size="32px" /></div>
      <q-banner v-else-if="loadError" class="bg-red-1 text-negative q-mt-md" role="alert">
        {{ loadError }}
      </q-banner>

      <template v-else-if="tenant">
        <div class="row items-center no-wrap q-mt-sm q-mb-md">
          <h1 class="col text-h5 q-my-none wrap">{{ tenant.name }}</h1>
          <q-badge v-if="suspended" color="negative" label="Suspenso" data-test="status" />
          <q-badge v-else color="positive" label="Ativo" data-test="status" />
        </div>

        <q-banner v-if="actionError" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ actionError }}
        </q-banner>

        <q-card flat bordered class="q-mb-md">
          <q-card-section class="row items-center">
            <div class="col text-subtitle1 text-weight-medium">Dados</div>
            <q-btn
              v-if="!editing"
              flat
              color="primary"
              label="Editar"
              data-test="edit"
              @click="startEdit"
            />
          </q-card-section>
          <q-card-section v-if="!editing" class="q-pt-none">
            <q-list dense>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Endereço</q-item-label>
                  <q-item-label class="wrap">
                    {{ tenant.slug }} ·
                    <a :href="tenant.storeUrl" target="_blank" rel="noopener">Abrir loja</a>
                  </q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Plano</q-item-label>
                  <q-item-label>{{ tenant.plan ?? '—' }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Modelo</q-item-label>
                  <q-item-label>{{ modelLabel(tenant.storeModel) }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Observações</q-item-label>
                  <q-item-label class="wrap" style="white-space: pre-wrap">{{
                    tenant.notes ?? '—'
                  }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Cadastrado em</q-item-label>
                  <q-item-label>{{ formatDateTime(tenant.createdAt) }}</q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
          <q-card-section v-else class="q-pt-none">
            <q-form class="column q-gutter-y-md" greedy @submit="save">
              <q-input
                v-model="form.name"
                outlined
                label="Nome"
                :error="!!errors.name"
                :error-message="errors.name"
                data-test="edit-name"
              />
              <q-input
                v-model="form.plan"
                outlined
                label="Plano"
                :error="!!errors.plan"
                :error-message="errors.plan"
              />
              <q-btn-toggle
                v-model="form.storeModel"
                no-caps
                unelevated
                toggle-color="primary"
                color="grey-3"
                text-color="grey-9"
                :options="[
                  { label: 'Standard', value: 'standard' },
                  { label: 'Custom', value: 'custom' },
                ]"
              />
              <q-input
                v-model="form.notes"
                outlined
                type="textarea"
                autogrow
                label="Observações"
                :error="!!errors.notes"
                :error-message="errors.notes"
              />
              <div class="q-gutter-sm">
                <q-btn
                  type="submit"
                  color="primary"
                  label="Salvar"
                  :loading="saving"
                  data-test="save"
                />
                <q-btn flat color="primary" label="Cancelar" @click="editing = false" />
              </div>
            </q-form>
          </q-card-section>
        </q-card>

        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">Dono</div>
            <div v-if="tenant.owner" class="q-mt-xs">
              <div>{{ tenant.owner.name }}</div>
              <div class="text-grey-8 wrap">{{ tenant.owner.email }}</div>
            </div>
            <div v-else class="text-grey-8 q-mt-xs">Este restaurante ainda não tem dono.</div>
          </q-card-section>
          <q-card-actions v-if="tenant.owner" class="q-px-md q-pb-md">
            <q-btn
              outline
              color="primary"
              label="Gerar link do dono"
              :loading="inviting"
              data-test="generate-invite"
              @click="generateInvite"
            />
          </q-card-actions>
        </q-card>

        <InviteBox
          v-if="invite && tenant.owner"
          :invite="invite"
          :owner-name="tenant.owner.name"
          class="q-mb-md"
        />

        <q-card flat bordered class="q-mb-md" data-test="support-card">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">Suporte</div>
            <template v-if="tenant.support.active">
              <div class="text-body2 q-mt-xs" data-test="support-on">
                Você está em modo suporte neste restaurante.
              </div>
              <div class="text-body2 q-mt-xs wrap">
                <a
                  :href="tenant.support.adminUrl"
                  target="_blank"
                  rel="noopener"
                  data-test="admin-link"
                  >Abrir o admin</a
                >
                e entre com a sua própria senha.
              </div>
            </template>
            <div v-else class="text-body2 text-grey-8 q-mt-xs">
              {{
                suspended
                  ? 'Reative o restaurante antes de entrar como suporte.'
                  : 'Entre no admin do restaurante com a sua conta, para ajudar na implantação.'
              }}
            </div>
          </q-card-section>
          <q-card-actions class="q-px-md q-pb-md">
            <q-btn
              v-if="tenant.support.active"
              outline
              color="primary"
              label="Sair do suporte"
              :loading="supporting"
              data-test="support-leave"
              @click="changeSupport(false)"
            />
            <q-btn
              v-else
              color="primary"
              label="Entrar como suporte"
              :disable="suspended"
              :loading="supporting"
              data-test="support-enter"
              @click="changeSupport(true)"
            />
          </q-card-actions>
        </q-card>

        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">
              {{ suspended ? 'Restaurante suspenso' : 'Suspender' }}
            </div>
            <div class="text-body2 text-grey-8 q-mt-xs">
              {{
                suspended
                  ? 'A loja está fora do ar e a equipe não entra no admin.'
                  : 'A loja sai do ar e a equipe perde o acesso ao admin.'
              }}
            </div>
          </q-card-section>
          <q-card-actions class="q-px-md q-pb-md">
            <q-btn
              v-if="suspended"
              color="primary"
              label="Reativar"
              data-test="status-action"
              @click="confirming = true"
            />
            <q-btn
              v-else
              outline
              color="negative"
              label="Suspender"
              data-test="status-action"
              @click="confirming = true"
            />
          </q-card-actions>
        </q-card>

        <q-card flat bordered class="q-mb-md" data-test="situation">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">Situação</div>
            <q-list dense class="q-mt-xs">
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Último pedido</q-item-label>
                  <q-item-label>{{
                    lastOrderText(tenant.situation.lastOrderAt, new Date())
                  }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Pedidos no mês</q-item-label>
                  <q-item-label>{{ tenant.situation.ordersThisMonth }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Sem aceite no mês</q-item-label>
                  <q-item-label
                    :class="{
                      'text-negative text-weight-bold': tenant.situation.autoCancelledThisMonth > 0,
                    }"
                    >{{ tenant.situation.autoCancelledThisMonth }}</q-item-label
                  >
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Falhas do sistema (7 dias)</q-item-label>
                  <q-item-label
                    :class="{ 'text-negative text-weight-bold': tenant.situation.failures7d > 0 }"
                    >{{ tenant.situation.failures7d }}</q-item-label
                  >
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Acesso do dono</q-item-label>
                  <q-item-label>
                    <q-badge
                      v-if="tenant.situation.ownerAccess === 'pending'"
                      color="warning"
                      label="Acesso pendente"
                    />
                    <template v-else>Ativo</template>
                  </q-item-label>
                </q-item-section>
              </q-item>
              <q-item class="q-px-none">
                <q-item-section>
                  <q-item-label caption>Suporte ativo</q-item-label>
                  <q-item-label data-test="support-names">{{
                    tenant.situation.activeSupport.map((op) => op.name).join(', ') || 'Ninguém'
                  }}</q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>

        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium">Auditoria</div>
          </q-card-section>
          <q-list v-if="audit.length > 0" separator data-test="audit">
            <q-item v-for="row in audit" :key="row.entry.id">
              <q-item-section>
                <q-item-label class="wrap">{{ row.action }}</q-item-label>
                <q-item-label v-if="row.summary" caption class="wrap">{{
                  row.summary
                }}</q-item-label>
                <q-item-label caption>
                  {{ formatDateTime(row.entry.at) }} · {{ row.entry.operatorName }}
                </q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
          <q-card-section v-else class="q-pt-none text-grey-8">
            Nada registrado ainda.
          </q-card-section>
        </q-card>

        <q-dialog v-model="confirming">
          <q-card style="max-width: 420px">
            <q-card-section>
              <div class="text-h6">
                {{ suspended ? 'Reativar' : 'Suspender' }} {{ tenant.name }}?
              </div>
              <p class="q-mt-sm q-mb-none" data-test="confirm-text">
                {{
                  suspended
                    ? 'A loja volta ao ar e a equipe volta a entrar no admin.'
                    : 'A loja sai do ar e a equipe perde o acesso ao admin.'
                }}
              </p>
            </q-card-section>
            <q-card-actions align="right">
              <q-btn flat label="Cancelar" @click="confirming = false" />
              <q-btn
                :color="suspended ? 'primary' : 'negative'"
                :label="suspended ? 'Reativar' : 'Suspender'"
                :loading="changingStatus"
                data-test="confirm"
                @click="changeStatus"
              />
            </q-card-actions>
          </q-card>
        </q-dialog>
      </template>
    </div>
  </q-page>
</template>
