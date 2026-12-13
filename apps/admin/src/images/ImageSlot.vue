<script setup lang="ts">
import type { ImageKind } from '@foodflow/contracts';
import { onBeforeUnmount, ref } from 'vue';
import { prepareImage } from './prepare-image';
import { uploadImage } from './upload';

const props = defineProps<{
  kind: ImageKind;
  label: string;
  /** Sem o próprio título: a tela já o mostra (FfCard `aside`). */
  bare?: boolean;
  emptyLabel: string;
  url: string | null;
  canManage: boolean;
  busy: boolean;
  confirm: (key: string) => Promise<boolean>;
  remove: () => Promise<boolean>;
}>();

const input = ref<HTMLInputElement | null>(null);
const blob = ref<Blob | null>(null);
const previewUrl = ref<string | null>(null);
const working = ref(false);
const localError = ref<string | null>(null);

function clearPreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = null;
  blob.value = null;
}

async function onPick(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;
  clearPreview();
  localError.value = null;
  working.value = true;
  try {
    blob.value = await prepareImage(file, props.kind);
    previewUrl.value = URL.createObjectURL(blob.value);
  } catch (err) {
    localError.value = err instanceof Error ? err.message : String(err);
  } finally {
    working.value = false;
  }
}

async function save() {
  if (!blob.value) return;
  working.value = true;
  localError.value = null;
  try {
    const key = await uploadImage(blob.value);
    // A tela mostra os erros da confirmação.
    if (await props.confirm(key)) clearPreview();
  } catch (err) {
    localError.value = err instanceof Error ? err.message : String(err);
  } finally {
    working.value = false;
  }
}

onBeforeUnmount(clearPreview);
</script>

<template>
  <section class="q-mb-md">
    <h2 v-if="!bare" class="text-h6 q-mb-sm">{{ label }}</h2>
    <q-banner v-if="localError" class="bg-red-1 text-negative q-mb-sm" role="alert">
      {{ localError }}
    </q-banner>

    <div v-if="previewUrl">
      <img
        :src="previewUrl"
        :alt="`Prévia: ${label}`"
        :class="kind === 'cover' ? 'cover-preview' : 'logo-preview'"
      />
      <div class="q-mt-sm q-gutter-sm">
        <q-btn color="primary" label="Salvar" :loading="working" :disable="busy" @click="save" />
        <q-btn flat text-color="dark" label="Cancelar" :disable="working" @click="clearPreview" />
      </div>
    </div>
    <div v-else>
      <img
        v-if="url"
        :src="url"
        :alt="label"
        :class="kind === 'cover' ? 'cover-preview' : 'logo-preview'"
      />
      <p v-else>{{ emptyLabel }}</p>
      <div v-if="canManage" class="q-mt-sm q-gutter-sm">
        <input ref="input" type="file" accept="image/*" hidden @change="onPick" />
        <q-btn
          outline
          :label="url ? 'Trocar' : 'Enviar'"
          :loading="working"
          :disable="busy"
          @click="input?.click()"
        />
        <q-btn v-if="url" flat color="negative" label="Remover" :disable="busy" @click="remove" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.logo-preview {
  width: 160px;
  height: 160px;
  object-fit: cover;
  display: block;
}
.cover-preview {
  width: 100%;
  max-width: 480px;
  aspect-ratio: 8 / 3;
  object-fit: cover;
  display: block;
}
</style>
