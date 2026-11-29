<script setup lang="ts">
import { onMounted } from 'vue';
import { useSessionStore } from '../../../stores/session';
import { useUnits } from '../useUnits';

const session = useSessionStore();
const { units, loading, error, toggling, load, setOpen } = useUnits();

onMounted(() => (session.can('units.read') ? load() : undefined));
</script>

<template>
  <q-page padding>
    <div class="row items-center q-mb-md">
      <h1 class="text-h5 q-my-none col">Unidades</h1>
      <q-btn
        v-if="session.can('units.create')"
        color="primary"
        icon="add"
        label="Nova unidade"
        to="/unidades/nova"
      />
    </div>

    <q-banner v-if="!session.can('units.read')" class="bg-grey-2">
      Você não tem acesso às unidades.
    </q-banner>

    <template v-else>
      <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
        {{ error }}
        <template #action>
          <q-btn flat label="Recarregar" @click="load" />
        </template>
      </q-banner>

      <q-linear-progress v-if="loading" indeterminate />
      <p v-else-if="units.length === 0 && !error">Nenhuma unidade para mostrar.</p>

      <q-list v-if="units.length > 0" bordered separator>
        <q-item v-for="unit in units" :key="unit.id">
          <q-item-section>
            <q-item-label>{{ unit.name }}</q-item-label>
            <q-item-label caption>{{ unit.addressLine ?? 'Sem endereço' }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-toggle
              v-if="session.can('units.toggle_open')"
              :model-value="unit.isOpen"
              :label="unit.isOpen ? 'Aberta' : 'Fechada'"
              :aria-label="`${unit.name}: ${unit.isOpen ? 'Aberta' : 'Fechada'}`"
              :disable="toggling.has(unit.id)"
              @update:model-value="(isOpen: boolean) => setOpen(unit, isOpen)"
            />
            <q-badge v-else :color="unit.isOpen ? 'positive' : 'grey'">
              {{ unit.isOpen ? 'Aberta' : 'Fechada' }}
            </q-badge>
          </q-item-section>
          <q-item-section v-if="session.can('units.update')" side>
            <q-btn
              flat
              round
              icon="edit"
              :aria-label="`Editar ${unit.name}`"
              :to="`/unidades/${unit.id}`"
            />
          </q-item-section>
        </q-item>
      </q-list>
    </template>
  </q-page>
</template>
