<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import EmptyState from '../../../components/EmptyState.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import { unitStatusText } from '../../units/unit-status';
import { currentStep, doneCount, setupComplete } from '../setup-steps';
import { useHome } from '../useHome';

const home = useHome();
const now = new Date();
/** "Ver o roteiro" na operação: abre o roteiro mesmo com tudo pronto. */
const forceRoadmap = ref(false);

const done = computed(() => doneCount(home.steps));
const current = computed(() => currentStep(home.steps));
const showRoadmap = computed(
  () => home.canConfigure && (forceRoadmap.value || !setupComplete(home.steps)),
);
const tone = computed(() => (home.unit?.status.open ? 'positive' : 'grey'));

onMounted(() => void home.load());
</script>

<template>
  <PageShell narrow>
    <PageHeader
      title="Início"
      :description="
        showRoadmap ? 'Deixe a loja pronta para receber pedidos.' : 'O resumo da sua loja.'
      "
    />

    <q-linear-progress v-if="home.loading" indeterminate />

    <template v-else-if="showRoadmap">
      <section class="roadmap" aria-label="Roteiro de configuração">
        <div class="roadmap__progress">
          <strong>{{ done }} de {{ home.steps.length }} passos concluídos</strong>
          <q-linear-progress
            :value="done / home.steps.length"
            rounded
            size="8px"
            color="primary"
            track-color="grey-3"
            class="q-mt-sm"
          />
        </div>

        <ol class="roadmap__list">
          <li
            v-for="(step, index) in home.steps"
            :key="step.id"
            class="step"
            :class="{ 'step--current': step === current }"
            :data-step="step.id"
            :data-state="step.state"
          >
            <span class="step__number">
              <q-icon v-if="step.state === 'done'" name="check" size="18px" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            <div class="step__text">
              <div class="step__title">{{ step.title }}</div>
              <div class="step__description">
                <template v-if="step.state === 'unknown'">Não foi possível verificar.</template>
                <template v-else>{{ step.description }}</template>
              </div>
            </div>
            <div class="step__action">
              <q-btn
                v-if="step.state === 'unknown'"
                flat
                color="primary"
                label="Tentar de novo"
                @click="home.retry(step.sources)"
              />
              <q-btn
                v-else-if="step === current"
                color="primary"
                :label="step.action"
                :to="step.to"
              />
              <q-btn
                v-else-if="step.state === 'done'"
                flat
                color="primary"
                label="Revisar"
                :aria-label="`Revisar ${step.title}`"
                :to="step.to"
              />
              <q-btn
                v-else
                outline
                color="primary"
                label="Configurar"
                :aria-label="`Configurar ${step.title}`"
                :to="step.to"
              />
            </div>
          </li>
        </ol>
      </section>
    </template>

    <template v-else>
      <EmptyState
        v-if="!home.unit"
        icon="store"
        title="Você ainda não tem uma unidade"
        text="Uma unidade é o endereço que recebe os pedidos."
      />
      <template v-else>
        <q-banner v-if="home.toggleError" class="bg-red-1 text-negative q-mb-md" role="alert">
          {{ home.toggleError }}
        </q-banner>

        <section class="card" aria-label="Estado da loja">
          <div>
            <div class="card__label">{{ home.unit.name }}</div>
            <q-badge :color="tone" class="q-mt-xs" data-testid="store-status">
              {{ unitStatusText(home.unit.status, now) }}
            </q-badge>
          </div>
          <template v-if="home.canToggle">
            <q-btn
              v-if="home.unit.status.open"
              outline
              color="primary"
              label="Pausar a loja"
              :disable="home.toggling"
              @click="home.setPaused(true)"
            />
            <q-btn
              v-else-if="home.unit.status.paused"
              color="primary"
              label="Retomar a loja"
              :disable="home.toggling"
              @click="home.setPaused(false)"
            />
          </template>
        </section>

        <section v-if="home.canSeeOrders" class="card card--block" aria-label="Esperando aceite">
          <div class="card__label">Esperando aceite</div>
          <p v-if="home.orders?.status === 'error'" class="q-my-sm">
            Não foi possível verificar os pedidos.
            <q-btn flat color="primary" label="Tentar de novo" @click="home.retry(['units'])" />
          </p>
          <p v-else-if="home.pending.length === 0" class="q-my-sm text-grey-7">
            Nenhum pedido esperando aceite.
          </p>
          <ul v-else class="pending-list">
            <li v-for="order in home.pending" :key="order.id">
              <strong>Pedido {{ order.number }}</strong> · {{ order.customer.name }}
            </li>
          </ul>
          <q-btn color="primary" label="Abrir o painel de pedidos" to="/pedidos" />
        </section>

        <q-btn
          v-if="home.canConfigure"
          flat
          color="primary"
          label="Ver o roteiro"
          @click="forceRoadmap = true"
        />
      </template>
    </template>
  </PageShell>
</template>

<style scoped>
.roadmap__progress {
  margin-bottom: 16px;
}

.roadmap__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.step {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius);
}

.step--current {
  border-color: var(--ff-primary);
  box-shadow: 0 0 0 1px var(--ff-primary);
}

.step__number {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  font-size: 14px;
  font-weight: 700;
  border: 1px solid var(--ff-border);
  border-radius: 50%;
}

.step[data-state='done'] .step__number {
  color: #fff;
  background: var(--q-positive);
  border-color: var(--q-positive);
}

.step__text {
  flex: 1 1 200px;
  min-width: 0;
}

.step__title {
  font-weight: 700;
}

.step__description {
  color: var(--ff-text-secondary);
  font-size: 14px;
}

.card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  padding: 16px 20px;
  background: var(--ff-surface);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius);
}

.card--block {
  display: block;
}

.card__label {
  font-weight: 700;
}

.pending-list {
  margin: 8px 0 16px;
  padding-left: 20px;
}
</style>
