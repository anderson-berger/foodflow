<script setup lang="ts">
// O carregando da loja, no formato final (spec 003, 7.1).
import { useQuasar } from 'quasar';
import UiProductCardSkeleton from '../../../ui/UiProductCardSkeleton.vue';

const $q = useQuasar();
</script>

<template>
  <div class="skeleton" role="status">
    <span class="skeleton__sr">Carregando a loja</span>
    <div class="skeleton__visual" aria-hidden="true">
      <div class="skeleton__cover"></div>
      <div class="skeleton__rest">
        <div class="skeleton__line skeleton__line--name"></div>
        <div class="skeleton__line skeleton__line--conditions"></div>
        <div class="skeleton__chips">
          <span v-for="n in 4" :key="n" class="skeleton__chip"></span>
        </div>
        <div class="skeleton__cards">
          <UiProductCardSkeleton
            v-for="n in 6"
            :key="n"
            :layout="$q.screen.gt.sm ? 'column' : 'row'"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.skeleton {
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 var(--ff-space-4);
}
.skeleton__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.skeleton__visual,
.skeleton__rest {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-3);
}
.skeleton__cover {
  height: 144px;
  margin: 0 calc(-1 * var(--ff-space-4));
  background: var(--ff-surface-sunken);
}
.skeleton__line {
  height: 20px;
  border-radius: var(--ff-radius-xs);
  background: var(--ff-surface-sunken);
}
.skeleton__line--name {
  width: 55%;
  height: 28px;
}
.skeleton__line--conditions {
  width: 75%;
}
.skeleton__chips {
  display: flex;
  gap: var(--ff-space-2);
  overflow: hidden;
}
.skeleton__chip {
  flex: none;
  width: 96px;
  height: 44px;
  border-radius: var(--ff-radius-pill);
  background: var(--ff-surface-sunken);
}
.skeleton__cards {
  display: flex;
  flex-direction: column;
  gap: var(--ff-space-3);
}
.skeleton__cover,
.skeleton__line,
.skeleton__chip {
  animation: skeleton-pulse 1.4s ease-in-out infinite;
}
@keyframes skeleton-pulse {
  50% {
    opacity: 0.55;
  }
}
@media (min-width: 1024px) {
  .skeleton {
    padding: 0 var(--ff-space-6);
  }
  .skeleton__cover {
    height: 240px;
    margin: 0;
    border-radius: var(--ff-radius-xl);
  }
  .skeleton__rest {
    width: 100%;
    max-width: 816px;
    margin: 0 auto;
  }
  .skeleton__cards {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--ff-space-4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton__cover,
  .skeleton__line,
  .skeleton__chip {
    animation: none;
  }
}
</style>
