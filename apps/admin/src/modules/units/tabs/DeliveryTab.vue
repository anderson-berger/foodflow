<script setup lang="ts">
// Entrega (spec 009b e 032): configurações, cidades atendidas e um Salvar só.
import { computed, reactive, ref, watch } from 'vue';
import type { IbgeCity, OfficialNeighborhood } from '@foodflow/contracts';
import { api } from '../../../boot/api';
import { errorMessage } from '../../../errors';
import { useLeaveGuard } from '../../../composables/useLeaveGuard';
import FfCard from '../../../components/ui/FfCard.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfOptionCards, { type FfOption } from '../../../components/ui/FfOptionCards.vue';
import FfSaveBar from '../../../components/ui/FfSaveBar.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { parseReais } from '../../menu/money';
import {
  UFS,
  cityGroups,
  hoodItems,
  pickNeighborhood,
  removeCity,
  setByNeighborhoods,
  setWholeCity,
  unitCityInfo,
  unpickNeighborhood,
  type CityGroup,
  type CityInfo,
  type DraftState,
  type HoodItem,
} from '../delivery-cities';
import {
  discardedForms,
  failureText,
  isDirty,
  planSave,
  runSteps,
  type NeighborhoodRows,
  type NewRow,
  type SaveStep,
} from '../delivery-form';
import { neighborhoodError, toNeighborhoodForm, toPutSettings } from '../settings-form';
import type { UnitOperationState } from '../useUnitOperation';

const props = defineProps<{ unitId: string; state: UnitOperationState }>();
const { operation, form, saving, error, canManage, save } = props.state;

const MODES: FfOption[] = [
  { value: 'fixed', title: 'Taxa fixa', description: 'Um valor para qualquer endereço.' },
  { value: 'neighborhoods', title: 'Por bairro', description: 'Cada bairro com a sua taxa.' },
  { value: 'off', title: 'Não entrego', description: 'Só retirada no balcão.' },
];

/** O que está sendo editado em cada linha gravada, pelo id. */
const rows = reactive<NeighborhoodRows>({});
/** Linhas novas, que só viram POST no Salvar. */
const created = reactive<NewRow[]>([]);
/** Cidades abertas na tela sem nenhuma linha ainda (por bairros, nada marcado). */
const pending = reactive<Record<string, CityInfo>>({});
/** A cidade da loja: nasce no diálogo e vale para a linha antiga, sem cidade. */
const unitCity = ref<CityInfo | null>(null);
/** A versão gravada de cada linha: só o que mudou no servidor volta ao gravado. */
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

const draftState = computed<DraftState>(() => ({
  neighborhoods: operation.value?.neighborhoods ?? [],
  rows,
  created,
  unitCity: unitCity.value,
}));
const groups = computed(() => cityGroups(draftState.value, pending));

const formError = ref<string | null>(null);
/** Erro ao carregar municípios ou bairros do IBGE. */
const geoError = ref<string | null>(null);

const dirty = computed(() =>
  operation.value && canManage.value ? isDirty(operation.value, form, rows, created) : false,
);

const counts = computed(() => {
  const n = groups.value.length;
  return `${n} ${n === 1 ? 'cidade' : 'cidades'}`;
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
  if (step.kind === 'create') {
    const row = created.find((item) => item.key === step.key);
    if (!row) return false;
    const done = await save(
      () =>
        api.createNeighborhood(props.unitId, {
          kind: row.kind,
          name: row.name.trim(),
          feeCents: parseReais(row.fee) ?? 0,
          cityIbgeCode: row.cityIbgeCode,
          ...(row.ibgeCode ? { ibgeCode: row.ibgeCode } : {}),
        }),
      'Configurações salvas.',
    );
    if (done) created.splice(created.indexOf(row), 1);
    return done;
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
  const plan = planSave(current, form, rows, created, unitCity.value?.code ?? null);
  if (plan.error !== null) {
    formError.value = plan.error;
    return;
  }
  // Os valores são lidos de `rows` e `created` a cada passo, que o `save` preserva.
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
  created.splice(0);
  for (const key of Object.keys(pending)) delete pending[key];
  formError.value = null;
}

// ── Cidade da loja e bairros do IBGE ──
watch(
  () => props.unitId,
  async (unitId) => {
    try {
      unitCity.value = unitCityInfo((await api.getUnit(unitId)).address);
    } catch {
      unitCity.value = null;
    }
  },
  { immediate: true },
);

/** Bairros do IBGE por cidade; `null` enquanto carrega. Falha mostra o erro, sem quebrar a tela. */
const officialByCity = reactive<Record<string, OfficialNeighborhood[] | null>>({});
async function loadOfficial(code: string) {
  if (code in officialByCity) return;
  officialByCity[code] = null;
  try {
    officialByCity[code] = (await api.listOfficialNeighborhoods(props.unitId, code)).items;
  } catch (err) {
    delete officialByCity[code];
    geoError.value = errorMessage(err);
  }
}
watch(
  groups,
  (list) => {
    for (const group of list) if (group.mode === 'neighborhood') void loadOfficial(group.code);
  },
  { immediate: true },
);

/** A busca e o "adicionar pelo nome" de cada cidade. */
const searches = reactive<Record<string, string>>({});
const customs = reactive<Record<string, { name: string; fee: string }>>({});
const customOf = (code: string) => (customs[code] ??= { name: '', fee: '' });

const itemsOf = (group: CityGroup): HoodItem[] =>
  hoodItems(group, officialByCity[group.code] ?? [], searches[group.code] ?? '');
const loadedOfficial = (group: CityGroup) => officialByCity[group.code] ?? null;

function toggleItem(group: CityGroup, item: HoodItem, on: boolean) {
  if (on) {
    pickNeighborhood(draftState.value, group, item.name, item.line?.form.fee ?? '', item.ibgeCode);
  } else if (item.line) {
    unpickNeighborhood(draftState.value, item.line.key);
  }
}

function addCustom(group: CityGroup) {
  const custom = customOf(group.code);
  const message = neighborhoodError(custom);
  formError.value = message === null ? null : `${message}.`;
  if (message !== null) return;
  pickNeighborhood(draftState.value, group, custom.name, custom.fee, null);
  Object.assign(custom, { name: '', fee: '' });
}

// ── Menu do cartão: trocar o modo e remover a cidade, com confirmação ──
const confirming = ref<{ action: 'whole' | 'hoods' | 'remove'; group: CityGroup } | null>(null);
const confirmOpen = computed({
  get: () => confirming.value !== null,
  set: (open) => {
    if (!open) confirming.value = null;
  },
});
const CONFIRM_TEXT = {
  whole: 'Atender a cidade inteira, com uma taxa só? Os bairros marcados são desligados.',
  hoods: 'Atender por bairros? A cidade inteira é desligada e você marca os bairros.',
  remove: 'Remover a cidade? Todas as linhas dela são desligadas.',
} as const;

function confirmAction() {
  const current = confirming.value;
  if (!current) return;
  const { action, group } = current;
  if (action === 'whole') {
    setWholeCity(draftState.value, group, group.wholeLine?.form.fee ?? '');
  } else if (action === 'hoods') {
    pending[group.code] = { code: group.code, name: group.name, state: group.state };
    setByNeighborhoods(draftState.value, group.code);
  } else {
    removeCity(draftState.value, group.code);
    delete pending[group.code];
  }
  confirming.value = null;
}

/** Sem bairros no IBGE: oferece a cidade inteira sem o diálogo de confirmação. */
function wholeInstead(group: CityGroup) {
  setWholeCity(draftState.value, group, group.wholeLine?.form.fee ?? '');
}

// ── Diálogo "Adicionar cidade" ──
const addOpen = ref(false);
const add = reactive<{
  state: string;
  city: IbgeCity | null;
  mode: 'city' | 'neighborhood';
  fee: string;
  error: string | null;
}>({
  state: 'PR',
  city: null,
  mode: 'city',
  fee: '',
  error: null,
});
const cityList = ref<IbgeCity[]>([]);
const cityOptions = ref<IbgeCity[]>([]);
const loadingCities = ref(false);

async function loadCities(state: string, preselect?: string) {
  loadingCities.value = true;
  try {
    cityList.value = (await api.cities(state)).items;
    cityOptions.value = cityList.value;
    add.city = preselect ? (cityList.value.find((item) => item.code === preselect) ?? null) : null;
  } catch (err) {
    cityList.value = [];
    cityOptions.value = [];
    geoError.value = errorMessage(err);
  } finally {
    loadingCities.value = false;
  }
}

function openAdd() {
  geoError.value = null;
  Object.assign(add, { mode: 'city', fee: '', error: null, city: null });
  add.state = unitCity.value?.state ?? add.state;
  addOpen.value = true;
  void loadCities(add.state, unitCity.value?.code);
}

function onState(state: string) {
  add.state = state;
  void loadCities(state);
}

function filterCities(text: string, update: (fn: () => void) => void) {
  update(() => {
    const key = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    cityOptions.value = cityList.value.filter((item) =>
      item.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(key),
    );
  });
}

function confirmAdd() {
  const city = add.city;
  if (!city) {
    add.error = 'Escolha a cidade.';
    return;
  }
  if (add.mode === 'city') {
    const message = neighborhoodError({ name: city.name, fee: add.fee });
    if (message !== null) {
      add.error = `${message.replace('bairro', 'cidade')}.`;
      return;
    }
    setWholeCity(draftState.value, city, add.fee);
  } else {
    pending[city.code] = { ...city };
    setByNeighborhoods(draftState.value, city.code);
  }
  addOpen.value = false;
}

// ── Sair com mudança não salva ──
const { leaveOpen, answer } = useLeaveGuard(dirty);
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
      title="Cidades atendidas"
      :description="`${counts}. Nada se apaga: tirar da seleção desliga a linha.`"
    >
      <FfNotice v-if="geoError" tone="error">{{ geoError }}</FfNotice>
      <p v-if="groups.length === 0" class="delivery__empty">Nenhuma cidade atendida.</p>

      <section v-for="group in groups" :key="group.code" class="city">
        <header class="city__head">
          <h3 class="city__title">{{ group.name }} – {{ group.state }}</h3>
          <FfTag
            :tone="group.mode === 'city' ? 'success' : 'neutral'"
            :label="group.mode === 'city' ? 'Cidade inteira' : 'Por bairros'"
          />
          <q-btn
            v-if="canManage"
            icon="more_vert"
            :aria-label="`Opções de ${group.name}`"
            flat
            round
            dense
          >
            <q-menu>
              <q-list>
                <q-item
                  v-close-popup
                  clickable
                  @click="confirming = { action: group.mode === 'city' ? 'hoods' : 'whole', group }"
                >
                  <q-item-section>
                    {{ group.mode === 'city' ? 'Atender por bairros' : 'Atender a cidade inteira' }}
                  </q-item-section>
                </q-item>
                <q-item v-close-popup clickable @click="confirming = { action: 'remove', group }">
                  <q-item-section class="text-negative">Remover cidade</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </header>

        <div v-if="group.mode === 'city' && group.wholeLine" class="delivery__row">
          <q-input
            v-model="group.wholeLine.form.fee"
            prefix="R$"
            inputmode="decimal"
            :disable="!canManage"
            outlined
            stack-label
            :label="`Taxa em ${group.name}`"
            hide-bottom-space
          />
        </div>

        <template v-else>
          <q-input
            v-model="searches[group.code]"
            outlined
            stack-label
            label="Buscar bairro"
            clearable
            hide-bottom-space
          />
          <p v-if="loadedOfficial(group) === null" class="delivery__empty">Carregando bairros…</p>
          <div
            v-else-if="loadedOfficial(group)!.length === 0 && group.hoods.length === 0"
            class="city__none"
          >
            <p class="delivery__empty">
              O IBGE não tem bairros para esta cidade. Atenda a cidade inteira ou digite os bairros.
            </p>
            <q-btn
              v-if="canManage"
              label="Atender a cidade inteira"
              outline
              no-caps
              @click="wholeInstead(group)"
            />
          </div>
          <ul class="city__list">
            <li v-for="item in itemsOf(group)" :key="item.id" class="city__item">
              <q-checkbox
                :model-value="item.line?.form.active ?? false"
                :label="item.name"
                :disable="!canManage"
                @update:model-value="toggleItem(group, item, $event)"
              />
              <q-input
                v-if="item.line?.form.active"
                v-model="item.line.form.fee"
                prefix="R$"
                inputmode="decimal"
                dense
                outlined
                :aria-label="`Taxa do bairro ${item.name}`"
                :disable="!canManage"
              />
            </li>
          </ul>
          <form v-if="canManage" class="city__new" @submit.prevent="addCustom(group)">
            <q-input
              v-model="customOf(group.code).name"
              outlined
              stack-label
              label="Adicionar bairro pelo nome"
              hide-bottom-space
            />
            <q-input
              v-model="customOf(group.code).fee"
              prefix="R$"
              inputmode="decimal"
              outlined
              stack-label
              label="Taxa"
              hide-bottom-space
            />
            <q-btn type="submit" icon="add" label="Adicionar" outline no-caps />
          </form>
        </template>
      </section>

      <div v-if="canManage">
        <q-btn label="Adicionar cidade" icon="add" outline no-caps @click="openAdd" />
      </div>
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

    <q-dialog v-model="addOpen">
      <q-card class="dialog-card">
        <q-card-section>
          <h2 class="dialog-card__title">Adicionar cidade</h2>
        </q-card-section>
        <q-card-section class="dialog-card__body">
          <q-select
            :model-value="add.state"
            :options="[...UFS]"
            outlined
            stack-label
            label="Estado"
            hide-bottom-space
            @update:model-value="onState"
          />
          <q-select
            v-model="add.city"
            :options="cityOptions"
            option-value="code"
            option-label="name"
            :loading="loadingCities"
            use-input
            input-debounce="0"
            outlined
            stack-label
            label="Cidade"
            hide-bottom-space
            @filter="filterCities"
          />
          <q-option-group
            v-model="add.mode"
            :options="[
              { value: 'city', label: 'Cidade inteira, com uma taxa' },
              { value: 'neighborhood', label: 'Por bairros' },
            ]"
          />
          <q-input
            v-if="add.mode === 'city'"
            v-model="add.fee"
            prefix="R$"
            inputmode="decimal"
            outlined
            stack-label
            label="Taxa"
            hide-bottom-space
          />
          <FfNotice v-if="add.error" tone="error">{{ add.error }}</FfNotice>
        </q-card-section>
        <q-card-actions align="right" class="dialog-card__actions">
          <q-btn label="Cancelar" @click="addOpen = false" outline no-caps />
          <q-btn label="Adicionar" @click="confirmAdd" color="primary" unelevated no-caps />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="confirmOpen">
      <q-card class="dialog-card">
        <q-card-section>
          <h2 class="dialog-card__title">{{ confirming?.group.name }}</h2>
          <p class="dialog-card__text">{{ confirming ? CONFIRM_TEXT[confirming.action] : '' }}</p>
        </q-card-section>
        <q-card-actions align="right" class="dialog-card__actions">
          <q-btn label="Cancelar" @click="confirmOpen = false" outline no-caps />
          <q-btn label="Confirmar" @click="confirmAction" color="primary" unelevated no-caps />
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

.city {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 0;
  border-top: 1px solid var(--ff-divider);
}

.city__head {
  display: flex;
  gap: 12px;
  align-items: center;
}

.city__title {
  flex: 1;
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.city__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.city__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px;
  gap: 12px;
  align-items: center;
}

.city__none {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}

.city__new {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px auto;
  gap: 12px;
  align-items: end;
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
  .city__new,
  .city__item {
    grid-template-columns: 1fr;
  }
}
</style>
