<script setup lang="ts">
// A foto do produto, no topo do formulário (spec 015, decisão 186).
// Produto novo: a foto escolhida fica só na tela (`staged`) e a página envia depois de criar.
// Produto gravado: envia na hora, como o ImageSlot.
import { onBeforeUnmount, ref } from 'vue';
import { prepareImage } from '../../../images/prepare-image';
import { uploadImage } from '../../../images/upload';

const props = defineProps<{
  /** A foto gravada; null sem foto ou em produto novo. */
  url: string | null;
  creating: boolean;
  canManage: boolean;
  busy: boolean;
  /** O motivo de a foto estar travada (alteração pendente); null: livre. */
  lock: string | null;
  confirm: (key: string) => Promise<boolean>;
  remove: () => Promise<boolean>;
  /** Uma dica pequena abaixo da foto (ex.: rascunho que tinha foto). */
  hint?: string | null;
}>();
const emit = defineEmits<{ staged: [blob: Blob | null] }>();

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

const canPick = () => props.canManage && !props.busy && !working.value && props.lock === null;

function pick() {
  if (canPick()) input.value?.click();
}

async function onPick(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;
  localError.value = null;
  working.value = true;
  try {
    const prepared = await prepareImage(file, 'photo');
    clearPreview();
    blob.value = prepared;
    previewUrl.value = URL.createObjectURL(prepared);
    if (props.creating) emit('staged', prepared);
  } catch (err) {
    localError.value = err instanceof Error ? err.message : String(err);
  } finally {
    working.value = false;
  }
}

function unstage() {
  clearPreview();
  emit('staged', null);
}

async function send() {
  if (!blob.value) return;
  working.value = true;
  localError.value = null;
  try {
    const key = await uploadImage(blob.value);
    // A página mostra os erros da confirmação.
    if (await props.confirm(key)) clearPreview();
  } catch (err) {
    localError.value = err instanceof Error ? err.message : String(err);
  } finally {
    working.value = false;
  }
}

onBeforeUnmount(clearPreview);

const shown = () => previewUrl.value ?? props.url;
</script>

<template>
  <div class="pp" data-testid="product-photo">
    <div class="pp__frame" :class="{ 'pp__frame--empty': !shown(), 'pp__frame--live': canPick() }">
      <img
        v-if="shown()"
        class="pp__img"
        :src="shown()!"
        :alt="previewUrl ? 'Prévia da foto' : 'Foto do produto'"
      />
      <span v-else class="pp__empty" aria-hidden="true">
        <q-icon name="add_a_photo" size="28px" />
        <span v-if="canManage">Foto</span>
        <span v-else>Sem foto</span>
      </span>
      <q-spinner v-if="working" class="pp__spinner" size="28px" />
      <!-- O botão cobre o quadro; a imagem fica fora dele para continuar sendo imagem. -->
      <button
        type="button"
        class="pp__hit"
        :disabled="!canPick()"
        :aria-label="shown() ? 'Trocar a foto' : 'Escolher a foto'"
        @click="pick"
      />
    </div>
    <input ref="input" type="file" accept="image/*" hidden @change="onPick" />

    <div v-if="canManage" class="pp__actions">
      <template v-if="previewUrl && !creating">
        <button type="button" class="pp__link" :disabled="working || busy" @click="send">
          Salvar foto
        </button>
        <button
          type="button"
          class="pp__link pp__link--quiet"
          :disabled="working"
          @click="clearPreview"
        >
          Cancelar
        </button>
      </template>
      <button
        v-else-if="previewUrl && creating"
        type="button"
        class="pp__link pp__link--quiet"
        @click="unstage"
      >
        Tirar
      </button>
      <button
        v-else-if="url"
        type="button"
        class="pp__link pp__link--danger"
        :disabled="!canPick()"
        @click="remove"
      >
        Remover
      </button>
    </div>
    <p v-if="localError" class="pp__note pp__note--error" role="alert">{{ localError }}</p>
    <p v-else-if="lock && canManage" class="pp__note">{{ lock }}</p>
    <p v-else-if="hint && !previewUrl" class="pp__note">{{ hint }}</p>
  </div>
</template>

<style scoped>
.pp {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: var(--pp-size, 160px);
}

.pp__frame {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--pp-size, 160px);
  height: var(--pp-size, 160px);
  overflow: hidden;
  border-radius: var(--ff-radius-field);
  background: var(--ff-bg);
  color: var(--ff-text-3);
}

.pp__hit {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  border-radius: inherit;
  background: none;
  cursor: pointer;
}

.pp__hit:disabled {
  cursor: default;
}

.pp__frame--empty {
  border: 1.5px dashed var(--ff-border);
}

.pp__hit:focus-visible {
  outline: 2px solid var(--ff-primary);
  outline-offset: 2px;
}

.pp__frame--live:hover {
  color: var(--ff-primary);
  border-color: var(--ff-primary);
}

.pp__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pp__empty {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
}

.pp__spinner {
  position: absolute;
  color: var(--ff-primary);
}

.pp__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  justify-content: center;
}

.pp__link {
  padding: 2px 0;
  border: 0;
  background: none;
  color: var(--ff-text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.pp__link:disabled {
  opacity: 0.5;
  cursor: default;
}

.pp__link--quiet {
  color: var(--ff-text-secondary);
}

.pp__link--danger {
  color: var(--ff-error);
}

.pp__note {
  margin: 0;
  color: var(--ff-text-3);
  font-size: 12px;
  line-height: 1.35;
  text-align: center;
}

.pp__note--error {
  color: var(--ff-error);
}
</style>
