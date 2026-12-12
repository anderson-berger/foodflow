<script setup lang="ts">
// A prévia do cartão do produto na loja (spec 015, decisão 185). Imita o UiProductCard da loja
// em coluna, sem importar nada de apps/loja. Só repete o formulário: fica fora da árvore
// acessível.
import { computed } from 'vue';
import { formatReais } from '../money';

const props = defineProps<{
  name: string;
  description: string;
  photoUrl: string | null;
  priceCents: number | null;
  from: boolean;
}>();

const title = computed(() => props.name.trim());
const initial = computed(() => title.value.charAt(0).toUpperCase());
</script>

<template>
  <aside class="sp" aria-hidden="true">
    <p class="sp__label">Como aparece na loja</p>
    <div class="sp__card">
      <div class="sp__media">
        <img v-if="photoUrl" class="sp__photo" :src="photoUrl" alt="" />
        <span v-else class="sp__initial">{{ initial }}</span>
      </div>
      <div class="sp__body">
        <p class="sp__name" :class="{ 'sp__name--empty': !title }">
          {{ title || 'Nome do produto' }}
        </p>
        <p v-if="description.trim()" class="sp__description">{{ description.trim() }}</p>
        <div class="sp__foot">
          <span class="sp__price">
            <small v-if="from && priceCents !== null" class="sp__from">a partir de</small>
            R$ {{ priceCents === null ? '--' : formatReais(priceCents) }}
          </span>
          <span class="sp__add"><q-icon name="add" size="20px" /></span>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sp {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sp__label {
  margin: 0;
  color: var(--ff-text-3);
  font-size: 13px;
  font-weight: 600;
}

.sp__card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px;
  border-radius: 22px;
  background: var(--ff-surface);
  box-shadow:
    0 1px 2px rgb(20 20 40 / 4%),
    0 8px 24px rgb(20 20 40 / 5%);
}

.sp__media {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: var(--ff-radius-field);
  background: color-mix(in srgb, var(--ff-primary) 10%, var(--ff-surface));
}

.sp__photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sp__initial {
  color: var(--ff-text-secondary);
  font-size: 32px;
  font-weight: 700;
}

.sp__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0 4px 4px;
}

.sp__name {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.sp__name--empty {
  color: var(--ff-text-3);
}

.sp__description {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--ff-text-secondary);
  font-size: 13px;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.sp__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.sp__price {
  font-size: 16px;
  font-weight: 700;
}

.sp__from {
  margin-right: 4px;
  color: var(--ff-text-3);
  font-size: 12px;
  font-weight: 500;
}

.sp__add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--ff-primary);
  color: #fff;
}
</style>
