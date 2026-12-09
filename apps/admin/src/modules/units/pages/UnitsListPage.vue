<script setup lang="ts">
import { onMounted } from 'vue';
import { useSessionStore } from '../../../stores/session';
import { unitStatusText } from '../unit-status';
import { useUnits } from '../useUnits';

const session = useSessionStore();
const { units, loading, error, toggling, load, pause, resume } = useUnits();
const now = new Date();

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
        to="/loja/unidades/nova"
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
            <div class="row items-center q-gutter-sm">
              <q-badge :color="unit.status.open ? 'positive' : 'grey'" :data-status="unit.id">
                {{ unitStatusText(unit.status, now) }}
              </q-badge>
              <template v-if="session.can('units.toggle_open')">
                <q-btn
                  v-if="unit.status.open"
                  outline
                  size="sm"
                  label="Pausar"
                  :aria-label="`Pausar ${unit.name}`"
                  :disable="toggling.has(unit.id)"
                  @click="pause(unit)"
                />
                <q-btn
                  v-else-if="unit.status.paused"
                  outline
                  size="sm"
                  label="Retomar"
                  :aria-label="`Retomar ${unit.name}`"
                  :disable="toggling.has(unit.id)"
                  @click="resume(unit)"
                />
              </template>
            </div>
          </q-item-section>
          <q-item-section v-if="session.can('units.update')" side>
            <q-btn
              flat
              round
              icon="edit"
              :aria-label="`Editar ${unit.name}`"
              :to="`/loja/unidades/${unit.id}`"
            />
          </q-item-section>
        </q-item>
      </q-list>
    </template>
  </q-page>
</template>
