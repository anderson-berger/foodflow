<script setup lang="ts">
import type { PlatformTenant } from '@foodflow/contracts';
import type { QTableColumn } from 'quasar';
import { modelLabel } from '../tenants/audit-text';

defineProps<{ tenants: PlatformTenant[] }>();

// Coluna nova (ex.: situação) entra aqui: a tabela e os cartões do celular a leem desta lista.
const columns = [
  { name: 'name', label: 'Nome', field: 'name', align: 'left' as const, sortable: true },
  { name: 'slug', label: 'Endereço', field: 'slug', align: 'left' as const },
  { name: 'status', label: 'Status', field: 'status', align: 'left' as const },
  {
    name: 'plan',
    label: 'Plano',
    field: (row: PlatformTenant) => row.plan ?? '—',
    align: 'left' as const,
  },
  {
    name: 'storeModel',
    label: 'Modelo',
    field: (row: PlatformTenant) => modelLabel(row.storeModel),
    align: 'left' as const,
  },
  { name: 'storeUrl', label: 'Loja', field: 'storeUrl', align: 'left' as const },
];

/** No cartão, nome e status ficam no cabeçalho; o resto vira linhas. */
// O Quasar acrescenta `value` (o campo já calculado) às colunas do slot `item`.
type CardColumn = QTableColumn & { value: unknown };
const detailCols = (cols: CardColumn[]) =>
  cols.filter((col) => col.name !== 'name' && col.name !== 'status');
</script>

<template>
  <q-table
    flat
    bordered
    :rows="tenants"
    :columns="columns"
    row-key="id"
    :grid="$q.screen.lt.md"
    hide-pagination
    :pagination="{ rowsPerPage: 0 }"
    no-data-label="Nenhum restaurante encontrado."
    data-test="tenant-table"
  >
    <template #body-cell-name="props">
      <q-td :props="props">
        <router-link :to="`/restaurantes/${props.row.id}`" class="text-weight-medium">
          {{ props.row.name }}
        </router-link>
      </q-td>
    </template>
    <template #body-cell-status="props">
      <q-td :props="props">
        <q-badge v-if="props.row.status === 'suspended'" color="negative" label="Suspenso" />
        <q-badge v-else color="positive" label="Ativo" />
      </q-td>
    </template>
    <template #body-cell-storeUrl="props">
      <q-td :props="props">
        <a :href="props.row.storeUrl" target="_blank" rel="noopener">Abrir loja</a>
      </q-td>
    </template>

    <!-- Celular: um cartão por restaurante, com as mesmas colunas. -->
    <template #item="props">
      <div class="col-12 q-py-xs">
        <q-card flat bordered data-test="tenant-card">
          <q-card-section>
            <div class="row items-center no-wrap">
              <router-link
                :to="`/restaurantes/${props.row.id}`"
                class="col text-subtitle1 text-weight-medium wrap"
              >
                {{ props.row.name }}
              </router-link>
              <q-badge v-if="props.row.status === 'suspended'" color="negative" label="Suspenso" />
              <q-badge v-else color="positive" label="Ativo" />
            </div>
            <div
              v-for="col in detailCols(props.cols)"
              :key="col.name"
              class="row q-mt-xs text-body2"
            >
              <span class="text-grey-8 q-mr-sm" style="min-width: 70px">{{ col.label }}</span>
              <a
                v-if="col.name === 'storeUrl'"
                :href="props.row.storeUrl"
                target="_blank"
                rel="noopener"
                class="wrap col"
              >
                Abrir loja
              </a>
              <span v-else class="wrap col">{{ col.value }}</span>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </template>
  </q-table>
</template>
