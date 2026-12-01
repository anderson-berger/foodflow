<script setup lang="ts">
import type { StaffPizzaCatalog } from '@foodflow/contracts';
import { computed, reactive, watch } from 'vue';
import { api } from '../../../boot/api';
import {
  mixedCategoriesPreview,
  optionPricingPreview,
  pricingRulePreview,
  type Preview,
  type Settings,
} from '../rules-preview';
import type { PizzaCatalogState } from '../usePizzaCatalog';

const props = defineProps<{ state: PizzaCatalogState }>();
const { catalog, saving, canManage, save } = props.state;

const form = reactive<Settings>({
  pricingRule: 'highest',
  fractionOptionPricing: 'full',
  allowMixedCategories: true,
});

const pick = ({ pricingRule, fractionOptionPricing, allowMixedCategories }: Settings) => ({
  pricingRule,
  fractionOptionPricing,
  allowMixedCategories,
});

// Só volta ao gravado quando as configurações mudam: salvar outra aba não apaga a escolha.
watch(
  () => catalog.value?.settings.version,
  () => {
    if (catalog.value) Object.assign(form, pick(catalog.value.settings));
  },
  { immediate: true },
);

const changed = computed(() => {
  const stored = catalog.value?.settings;
  return (
    stored !== undefined &&
    (Object.keys(form) as (keyof Settings)[]).some((key) => form[key] !== stored[key])
  );
});

async function submit() {
  const version = catalog.value?.settings.version;
  if (version === undefined) return;
  await save(() => api.putPizzaSettings({ version, ...form }));
}

/** Cada regra com o controle e o exemplo; `selected` é a linha da escolha atual. */
const rules = computed(() => {
  const current = catalog.value;
  if (!current) return [];
  const preview = (build: (staff: StaffPizzaCatalog, settings: Settings) => Preview) =>
    build(current, { ...form });
  return [
    {
      key: 'pricingRule' as const,
      title: 'Preço com mais de um sabor',
      options: [
        { value: 'highest', label: 'Cobra o sabor mais caro' },
        { value: 'average', label: 'Cobra a média dos sabores' },
      ],
      preview: preview(pricingRulePreview),
      selected: form.pricingRule === 'highest' ? 0 : 1,
    },
    {
      key: 'fractionOptionPricing' as const,
      title: 'Adicional em parte da pizza',
      options: [
        { value: 'full', label: 'Cobra o preço cheio' },
        { value: 'proportional', label: 'Cobra pela parte da pizza' },
      ],
      preview: preview(optionPricingPreview),
      selected: form.fractionOptionPricing === 'full' ? 0 : 1,
    },
    {
      key: 'allowMixedCategories' as const,
      title: 'Salgada e doce juntas',
      options: null,
      preview: preview(mixedCategoriesPreview),
      selected: form.allowMixedCategories ? 0 : 1,
    },
  ];
});
</script>

<template>
  <q-form @submit="submit">
    <q-card v-for="rule in rules" :key="rule.key" flat bordered class="q-mb-md">
      <q-card-section class="row q-col-gutter-md">
        <div class="col-12 col-md-6">
          <h2 class="text-subtitle1 q-mt-none q-mb-sm">{{ rule.title }}</h2>
          <q-option-group
            v-if="rule.key !== 'allowMixedCategories'"
            v-model="form[rule.key]"
            :options="rule.options ?? []"
            :disable="!canManage"
          />
          <q-toggle
            v-else
            v-model="form.allowMixedCategories"
            label="Permitir salgada e doce na mesma pizza"
            :disable="!canManage"
          />
        </div>
        <div class="col-12 col-md-6" :data-preview="rule.key">
          <template v-if="rule.preview.ok">
            <div class="text-caption q-mb-xs">Exemplo: {{ rule.preview.title }}</div>
            <q-list bordered separator>
              <q-item
                v-for="(line, index) in rule.preview.lines"
                :key="line.label"
                :class="{ 'text-weight-bold': index === rule.selected }"
                :aria-current="index === rule.selected ? 'true' : undefined"
              >
                <q-item-section>
                  <q-item-label>
                    {{ line.label }}
                    <q-badge v-if="index === rule.selected" label="Escolhida" />
                  </q-item-label>
                </q-item-section>
                <q-item-section side>{{ line.text }}</q-item-section>
              </q-item>
            </q-list>
          </template>
          <p v-else class="text-caption">{{ rule.preview.reason }}</p>
        </div>
      </q-card-section>
    </q-card>

    <div v-if="canManage" class="row justify-end">
      <q-btn
        type="submit"
        color="primary"
        label="Salvar"
        :loading="saving"
        :disable="!changed || saving"
      />
    </div>
  </q-form>
</template>
