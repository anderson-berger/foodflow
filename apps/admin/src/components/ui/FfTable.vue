<script setup lang="ts">
// Tabela do kit (spec 009c). Vira cartões abaixo de 600 px.
// O cabeçalho vem das colunas; as linhas (`tr`) vêm do slot.
// Cada `td` leva `data-label` (o rótulo no celular); a primeira é o nome.
// Classes de célula: `ff-table__num` (número), `ff-table__ctl` (toggle), `ff-table__actions`.
export interface FfTableColumn {
  key: string;
  label: string;
  /** Coluna de número: alinhada à direita. */
  num?: boolean;
  /** Cabeçalho só para leitor de tela (coluna de ações). */
  srOnly?: boolean;
}

defineProps<{ columns: FfTableColumn[]; label?: string }>();
</script>

<template>
  <table class="ff-table" :aria-label="label">
    <thead>
      <tr>
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          :class="{ 'ff-table__num': column.num, 'ff-table__sr': column.srOnly }"
        >
          {{ column.label }}
        </th>
      </tr>
    </thead>
    <tbody>
      <slot />
    </tbody>
  </table>
</template>

<style scoped>
.ff-table {
  width: 100%;
  border-collapse: collapse;
}

.ff-table th {
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ff-text-3);
  text-align: left;
  border-bottom: 1px solid var(--ff-divider);
}

.ff-table th:first-child,
.ff-table :deep(td:first-child) {
  padding-left: 28px;
}

.ff-table th:last-child,
.ff-table :deep(td:last-child) {
  padding-right: 28px;
}

.ff-table :deep(td) {
  height: 48px;
  padding: 4px 16px;
  font-size: 14px;
  border-top: 1px solid var(--ff-divider);
}

.ff-table :deep(tbody tr:first-child td) {
  border-top: 0;
}

.ff-table :deep(tbody tr.ff-table__click) {
  cursor: pointer;
}

.ff-table :deep(tbody tr:hover) {
  background: var(--ff-bg);
}

.ff-table .ff-table__num,
.ff-table :deep(td.ff-table__num) {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.ff-table :deep(td.ff-table__ctl),
.ff-table :deep(td.ff-table__actions) {
  width: 1%;
  white-space: nowrap;
}

.ff-table :deep(td.ff-table__actions) {
  text-align: right;
}

.ff-table th.ff-table__sr {
  width: 1%;
  padding-inline: 0;
  font-size: 0;
}

@media (max-width: 599px) {
  .ff-table,
  .ff-table :deep(tbody) {
    display: block;
  }

  .ff-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  .ff-table :deep(tbody tr) {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 18px;
    border-top: 1px solid var(--ff-divider);
  }

  .ff-table :deep(tbody tr:first-child) {
    border-top: 0;
  }

  .ff-table :deep(td),
  .ff-table :deep(td:first-child),
  .ff-table :deep(td:last-child) {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    height: auto;
    padding: 0;
    border-top: 0;
  }

  /* A primeira célula é o nome: em cima, em negrito, sem rótulo. */
  .ff-table :deep(td:first-child) {
    padding-right: 110px;
    font-size: 16px;
    font-weight: 700;
  }

  .ff-table :deep(td[data-label]:not(:first-child))::before {
    font-size: 13px;
    font-weight: 600;
    color: var(--ff-text-3);
    content: attr(data-label);
  }

  .ff-table :deep(td.ff-table__num) {
    text-align: right;
  }

  /* O toggle e o lápis ficam no canto de cima. */
  .ff-table :deep(td.ff-table__ctl),
  .ff-table :deep(td.ff-table__actions) {
    position: absolute;
    top: 8px;
    width: auto;
  }

  .ff-table :deep(td.ff-table__ctl) {
    right: 64px;
  }

  .ff-table :deep(td.ff-table__actions) {
    right: 12px;
  }

  .ff-table :deep(td.ff-table__ctl)::before {
    content: none;
  }
}
</style>
