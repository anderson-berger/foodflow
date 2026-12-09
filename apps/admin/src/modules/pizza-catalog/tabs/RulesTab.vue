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
import FfButton from '../../../components/ui/FfButton.vue';
import FfCard from '../../../components/ui/FfCard.vue';
import FfOptionCards from '../../../components/ui/FfOptionCards.vue';
import FfSwitchRow from '../../../components/ui/FfSwitchRow.vue';
import FfTag from '../../../components/ui/FfTag.vue';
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
        { value: 'highest', title: 'Cobra o sabor mais caro' },
        { value: 'average', title: 'Cobra a média dos sabores' },
      ],
      preview: preview(pricingRulePreview),
      selected: form.pricingRule === 'highest' ? 0 : 1,
    },
    {
      key: 'fractionOptionPricing' as const,
      title: 'Adicional em parte da pizza',
      options: [
        { value: 'full', title: 'Cobra o preço cheio' },
        { value: 'proportional', title: 'Cobra pela parte da pizza' },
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
  <form @submit.prevent="submit">
    <FfCard v-for="rule in rules" :key="rule.key" :title="rule.title">
      <div class="rule">
        <div class="rule__control">
          <FfOptionCards
            v-if="rule.key === 'pricingRule'"
            v-model="form.pricingRule"
            :options="rule.options ?? []"
            :label="rule.title"
            :disable="!canManage"
          />
          <FfOptionCards
            v-else-if="rule.key === 'fractionOptionPricing'"
            v-model="form.fractionOptionPricing"
            :options="rule.options ?? []"
            :label="rule.title"
            :disable="!canManage"
          />
          <FfSwitchRow
            v-else
            v-model="form.allowMixedCategories"
            title="Permitir salgada e doce na mesma pizza"
            :disable="!canManage"
          />
        </div>
        <div class="rule__preview" :data-preview="rule.key">
          <template v-if="rule.preview.ok">
            <div class="rule__caption">Exemplo: {{ rule.preview.title }}</div>
            <ul class="rule__lines">
              <li
                v-for="(line, index) in rule.preview.lines"
                :key="line.label"
                class="rule__line"
                :class="{ 'rule__line--on': index === rule.selected }"
                :aria-current="index === rule.selected ? 'true' : undefined"
              >
                <span class="rule__label">
                  {{ line.label }}
                  <FfTag v-if="index === rule.selected" tone="primary" label="Escolhida" />
                </span>
                <span class="rule__value">{{ line.text }}</span>
              </li>
            </ul>
          </template>
          <p v-else class="rule__caption">{{ rule.preview.reason }}</p>
        </div>
      </div>
    </FfCard>

    <div v-if="canManage" class="rules__save">
      <FfButton type="submit" label="Salvar" :loading="saving" :disable="!changed || saving" />
    </div>
  </form>
</template>

<style scoped>
.rule {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

.rule__caption {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--ff-text-3);
}

.rule__lines {
  padding: 0;
  margin: 0;
  list-style: none;
  border-radius: var(--ff-radius-option);
  box-shadow: inset 0 0 0 1.5px var(--ff-border);
}

.rule__line {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-top: 1px solid var(--ff-divider);
}

.rule__line:first-child {
  border-top: 0;
}

.rule__line--on {
  font-weight: 700;
  background: var(--ff-primary-soft);
  border-radius: inherit;
}

.rule__label {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.rules__save {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 899px) {
  .rule {
    grid-template-columns: 1fr;
  }
}
</style>
