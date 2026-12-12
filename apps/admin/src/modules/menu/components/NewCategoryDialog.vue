<script setup lang="ts">
// "Nova categoria" dentro do formulário do produto. Copiado do diálogo de modules/menu/tabs/
// CategoriesTab.vue, só com nome e grade: os adicionais da categoria ficam em Configuração.
import { computed, ref, watch } from 'vue';
import { api } from '../../../boot/api';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';
import type { MenuConfigState } from '../useMenuConfig';

const props = defineProps<{ state: MenuConfigState }>();
const emit = defineEmits<{ created: [categoryId: string] }>();
const open = defineModel<boolean>({ required: true });
const { menu, saving, error, save } = props.state;

const NO_GRID = '';
const name = ref('');
const gridId = ref(NO_GRID);
const nameError = ref<string | null>(null);
const gridOptions = computed(() => [
  { value: NO_GRID, label: 'Sem tamanhos' },
  ...(menu.value?.grids ?? []).map((grid) => ({ value: grid.id, label: grid.name })),
]);

watch(open, (isOpen) => {
  if (!isOpen) return;
  name.value = '';
  gridId.value = NO_GRID;
  nameError.value = null;
  error.value = null;
});

async function submit() {
  const text = name.value.trim();
  if (text.length < 1 || text.length > 40) {
    nameError.value = 'De 1 a 40 letras';
    return;
  }
  let createdId = '';
  const done = await save(async () => {
    const category = await api.createMenuCategory({
      name: text,
      ...(gridId.value === NO_GRID ? {} : { gridId: gridId.value }),
    });
    createdId = category.id;
  });
  if (!done) return;
  open.value = false;
  emit('created', createdId);
}
</script>

<template>
  <q-dialog v-model="open">
    <q-card class="dialog-card">
      <q-card-section>
        <h2 class="dialog-card__title">Nova categoria</h2>
      </q-card-section>
      <q-card-section class="dialog-card__body">
        <FfNotice v-if="error" tone="error">{{ error }}</FfNotice>
        <form id="new-category-form" class="dialog-card__body" @submit.prevent="submit">
          <FfField v-model="name" label="Nome" :error="nameError" />
          <FfField
            label="Grade de tamanhos"
            help="Sem tamanhos: os produtos têm preço único ou variações"
          >
            <template #default="{ id }">
              <q-select
                v-model="gridId"
                :for="id"
                :options="gridOptions"
                emit-value
                map-options
                outlined
                hide-bottom-space
              />
            </template>
          </FfField>
        </form>
      </q-card-section>
      <q-card-actions align="right" class="dialog-card__actions">
        <q-btn class="ff-btn" v-close-popup label="Cancelar" outline no-caps />
        <q-btn
          class="ff-btn"
          type="submit"
          form="new-category-form"
          label="Criar categoria"
          :loading="saving"
          color="primary"
          unelevated
          no-caps
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.dialog-card {
  width: min(480px, 92vw);
  max-height: 92vh;
  overflow: auto;
  border-radius: var(--ff-radius-card);
}

.dialog-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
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
</style>
