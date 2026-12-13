<script setup lang="ts">
// A linha do tempo do dia, de 06h às 06h: só decoração (as barras são os turnos).
import { computed } from 'vue';
import type { TimelineBar } from '../shifts-form';

const props = defineProps<{ bars: TimelineBar[]; nowMinute?: number | null }>();

const START = 6 * 60;
/** Onde cai a hora de agora na janela de 06h às 06h, em %. */
const marker = computed(() =>
  props.nowMinute == null ? null : (((props.nowMinute - START + 1440) % 1440) / 1440) * 100,
);
</script>

<template>
  <div class="timeline" aria-hidden="true">
    <span
      v-for="(bar, index) in bars"
      :key="index"
      class="timeline__bar"
      :style="{ left: `${bar.left}%`, width: `${bar.width}%` }"
    />
    <span v-if="marker !== null" class="timeline__now" :style="{ left: `${marker}%` }" />
  </div>
</template>

<style scoped>
.timeline {
  position: relative;
  height: 10px;
  min-width: 0;
  background: var(--ff-neutral-soft);
  border-radius: 999px;
}

.timeline__bar {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--ff-primary);
  border-radius: 999px;
}

.timeline__now {
  position: absolute;
  top: -4px;
  bottom: -4px;
  width: 2px;
  background: var(--ff-warning-dot);
  border-radius: 1px;
}
</style>
