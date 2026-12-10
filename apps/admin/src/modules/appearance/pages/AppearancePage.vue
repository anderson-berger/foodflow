<script setup lang="ts">
import { BACKGROUNDS, FONTS, PRIMARY_COLORS, RADII, type ThemeTokens } from '@foodflow/contracts';
import { computed, onMounted, ref, watch } from 'vue';
import ImageSlot from '../../../images/ImageSlot.vue';
import { useThemeStore } from '../../../stores/theme';
import { useAppearance } from '../useAppearance';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfField from '../../../components/ui/FfField.vue';
import FfNotice from '../../../components/ui/FfNotice.vue';

const {
  appearance,
  loading,
  saving,
  error,
  notice,
  canManage,
  load,
  saveTheme,
  setImage,
  removeImage,
} = useAppearance();

const themeStore = useThemeStore();

const draft = ref<ThemeTokens | null>(null);
watch(
  appearance,
  (value) => {
    draft.value = value ? { ...value.theme } : null;
    // O logo do menu acompanha a troca de logo.
    if (value) themeStore.logoUrl = value.logoUrl;
  },
  { immediate: true },
);

const RADIUS_PX = { reto: '0', suave: '8px', arredondado: '16px' } as const;

// As cores vêm só do hex das listas: nenhum texto do tenant vai para CSS.
const primaryHex = computed(
  () => PRIMARY_COLORS.find((item) => item.id === draft.value?.primaryColor)?.hex ?? '#000000',
);
const backgroundHex = computed(
  () => BACKGROUNDS.find((item) => item.id === draft.value?.background)?.hex ?? '#FFFFFF',
);
const fontLabel = computed(() => FONTS.find((item) => item.id === draft.value?.font)?.label ?? '');
const radiusPx = computed(() => RADIUS_PX[draft.value?.radius ?? 'reto']);

/** Salvou o tema: o admin passa a usar a cor e a fonte novas na hora. */
async function onSaveTheme() {
  if (!draft.value) return;
  if (await saveTheme(draft.value)) themeStore.apply(draft.value);
}

onMounted(load);
</script>

<template>
  <PageShell narrow>
    <PageHeader
      eyebrow="Loja"
      title="Aparência"
      description="Logo, capa e cores da sua loja online."
    />

    <FfNotice v-if="notice" tone="attention">{{ notice }}</FfNotice>
    <FfNotice v-if="error" tone="error">
      {{ error }}
      <template #action>
        <FfButton variant="text" compact label="Recarregar" @click="load" />
      </template>
    </FfNotice>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <template v-if="appearance && draft">
      <ImageSlot
        class="appearance__card"
        kind="logo"
        label="Logo"
        empty-label="Sem logo"
        :url="appearance.logoUrl"
        :can-manage="canManage"
        :busy="saving"
        :confirm="(key) => setImage('logo', key)"
        :remove="() => removeImage('logo')"
      />
      <ImageSlot
        class="appearance__card"
        kind="cover"
        label="Capa"
        empty-label="Sem capa"
        :url="appearance.coverUrl"
        :can-manage="canManage"
        :busy="saving"
        :confirm="(key) => setImage('cover', key)"
        :remove="() => removeImage('cover')"
      />

      <FfCard title="Tema" description="A cor, o fundo e a fonte da sua loja online.">
        <div class="appearance__theme">
          <div class="appearance__fields">
            <FfField label="Cor">
              <template #default="{ id }">
                <q-select
                  v-model="draft.primaryColor"
                  :for="id"
                  emit-value
                  map-options
                  outlined
                  option-value="id"
                  option-label="label"
                  :options="[...PRIMARY_COLORS]"
                  :disable="!canManage || saving"
                >
                  <template #option="{ opt, itemProps }">
                    <q-item v-bind="itemProps">
                      <q-item-section avatar>
                        <span class="swatch" :style="{ background: opt.hex }" />
                      </q-item-section>
                      <q-item-section>{{ opt.label }}</q-item-section>
                    </q-item>
                  </template>
                  <template #prepend>
                    <span class="swatch" :style="{ background: primaryHex }" />
                  </template>
                </q-select>
              </template>
            </FfField>
            <FfField label="Fundo">
              <template #default="{ id }">
                <q-select
                  v-model="draft.background"
                  :for="id"
                  emit-value
                  map-options
                  outlined
                  option-value="id"
                  option-label="label"
                  :options="[...BACKGROUNDS]"
                  :disable="!canManage || saving"
                >
                  <template #option="{ opt, itemProps }">
                    <q-item v-bind="itemProps">
                      <q-item-section avatar>
                        <span class="swatch" :style="{ background: opt.hex }" />
                      </q-item-section>
                      <q-item-section>{{ opt.label }}</q-item-section>
                    </q-item>
                  </template>
                  <template #prepend>
                    <span class="swatch" :style="{ background: backgroundHex }" />
                  </template>
                </q-select>
              </template>
            </FfField>
            <FfField label="Fonte">
              <template #default="{ id }">
                <q-select
                  v-model="draft.font"
                  :for="id"
                  emit-value
                  map-options
                  outlined
                  option-value="id"
                  option-label="label"
                  :options="[...FONTS]"
                  :disable="!canManage || saving"
                >
                </q-select>
              </template>
            </FfField>
            <FfField label="Raio">
              <template #default="{ id }">
                <q-select
                  v-model="draft.radius"
                  :for="id"
                  emit-value
                  map-options
                  outlined
                  option-value="id"
                  option-label="label"
                  :options="[...RADII]"
                  :disable="!canManage || saving"
                >
                </q-select>
              </template>
            </FfField>
          </div>

          <div
            class="preview"
            aria-label="Prévia do tema"
            :style="{ background: backgroundHex, borderRadius: radiusPx }"
          >
            <button
              type="button"
              class="preview-button"
              :style="{ background: primaryHex, borderRadius: radiusPx }"
            >
              Pedir agora
            </button>
            <p class="preview__link">
              <span :style="{ color: primaryHex }">Ver o cardápio</span>
            </p>
            <p class="preview__font">Fonte: {{ fontLabel }}</p>
          </div>
        </div>

        <div v-if="canManage">
          <FfButton label="Salvar tema" :loading="saving" @click="onSaveTheme" />
        </div>
      </FfCard>
    </template>
  </PageShell>
</template>

<style scoped>
.swatch {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid rgb(0 0 0 / 20%);
}

/* Cada envio de imagem é um cartão: a casca do FfCard sobre o ImageSlot, que já é uma section. */
.appearance__card {
  margin-bottom: 24px;
  padding: 28px;
  background: var(--ff-surface);
  border-radius: var(--ff-radius-card);
  box-shadow: var(--ff-shadow-card);
}

.appearance__card :deep(h2) {
  margin: 0 0 16px;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.appearance__theme {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 24px;
  align-items: start;
}

.appearance__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
  padding: 16px;
  border: 1px solid var(--ff-divider);
}

.preview p {
  margin: 0;
}

.preview__font {
  font-size: 13px;
  color: #555;
}

.preview-button {
  padding: 8px 16px;
  color: #fff;
  border: 0;
}

@media (max-width: 899px) {
  .appearance__theme {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 599px) {
  .appearance__card {
    padding: 18px;
  }

  .appearance__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
