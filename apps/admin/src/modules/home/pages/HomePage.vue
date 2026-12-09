<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import EmptyState from '../../../components/EmptyState.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import { formatCents } from '../../pizza-catalog/money';
import { useSessionStore } from '../../../stores/session';
import { useThemeStore } from '../../../stores/theme';
import { currentStep, doneCount, setupComplete } from '../setup-steps';
import {
  deliveryShortcutText,
  greeting,
  menuShortcutText,
  pendingSentence,
  waitingText,
} from '../home-view';
import { useHome } from '../useHome';

const home = useHome();
const session = useSessionStore();
const theme = useThemeStore();
const now = new Date();
/** "Ver o roteiro" na operação: abre o roteiro mesmo com tudo pronto. */
const forceRoadmap = ref(false);
const coverBroken = ref(false);

const done = computed(() => doneCount(home.steps));
const current = computed(() => currentStep(home.steps));
const showRoadmap = computed(
  () => home.canConfigure && (forceRoadmap.value || !setupComplete(home.steps)),
);

const tenantName = computed(() => session.me?.activeTenant?.name ?? '');
const headline = computed(() => `${greeting(now.getHours())}, ${tenantName.value}`);

const flavorCount = computed(() =>
  home.pizzas?.status === 'ok' ? home.pizzas.data.flavors.filter((f) => f.active).length : null,
);
const productCount = computed(() =>
  home.products?.status === 'ok'
    ? home.products.data.products.filter((p) => p.active).length
    : null,
);
const deliveryInput = computed(() => {
  if (home.operation?.status !== 'ok') return null;
  const { settings, neighborhoods } = home.operation.data;
  return {
    mode: settings.deliveryMode,
    neighborhoods: neighborhoods.filter((n) => n.active).length,
    pickup: settings.pickupEnabled,
  };
});

const shortcuts = computed(() =>
  [
    {
      title: 'Cardápio',
      icon: 'local_pizza',
      to: '/cardapio',
      allowed: session.can('catalog.read'),
      text: menuShortcutText(flavorCount.value, productCount.value),
    },
    {
      title: 'Promoções',
      icon: 'sell',
      to: '/cupons',
      allowed: session.can('coupons.manage'),
      text: 'Cupons e faixa da loja',
    },
    {
      title: 'Entrega',
      icon: 'two_wheeler',
      to: '/loja/entrega',
      allowed: session.can('units.update'),
      text: deliveryShortcutText(deliveryInput.value),
    },
    {
      title: 'Aparência',
      icon: 'palette',
      to: '/loja/aparencia',
      allowed: session.can('catalog.read'),
      text: 'Logo, capa e cores',
    },
  ].filter((item) => item.allowed),
);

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
      <FfCard title="Deixe a loja pronta" aria-label="Roteiro de configuração">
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
              <FfButton
                v-if="step.state === 'unknown'"
                variant="text"
                label="Tentar de novo"
                @click="home.retry(step.sources)"
              />
              <FfButton
                v-else-if="step === current"
                variant="primary"
                :label="step.action"
                :to="step.to"
              />
              <FfButton
                v-else-if="step.state === 'done'"
                variant="text"
                label="Revisar"
                :aria-label="`Revisar ${step.title}`"
                :to="step.to"
              />
              <FfButton
                v-else
                variant="secondary"
                label="Configurar"
                :aria-label="`Configurar ${step.title}`"
                :to="step.to"
              />
            </div>
          </li>
        </ol>
      </FfCard>
    </template>

    <template v-else>
      <EmptyState
        v-if="!home.unit"
        icon="store"
        title="Você ainda não tem uma unidade"
        text="Uma unidade é o endereço que recebe os pedidos."
      />
      <template v-else>
        <section class="hero">
          <div class="hero__text">
            <h2 class="hero__title">{{ headline }}</h2>
            <p v-if="home.canSeeOrders && home.orders?.status === 'ok'" class="hero__sentence">
              {{ pendingSentence(home.pending.length) }}
            </p>
            <FfButton
              v-if="home.canSeeOrders"
              variant="primary"
              label="Abrir o painel de pedidos"
              to="/pedidos"
            />
          </div>
          <img
            v-if="theme.coverUrl && !coverBroken"
            :src="theme.coverUrl"
            alt=""
            class="hero__media"
            @error="coverBroken = true"
          />
          <span v-else class="hero__media hero__media--empty" aria-hidden="true">
            <q-icon name="storefront" size="56px" />
          </span>
        </section>

        <FfCard v-if="home.canSeeOrders" title="Esperando aceite" flush class="pending-card">
          <template #actions>
            <FfButton variant="text" compact label="Ver todos" to="/pedidos" />
          </template>
          <p v-if="home.orders?.status === 'error'" class="pending__note">
            Não foi possível verificar os pedidos.
            <FfButton
              variant="text"
              compact
              label="Tentar de novo"
              @click="home.retry(['units'])"
            />
          </p>
          <p v-else-if="home.pending.length === 0" class="pending__note pending__note--muted">
            Nenhum pedido esperando aceite.
          </p>
          <template v-else>
            <FfListRow
              v-for="order in home.pending"
              :key="order.id"
              :title="`Pedido ${order.number} · ${order.customer.name}`"
              :subtitle="`${formatCents(order.totalCents)} · ${waitingText(order.createdAt, now)}`"
              icon="receipt_long"
            >
              <template #actions>
                <FfButton variant="secondary" compact label="Abrir" to="/pedidos" />
              </template>
            </FfListRow>
          </template>
        </FfCard>

        <ul v-if="shortcuts.length > 0" class="shortcuts">
          <li v-for="item in shortcuts" :key="item.title">
            <router-link :to="item.to" class="shortcut">
              <span class="shortcut__icon" aria-hidden="true">
                <q-icon :name="item.icon" size="24px" />
              </span>
              <span class="shortcut__title">{{ item.title }}</span>
              <span class="shortcut__text">{{ item.text }}</span>
            </router-link>
          </li>
        </ul>

        <FfButton
          v-if="home.canConfigure"
          variant="text"
          label="Ver o roteiro"
          @click="forceRoadmap = true"
        />
      </template>
    </template>
  </PageShell>
</template>

<style scoped>
.roadmap__progress {
  margin-bottom: 4px;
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
  border-radius: var(--ff-radius-option);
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

.hero {
  display: flex;
  gap: 24px;
  align-items: stretch;
  justify-content: space-between;
  margin-bottom: 24px;
  padding: 28px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  box-shadow: var(--ff-shadow-card);
}

.hero__text {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
}

.hero__title {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.hero__sentence {
  margin: 0 0 4px;
  color: var(--ff-text-secondary);
}

.hero__media {
  flex: 0 0 280px;
  width: 280px;
  height: 180px;
  object-fit: cover;
  border-radius: 18px;
}

.hero__media--empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
}

.pending-card :deep(.ff-card__header) {
  align-items: center;
}

.pending__note {
  margin: 0;
  padding: 0 28px;
}

.pending__note--muted {
  color: var(--ff-text-3);
}

.shortcuts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
}

.shortcut {
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: 100%;
  padding: 18px;
  color: inherit;
  text-decoration: none;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-option);
  box-shadow: var(--ff-shadow-card);
}

.shortcut:hover {
  background: var(--ff-bg);
}

.shortcut:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
}

.shortcut__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-bottom: 8px;
  color: var(--ff-primary);
  background: var(--ff-primary-soft);
  border-radius: 14px;
}

.shortcut__title {
  font-size: 16px;
  font-weight: 700;
}

.shortcut__text {
  font-size: 13px;
  color: var(--ff-text-3);
}

@media (max-width: 1023px) {
  .shortcuts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 599px) {
  .hero {
    flex-direction: column-reverse;
    padding: 18px;
  }

  .hero__media {
    flex: none;
    width: 100%;
    height: 120px;
  }

  .hero__title {
    font-size: 22px;
  }

  .pending__note {
    padding: 0 18px;
  }

  .shortcuts {
    gap: 12px;
  }
}
</style>
