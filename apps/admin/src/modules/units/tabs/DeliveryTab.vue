<script setup lang="ts">
// Entrega (spec 009b): cinco cartões e um Salvar só, na barra presa no rodapé.
import { useQuasar } from 'quasar';
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue';
import type { GeoPolygon, OfficialNeighborhood } from '@foodflow/contracts';
import { api } from '../../../boot/api';
import { useActiveUnitStore } from '../../../stores/active-unit';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards, { type FfOption } from '../../../components/ui/FfOptionCards.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import type { MapArea } from '../../../components/map/FfMapAreas.vue';
import { parseReais } from '../../menu/money';
import {
  discardedForms,
  failureText,
  isDirty,
  outlineChange,
  planSave,
  runSteps,
  type NeighborhoodRows,
  type SaveStep,
} from '../delivery-form';
import {
  movedIds,
  neighborhoodError,
  toNeighborhoodForm,
  toPutSettings,
  type NeighborhoodForm,
} from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const FfMapAreas = defineAsyncComponent(() => import('../../../components/map/FfMapAreas.vue'));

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
        ...outlineChange(saved, edited),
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
  areaMode.value = null;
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

// ── Mapa e contorno dos bairros (spec 028) ──
// O ponto da loja vem da unidade ativa, que o cabeçalho já carregou: sem chamada nova.
const activeUnit = useActiveUnitStore();
const storePoint = computed(() => activeUnit.active?.address?.location ?? null);
const selectedId = ref<string | null>(null);
const areaMode = ref<'draw' | 'edit' | null>(null);
const selectedRow = computed(() => (selectedId.value ? (rows[selectedId.value] ?? null) : null));

const mapAreas = computed<MapArea[]>(() =>
  (operation.value?.neighborhoods ?? []).flatMap((row) => {
    const form = rows[row.id];
    return form ? [{ id: row.id, name: form.name, active: form.active, area: form.area }] : [];
  }),
);

function selectRow(id: string) {
  if (selectedId.value !== id) areaMode.value = null;
  selectedId.value = id;
}

function changeArea(id: string, area: GeoPolygon | null) {
  const row = rows[id];
  if (!row) return;
  row.area = area;
  // Mexer no contorno o torna desenhado: o código do IBGE não vale mais.
  row.ibgeCode = null;
  // Desenho terminado sai do modo; na edição, cada canto arrastado chega aqui e o modo continua.
  if (areaMode.value === 'draw' || area === null) areaMode.value = null;
}

function startArea(mode: 'draw' | 'edit') {
  areaMode.value = areaMode.value === mode ? null : mode;
}

function clearArea() {
  if (selectedId.value) changeArea(selectedId.value, null);
}

// ── Bairros oficiais do IBGE (spec 031) ──
// Falha ao carregar não quebra a tela: só some a camada tracejada.
const officialList = ref<OfficialNeighborhood[]>([]);
watch(
  () => props.unitId,
  async (unitId) => {
    try {
      officialList.value = (await api.listOfficialNeighborhoods(unitId)).items;
    } catch {
      officialList.value = [];
    }
  },
  { immediate: true },
);

/** Os que ainda não são de nenhum bairro da lista. */
const officialFree = computed(() => {
  const used = new Set(Object.values(rows).map((row) => row.ibgeCode));
  return officialList.value.filter((item) => !used.has(item.code));
});
const pickedCode = ref<string | null>(null);
const picked = computed(() => officialFree.value.find((item) => item.code === pickedCode.value));
const pickedFee = ref('');

function pickOfficial(code: string) {
  pickedCode.value = code;
  pickedFee.value = '';
}

async function addOfficial() {
  const item = picked.value;
  if (!item) return;
  const input = { name: item.name.slice(0, 60), fee: pickedFee.value };
  if (!valid(input)) return;
  const done = await save(() =>
    api.createNeighborhood(props.unitId, {
      name: input.name,
      feeCents: parseReais(input.fee) ?? 0,
      ibgeCode: item.code,
    }),
  );
  if (done) pickedCode.value = null;
}

function useOfficial() {
  const item = picked.value;
  const row = selectedId.value ? rows[selectedId.value] : undefined;
  if (!item || !row) return;
  row.area = item.area;
  row.ibgeCode = item.code;
  areaMode.value = null;
  pickedCode.value = null;
}

// ── Celular: o bairro abre num diálogo; ele só muda o formulário em memória ──
const editingId = ref<string | null>(null);
const draft = reactive<NeighborhoodForm>({
  name: '',
  fee: '',
  active: true,
  area: null,
  ibgeCode: null,
});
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
const { leaveOpen, answer } = useLeaveGuard(dirty);

const feeLabel = (fee: string) => `R$ ${fee || '0,00'}`;
</script>

<template>
  <div class="delivery">
    <FfNotice v-if="formError && !error" tone="error">{{ formError }}</FfNotice>

    <FfCard
      aside
      title="Como você entrega"
      description="O cliente vê a taxa antes de fechar o pedido."
    >
      <FfOptionCards
        v-model="form.deliveryMode"
        :options="MODES"
        label="Como você entrega"
        :disable="!canManage"
      />
      <div v-if="form.deliveryMode === 'fixed'" class="delivery__row delivery__row--single">
        <q-input
          v-model="form.deliveryFee"
          prefix="R$"
          inputmode="decimal"
          :disable="!canManage"
          outlined
          stack-label
          label="Taxa de entrega"
          hide-bottom-space
        />
      </div>
      <fieldset v-if="form.deliveryMode !== 'off'" class="delivery__time">
        <legend class="delivery__legend">Tempo de entrega</legend>
        <div class="delivery__row">
          <q-input
            v-model="form.deliveryMin"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
            outlined
            stack-label
            label="De"
            hide-bottom-space
          />
          <q-input
            v-model="form.deliveryMax"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
            outlined
            stack-label
            label="Até"
            hide-bottom-space
          />
        </div>
      </fieldset>
    </FfCard>

    <FfCard
      aside
      v-if="form.deliveryMode === 'neighborhoods'"
      title="Bairros atendidos"
      :description="`${counts}. Bairro nunca se apaga: desligue o “Atende”.`"
    >
      <p v-if="operation?.neighborhoods.length === 0" class="delivery__empty">
        Nenhum bairro cadastrado.<template v-if="officialFree.length > 0">
          Toque num bairro tracejado no mapa para adicioná-lo.</template
        >
      </p>

      <div
        v-if="(operation?.neighborhoods.length ?? 0) > 0 || officialFree.length > 0"
        class="areas"
      >
        <FfMapAreas
          :areas="mapAreas"
          :selected-id="selectedId"
          :editing="canManage ? areaMode : null"
          :store-point="storePoint"
          :official-areas="officialFree"
          :picked-code="pickedCode"
          @select="selectRow"
          @pick-official="pickOfficial"
          @change="changeArea"
        />
        <div class="areas__bar">
          <p class="areas__hint">
            <template v-if="!selectedRow">
              Toque num bairro para desenhar a área dele<template v-if="officialFree.length > 0">
                ou num bairro tracejado, do IBGE, para adicioná-lo</template
              >.
            </template>
            <template v-else-if="areaMode === 'draw'">
              Clique os cantos de {{ selectedRow.name }} no mapa e feche no primeiro canto.
            </template>
            <template v-else-if="areaMode === 'edit'">
              Arraste os cantos de {{ selectedRow.name }}.
            </template>
            <template v-else>{{ selectedRow.name }}</template>
          </p>
          <div v-if="canManage && selectedRow" class="areas__buttons">
            <q-btn
              v-if="!selectedRow.area"
              :label="areaMode === 'draw' ? 'Cancelar desenho' : 'Desenhar área'"
              icon="polyline"
              @click="startArea('draw')"
              outline
              no-caps
            />
            <template v-else>
              <q-btn
                :label="areaMode === 'edit' ? 'Concluir edição' : 'Editar área'"
                icon="edit"
                @click="startArea('edit')"
                outline
                no-caps
              />
              <q-btn
                label="Apagar área"
                icon="delete"
                @click="clearArea"
                flat
                no-caps
                color="negative"
              />
            </template>
          </div>
        </div>
      </div>

      <div v-if="canManage && picked" class="areas__official">
        <p class="areas__hint">
          Bairro oficial do IBGE: <strong>{{ picked.name }}</strong>
        </p>
        <q-input
          v-model="pickedFee"
          prefix="R$"
          inputmode="decimal"
          outlined
          stack-label
          label="Taxa"
          hide-bottom-space
        />
        <div class="areas__buttons">
          <q-btn
            label="Adicionar bairro"
            icon="add"
            :disable="saving"
            @click="addOfficial"
            outline
            no-caps
          />
          <q-btn
            v-if="selectedRow"
            :label="`Usar em ${selectedRow.name}`"
            icon="swap_horiz"
            @click="useOfficial"
            outline
            no-caps
          />
          <q-btn label="Fechar" flat no-caps @click="pickedCode = null" />
        </div>
      </div>

      <ul v-if="mobile && (operation?.neighborhoods.length ?? 0) > 0" class="touch-list">
        <li v-for="row in operation?.neighborhoods" :key="row.id">
          <button
            v-if="rows[row.id]"
            type="button"
            class="touch-list__row"
            :disabled="!canManage"
            @click="(selectRow(row.id), openRow(row.id))"
          >
            <span class="touch-list__name">{{ rows[row.id]!.name }}</span>
            <span class="touch-list__fee">
              {{ feeLabel(rows[row.id]!.fee)
              }}<template v-if="!rows[row.id]!.area"> · sem área</template
              ><template v-else-if="rows[row.id]!.ibgeCode"> · IBGE</template>
            </span>
            <FfTag
              :tone="rows[row.id]!.active ? 'success' : 'neutral'"
              :label="rows[row.id]!.active ? 'Atende' : 'Pausado'"
            />
          </button>
        </li>
      </ul>

      <div v-else-if="(operation?.neighborhoods.length ?? 0) > 0" class="hoods">
        <div class="hoods__head" aria-hidden="true">
          <span>Bairro</span><span>Taxa</span><span>Atende</span><span />
        </div>
        <div
          v-for="(row, index) in operation?.neighborhoods"
          :key="row.id"
          class="hoods__row"
          :class="{ 'hoods__row--selected': row.id === selectedId }"
          @focusin="selectRow(row.id)"
          @click="selectRow(row.id)"
        >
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
            <FfTag v-if="!rows[row.id]!.area" tone="neutral" label="sem área" class="hoods__tag" />
            <FfTag
              v-else-if="rows[row.id]!.ibgeCode"
              tone="neutral"
              label="IBGE"
              class="hoods__tag"
            />
            <div v-if="canManage" class="hoods__moves">
              <q-btn
                icon="arrow_upward"
                :aria-label="`Subir ${row.name}`"
                :disable="saving || index === 0"
                @click="move(index, -1)"
                flat
                no-caps
                dense
                round
              />
              <q-btn
                icon="arrow_downward"
                :aria-label="`Descer ${row.name}`"
                :disable="saving || index === (operation?.neighborhoods.length ?? 0) - 1"
                @click="move(index, 1)"
                flat
                no-caps
                dense
                round
              />
            </div>
          </template>
        </div>
      </div>

      <form v-if="canManage" class="hoods__new" @submit.prevent="addRow">
        <q-input
          v-model="created.name"
          outlined
          stack-label
          label="Novo bairro"
          hide-bottom-space
        />
        <q-input
          v-model="created.fee"
          prefix="R$"
          inputmode="decimal"
          outlined
          stack-label
          label="Taxa"
          hide-bottom-space
        />
        <q-btn
          type="submit"
          icon="add"
          label="Adicionar bairro"
          :disable="saving"
          outline
          no-caps
        />
      </form>
    </FfCard>

    <FfCard
      aside
      title="Retirada no balcão"
      description="O cliente busca o pedido na loja, sem taxa."
    >
      <q-item tag="label" class="q-px-none" :disable="!canManage">
        <q-item-section>
          <q-item-label class="text-weight-bold">Aceitar retirada</q-item-label>
          <q-item-label caption>Se desligar, o cliente só vê a entrega.</q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-toggle
            v-model="form.pickupEnabled"
            color="primary"
            :disable="!canManage"
            aria-label="Aceitar retirada"
          />
        </q-item-section>
      </q-item>
      <fieldset v-if="form.pickupEnabled" class="delivery__time">
        <legend class="delivery__legend">Tempo até ficar pronto</legend>
        <div class="delivery__row">
          <q-input
            v-model="form.pickupMin"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
            outlined
            stack-label
            label="De"
            hide-bottom-space
          />
          <q-input
            v-model="form.pickupMax"
            suffix="min"
            inputmode="numeric"
            :disable="!canManage"
            outlined
            stack-label
            label="Até"
            hide-bottom-space
          />
        </div>
      </fieldset>
    </FfCard>

    <FfCard
      aside
      title="Pedido mínimo"
      description="Vale para entrega e retirada. Deixe 0,00 para não ter mínimo."
    >
      <div class="delivery__row delivery__row--single">
        <q-input
          v-model="form.minOrder"
          prefix="R$"
          inputmode="decimal"
          :disable="!canManage"
          outlined
          stack-label
          label="Valor mínimo"
          hide-bottom-space
        />
      </div>
    </FfCard>

    <FfSaveBar v-if="canManage" :dirty="dirty" :saving="saving" @save="submit" @discard="discard" />

    <q-dialog v-model="dialogOpen">
      <q-card class="dialog-card">
        <q-card-section>
          <h2 class="dialog-card__title">Editar bairro</h2>
        </q-card-section>
        <q-card-section class="dialog-card__body">
          <q-input
            v-model="draft.name"
            outlined
            stack-label
            label="Nome do bairro"
            hide-bottom-space
          />
          <q-input
            v-model="draft.fee"
            prefix="R$"
            inputmode="decimal"
            outlined
            stack-label
            label="Taxa"
            hide-bottom-space
          />
          <q-item tag="label" class="q-px-none">
            <q-item-section>
              <q-item-label class="text-weight-bold">Atende</q-item-label>
              <q-item-label caption>Desligado, o bairro pausa.</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-toggle v-model="draft.active" color="primary" aria-label="Atende" />
            </q-item-section>
          </q-item>
          <FfNotice v-if="formError" tone="error">{{ formError }}</FfNotice>
        </q-card-section>
        <q-card-actions align="right" class="dialog-card__actions">
          <q-btn label="Cancelar" @click="dialogOpen = false" outline no-caps />
          <q-btn label="Pronto" @click="confirmRow" color="primary" unelevated no-caps />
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
          <q-btn label="Continuar editando" @click="answer(false)" outline no-caps />
          <q-btn label="Sair sem salvar" @click="answer(true)" flat no-caps color="negative" />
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

.areas {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.areas__bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  justify-content: space-between;
}

.areas__hint {
  margin: 0;
  font-size: 13px;
  color: var(--ff-text-3);
}

.areas__official {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.areas__buttons {
  display: flex;
  gap: 8px;
}

.hoods__row--selected {
  background: var(--ff-surface-2, rgb(30 107 71 / 8%));
  border-radius: var(--ff-radius-option);
}

.hoods__tag {
  grid-column: 1 / -1;
  justify-self: start;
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
