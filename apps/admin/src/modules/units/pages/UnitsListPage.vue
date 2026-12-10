<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import EmptyState from '../../../components/EmptyState.vue';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfListRow from '../../../components/ui/FfListRow.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import FfTag from '../../../components/ui/FfTag.vue';
import { useSessionStore } from '../../../stores/session';
import { unitStatusText } from '../unit-status';
import { useUnits } from '../useUnits';

const session = useSessionStore();
const router = useRouter();
const { units, loading, error, toggling, load, pause, resume } = useUnits();
const now = new Date();

onMounted(() => (session.can('units.read') ? load() : undefined));

const edit = (id: string) => void router.push(`/loja/unidades/${id}`);
</script>

<template>
  <PageShell>
    <PageHeader eyebrow="Loja" title="Unidades" description="Os endereços onde a sua loja atende.">
      <template v-if="session.can('units.create')" #actions>
        <FfButton icon="add" label="Nova unidade" to="/loja/unidades/nova" />
      </template>
    </PageHeader>

    <FfNotice v-if="!session.can('units.read')">Você não tem acesso às unidades.</FfNotice>

    <template v-else>
      <FfNotice v-if="error" tone="error">
        {{ error }}
        <template #action>
          <FfButton variant="text" compact label="Recarregar" @click="load" />
        </template>
      </FfNotice>

      <q-linear-progress v-if="loading" indeterminate />
      <EmptyState
        v-else-if="units.length === 0 && !error"
        icon="store"
        title="Nenhuma unidade ainda"
        text="Uma unidade é o endereço que recebe os pedidos. Crie a primeira para abrir a loja."
      >
        <FfButton
          v-if="session.can('units.create')"
          label="Criar unidade"
          to="/loja/unidades/nova"
        />
      </EmptyState>

      <FfCard v-if="units.length > 0" flush>
        <FfListRow
          v-for="unit in units"
          :key="unit.id"
          :title="unit.name"
          :subtitle="unit.addressLine ?? 'Sem endereço'"
          icon="store"
          v-bind="session.can('units.update') ? { onClick: () => edit(unit.id) } : {}"
        >
          <template #meta>
            <FfTag
              :tone="unit.status.open ? 'success' : unit.status.paused ? 'attention' : 'neutral'"
              :label="unitStatusText(unit.status, now)"
              :data-status="unit.id"
            />
          </template>
          <template v-if="session.can('units.toggle_open')" #actions>
            <FfButton
              v-if="unit.status.open"
              variant="secondary"
              compact
              label="Pausar"
              :aria-label="`Pausar ${unit.name}`"
              :disable="toggling.has(unit.id)"
              @click="pause(unit)"
            />
            <FfButton
              v-else-if="unit.status.paused"
              variant="secondary"
              compact
              label="Retomar"
              :aria-label="`Retomar ${unit.name}`"
              :disable="toggling.has(unit.id)"
              @click="resume(unit)"
            />
          </template>
        </FfListRow>
      </FfCard>
    </template>
  </PageShell>
</template>
