<script setup lang="ts">
import { BACKGROUNDS, FONTS, PRIMARY_COLORS, RADII, type ThemeTokens } from '@foodflow/contracts';
import { computed, onMounted, ref, watch } from 'vue';
import ImageSlot from '../../../images/ImageSlot.vue';
import { useThemeStore } from '../../../stores/theme';
import { useAppearance } from '../useAppearance';
import PageHeader from '../../../components/PageHeader.vue';
import PageShell from '../../../components/PageShell.vue';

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

    <q-banner v-if="notice" class="bg-orange-1 q-mb-md" role="alert">{{ notice }}</q-banner>
    <q-banner v-if="error" class="bg-red-1 text-negative q-mb-md" role="alert">
      {{ error }}
      <template #action>
        <q-btn flat label="Recarregar" @click="load" />
      </template>
    </q-banner>
    <q-spinner v-if="loading" size="2em" aria-label="Carregando" />

    <template v-if="appearance && draft">
      <ImageSlot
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
        kind="cover"
        label="Capa"
        empty-label="Sem capa"
        :url="appearance.coverUrl"
        :can-manage="canManage"
        :busy="saving"
        :confirm="(key) => setImage('cover', key)"
        :remove="() => removeImage('cover')"
      />

      <h2 class="text-h6 q-mb-sm">Tema</h2>
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6">
          <q-select
            v-model="draft.primaryColor"
            label="Cor"
            emit-value
            map-options
            dense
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
            <template #prepend
              ><span class="swatch" :style="{ background: primaryHex }"
            /></template>
          </q-select>
        </div>
        <div class="col-12 col-sm-6">
          <q-select
            v-model="draft.background"
            label="Fundo"
            emit-value
            map-options
            dense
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
        </div>
        <div class="col-12 col-sm-6">
          <q-select
            v-model="draft.font"
            label="Fonte"
            emit-value
            map-options
            dense
            outlined
            option-value="id"
            option-label="label"
            :options="[...FONTS]"
            :disable="!canManage || saving"
          />
        </div>
        <div class="col-12 col-sm-6">
          <q-select
            v-model="draft.radius"
            label="Raio"
            emit-value
            map-options
            dense
            outlined
            option-value="id"
            option-label="label"
            :options="[...RADII]"
            :disable="!canManage || saving"
          />
        </div>
      </div>

      <div
        class="preview q-pa-md q-mb-md"
        :style="{ background: backgroundHex, borderRadius: radiusPx }"
      >
        <button
          type="button"
          class="preview-button"
          :style="{ background: primaryHex, borderRadius: radiusPx }"
        >
          Pedir agora
        </button>
        <p class="q-mt-md q-mb-none">
          <span :style="{ color: primaryHex }">Ver o cardápio</span>
        </p>
        <p class="q-mb-none">Fonte: {{ fontLabel }}</p>
      </div>

      <q-btn
        v-if="canManage"
        color="primary"
        label="Salvar tema"
        :loading="saving"
        @click="onSaveTheme"
      />
    </template>
  </PageShell>
</template>

<style scoped>
.swatch {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.2);
}
.preview {
  border: 1px solid rgba(0, 0, 0, 0.12);
  max-width: 480px;
}
.preview-button {
  color: #fff;
  border: 0;
  padding: 8px 16px;
}
</style>
