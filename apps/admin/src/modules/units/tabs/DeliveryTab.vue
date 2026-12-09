<script setup lang="ts">
// Entrega (spec 009b): cinco cartões e um Salvar só, na barra presa no rodapé.
import { useQuasar } from 'quasar';
import { computed, reactive, ref, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { api } from '../../../boot/api';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards, { type FfOption } from '../../../components/ui/FfOptionCards.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { parseReais } from '../../pizza-catalog/money';
import {
  discardedForms,
  failureText,
  isDirty,
  planSave,
  runSteps,
  type NeighborhoodRows,
  type SaveStep,
} from '../delivery-form';
import {
  AUTO_CANCEL_OPTIONS,
  movedIds,
  neighborhoodError,
  toNeighborhoodForm,
  toPutSettings,
  type NeighborhoodForm,
} from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, form, saving, error, canManage, save } = props.state;
const $q = useQuasar();
const mobile = computed(() => $q.screen.lt.sm);

const MODES: FfOption[] = [
  { value: 'fixed', title: 'Taxa fixa', description: 'Um valor para qualquer endereço.' },
  { value: 'neighborhoods', title: 'Por bairro', description: 'Cada bairro com a sua taxa.' },
  { value: 'off', title: 'Não entrego', description: 'Só retirada no balcão.' },
];

/** O que está sendo editado em cada bairro, pelo id. */
const rows = reactive<NeighborhoodRows>({});
/** A versão gravada de cada bairro: só o que mudou no servidor volta ao gravado. */
const seenVersions = new Map<string, number>();
watch(
  () => operation.value?.neighborhoods,
  (list) => {
    const ids = new Set((list ?? []).map((row) => row.id));
    for (const key of Object.keys(rows)) {
      if (!ids.has(key)) {
        delete rows[key];
        seenVersions.delete(key);
      }
    }
    for (const row of list ?? []) {
      if (!rows[row.id] || seenVersions.get(row.id) !== row.version) {
        rows[row.id] = toNeighborhoodForm(row);
        seenVersions.set(row.id, row.version);
      }
    }
  },
  { immediate: true },
);

const created = reactive({ name: '', fee: '' });
const formError = ref<string | null>(null);

const dirty = computed(() =>
  operation.value && canManage.value ? isDirty(operation.value, form, rows) : false,
);

const counts = computed(() => {
  const list = operation.value?.neighborhoods ?? [];
  const active = list.filter((row) => rows[row.id]?.active ?? row.active).length;
  return `${list.length} ${list.length === 1 ? 'bairro' : 'bairros'} · ${active} ${active === 1 ? 'ativo' : 'ativos'}`;
});

async function runStep(step: SaveStep): Promise<boolean> {
  const current = operation.value;
  if (!current) return false;
  if (step.kind === 'settings') {
    return save(
      () => api.putUnitSettings(props.unitId, toPutSettings(form, current.settings.version)),
      'Configurações salvas.',
    );
  }
  const saved = current.neighborhoods.find((row) => row.id === step.id);
  const edited = rows[step.id];
  if (!saved || !edited) return false;
  return save(
    () =>
      api.updateNeighborhood(props.unitId, step.id, {
        version: saved.version,
        name: edited.name.trim(),
        feeCents: parseReais(edited.fee) ?? 0,
        active: edited.active,
      }),
    'Configurações salvas.',
  );
}

async function submit() {
  formError.value = null;
  const current = operation.value;
  if (!current || saving.value) return;
  const plan = planSave(current, form, rows);
  if (plan.error !== null) {
    formError.value = plan.error;
    return;
  }
  // Os valores dos bairros são lidos de `rows` a cada passo, que o `save` preserva.
  const result = await runSteps(plan.steps, runStep);
  if (!result.ok) formError.value = failureText(result.failed);
}

function discard() {
  const current = operation.value;
  if (!current) return;
  const back = discardedForms(current);
  Object.assign(form, back.form);
  for (const key of Object.keys(rows)) delete rows[key];
  Object.assign(rows, back.rows);
  formError.value = null;
}

/** Valida no navegador antes de ir à API; true: pode seguir. */
function valid(input: Pick<NeighborhoodForm, 'name' | 'fee'>): boolean {
  const message = neighborhoodError(input);
  formError.value = message === null ? null : `${message}.`;
  return message === null;
}

async function addRow() {
  if (!valid(created)) return;
  const done = await save(() =>
    api.createNeighborhood(props.unitId, {
      name: created.name.trim(),
      feeCents: parseReais(created.fee) ?? 0,
    }),
  );
  if (done) Object.assign(created, { name: '', fee: '' });
}

async function move(index: number, by: -1 | 1) {
  const ids = movedIds(operation.value?.neighborhoods ?? [], index, by);
  if (ids) await save(() => api.reorderNeighborhoods(props.unitId, ids));
}

// ── Celular: o bairro abre num diálogo; ele só muda o formulário em memória ──
const editingId = ref<string | null>(null);
const draft = reactive({ name: '', fee: '', active: true });
const dialogOpen = computed({
  get: () => editingId.value !== null,
  set: (open) => {
    if (!open) editingId.value = null;
  },
});

function openRow(id: string) {
  const row = rows[id];
  if (!row) return;
  Object.assign(draft, row);
  formError.value = null;
  editingId.value = id;
}

function confirmRow() {
  const id = editingId.value;
  if (!id || !valid(draft)) return;
  rows[id] = { ...draft };
  editingId.value = null;
}

// ── Sair com mudança não salva ──
const leaveOpen = ref(false);
let answerLeave: ((leave: boolean) => void) | null = null;

onBeforeRouteLeave(() => {
  if (!dirty.value) return true;
  leaveOpen.value = true;
  return new Promise<boolean>((resolve) => {
    answerLeave = resolve;
  });
});

function answer(leave: boolean) {
  leaveOpen.value = false;
  answerLeave?.(leave);
  answerLeave = null;
}

const feeLabel = (fee: string) => `R$ ${fee || '0,00'}`;
</script>

<template>
  <div class="delivery">
    <FfNotice v-if="formError && !error" tone="error">{{ formError }}</FfNotice>

    <FfCard title="Como você entrega" description="O cliente vê a taxa antes de fechar o pedido.">
      <FfOptionCards
        v-model="form.deliveryMode"
        :options="MODES"
        label="Como você entrega"
        :disable="!canManage"
      />
      <div v-if="form.deliveryMode === 'fixed'" class="delivery__row delivery__row--single">
        <FfField
          v-model="form.deliveryFee"
          label="Taxa de entrega"
          prefix="R$"
          inputmode="decimal"
          :disable="!canManage"
        />
      </div>
      <fieldset v-if="form.deliveryMode !== 'off'" class="delivery__time">
        <legend class="delivery__legend">Tempo de entrega</legend>
        <div class="delivery__row">
          <FfField
            v-model="form.deliveryMin"
            label="De"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
          />
          <FfField
            v-model="form.deliveryMax"
            label="Até"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
          />
        </div>
      </fieldset>
    </FfCard>

    <FfCard
      v-if="form.deliveryMode === 'neighborhoods'"
      title="Bairros atendidos"
      :description="`${counts}. Bairro nunca se apaga: desligue o “Atende”.`"
    >
      <p v-if="operation?.neighborhoods.length === 0" class="delivery__empty">
        Nenhum bairro cadastrado.
      </p>

      <ul v-else-if="mobile" class="touch-list">
        <li v-for="row in operation?.neighborhoods" :key="row.id">
          <button
            v-if="rows[row.id]"
            type="button"
            class="touch-list__row"
            :disabled="!canManage"
            @click="openRow(row.id)"
          >
            <span class="touch-list__name">{{ rows[row.id]!.name }}</span>
            <span class="touch-list__fee">{{ feeLabel(rows[row.id]!.fee) }}</span>
            <FfTag
              :tone="rows[row.id]!.active ? 'success' : 'neutral'"
              :label="rows[row.id]!.active ? 'Atende' : 'Pausado'"
            />
          </button>
        </li>
      </ul>

      <div v-else class="hoods">
        <div class="hoods__head" aria-hidden="true">
          <span>Bairro</span><span>Taxa</span><span>Atende</span><span />
        </div>
        <div v-for="(row, index) in operation?.neighborhoods" :key="row.id" class="hoods__row">
          <template v-if="rows[row.id]">
            <q-input
              v-model="rows[row.id]!.name"
              outlined
              :aria-label="`Nome do bairro ${row.name}`"
              :disable="!canManage"
            />
            <q-input
              v-model="rows[row.id]!.fee"
              outlined
              prefix="R$"
              inputmode="decimal"
              :aria-label="`Taxa do bairro ${row.name}`"
              :disable="!canManage"
            />
            <q-toggle
              v-model="rows[row.id]!.active"
              color="primary"
              :aria-label="`${row.name}: atende`"
              :disable="!canManage"
            />
            <div v-if="canManage" class="hoods__moves">
              <FfButton
                variant="text"
                compact
                icon-only
                icon="arrow_upward"
                :aria-label="`Subir ${row.name}`"
                :disable="saving || index === 0"
                @click="move(index, -1)"
              />
              <FfButton
                variant="text"
                compact
                icon-only
                icon="arrow_downward"
                :aria-label="`Descer ${row.name}`"
                :disable="saving || index === (operation?.neighborhoods.length ?? 0) - 1"
                @click="move(index, 1)"
              />
            </div>
          </template>
        </div>
      </div>

      <form v-if="canManage" class="hoods__new" @submit.prevent="addRow">
        <FfField v-model="created.name" label="Novo bairro" />
        <FfField v-model="created.fee" label="Taxa" prefix="R$" inputmode="decimal" />
        <FfButton
          type="submit"
          variant="tonal"
          icon="add"
          label="Adicionar bairro"
          :disable="saving"
        />
      </form>
    </FfCard>

    <FfCard title="Retirada no balcão" description="O cliente busca o pedido na loja, sem taxa.">
      <FfSwitchRow
        v-model="form.pickupEnabled"
        title="Aceitar retirada"
        help="Se desligar, o cliente só vê a entrega."
        :disable="!canManage"
      />
      <fieldset v-if="form.pickupEnabled" class="delivery__time">
        <legend class="delivery__legend">Tempo até ficar pronto</legend>
        <div class="delivery__row">
          <FfField
            v-model="form.pickupMin"
            label="De"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
          />
          <FfField
            v-model="form.pickupMax"
            label="Até"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
          />
        </div>
      </fieldset>
    </FfCard>

    <FfCard
      title="Pedido mínimo"
      description="Vale para entrega e retirada. Deixe 0,00 para não ter mínimo."
    >
      <div class="delivery__row delivery__row--single">
        <FfField
          v-model="form.minOrder"
          label="Valor mínimo"
          prefix="R$"
          inputmode="decimal"
          :disable="!canManage"
        />
      </div>
    </FfCard>

    <FfCard
      title="Pedido sem resposta"
      description="Pedido que ficar em Novos esse tempo é cancelado sozinho."
    >
      <div class="delivery__row delivery__row--single">
        <FfField label="Cancelar pedido sem resposta">
          <template #default="{ id }">
            <q-select
              v-model="form.autoCancelMinutes"
              :for="id"
              :options="AUTO_CANCEL_OPTIONS"
              emit-value
              map-options
              outlined
              :disable="!canManage"
            />
          </template>
        </FfField>
      </div>
    </FfCard>

    <FfSaveBar v-if="canManage" :dirty="dirty" :saving="saving" @save="submit" @discard="discard" />

    <q-dialog v-model="dialogOpen">
      <q-card class="dialog-card">
        <q-card-section>
          <h2 class="dialog-card__title">Editar bairro</h2>
        </q-card-section>
        <q-card-section class="dialog-card__body">
          <FfField v-model="draft.name" label="Nome do bairro" />
          <FfField v-model="draft.fee" label="Taxa" prefix="R$" inputmode="decimal" />
          <FfSwitchRow v-model="draft.active" title="Atende" help="Desligado, o bairro pausa." />
          <FfNotice v-if="formError" tone="error">{{ formError }}</FfNotice>
        </q-card-section>
        <q-card-actions align="right" class="dialog-card__actions">
          <FfButton variant="secondary" label="Cancelar" @click="dialogOpen = false" />
          <FfButton label="Pronto" @click="confirmRow" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="leaveOpen" persistent>
      <q-card class="dialog-card">
        <q-card-section>
          <h2 class="dialog-card__title">Sair sem salvar?</h2>
          <p class="dialog-card__text">As alterações desta tela serão perdidas.</p>
        </q-card-section>
        <q-card-actions align="right" class="dialog-card__actions">
          <FfButton variant="secondary" label="Continuar editando" @click="answer(false)" />
          <FfButton variant="danger" label="Sair sem salvar" @click="answer(true)" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<style scoped>
.delivery__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  max-width: 480px;
}

.delivery__row--single {
  grid-template-columns: minmax(0, 320px);
}

.delivery__time {
  padding: 0;
  margin: 0;
  border: 0;
}

.delivery__legend {
  padding: 0;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-secondary);
}

.delivery__empty {
  margin: 0;
  color: var(--ff-text-3);
}

.hoods {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hoods__head,
.hoods__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px 72px 100px;
  gap: 12px;
  align-items: center;
}

.hoods__head {
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-3);
}

.hoods :deep(.q-field--outlined .q-field__control) {
  height: 48px;
  min-height: 48px;
}

.hoods__moves {
  display: flex;
}

.hoods__new {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px auto;
  gap: 12px;
  align-items: end;
  padding-top: 8px;
}

.touch-list {
  padding: 0;
  margin: 0 -18px;
  list-style: none;
}

.touch-list__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    'name tag'
    'fee tag';
  gap: 2px 12px;
  align-items: center;
  width: 100%;
  min-height: 64px;
  padding: 12px 18px;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-top: 1px solid var(--ff-divider);
}

.touch-list__name {
  grid-area: name;
  font-size: 15px;
  font-weight: 600;
}

.touch-list__fee {
  grid-area: fee;
  font-size: 13px;
  color: var(--ff-text-3);
}

.touch-list__row > :last-child {
  grid-area: tag;
}

.dialog-card {
  width: min(440px, 92vw);
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.dialog-card__text {
  margin: 8px 0 0;
  color: var(--ff-text-secondary);
}

.dialog-card__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dialog-card__actions {
  gap: 8px;
  padding: 8px 16px 20px;
}

@media (max-width: 599px) {
  .hoods__new {
    grid-template-columns: 1fr;
  }
}
</style>
