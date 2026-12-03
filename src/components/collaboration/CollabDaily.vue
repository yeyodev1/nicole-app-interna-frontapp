<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ daily: { day: string; units: number }[] }>()
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const label = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`
const max = computed(() => Math.max(1, ...props.daily.map((d) => d.units)))
</script>

<template>
  <section class="daily" aria-labelledby="daily-title">
    <h3 id="daily-title" class="daily__title">Panettones vendidos por día</h3>
    <ol class="daily__bars">
      <li
        v-for="d in daily"
        :key="d.day"
        class="daily__item"
        :aria-label="`${label(d.day)}: ${d.units} panettones`"
      >
        <span class="daily__value" aria-hidden="true">{{ d.units }}</span>
        <span
          class="daily__bar"
          :style="{ blockSize: `${(d.units / max) * 100}%` }"
          aria-hidden="true"
        ></span>
        <span class="daily__day" aria-hidden="true">{{ label(d.day) }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss">
@use './collab' as *;

.daily {
  background: $cream;
  border: 1px solid $line;
  border-radius: 22px;
  padding: 24px;

  &__title {
    margin: 0 0 18px;
    color: $grape;
  }

  &__bars {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    block-size: 200px;
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-x: auto;
  }

  &__item {
    flex: 1 0 34px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    block-size: 100%;
    gap: 4px;
  }

  &__value {
    font-size: 12px;
    font-weight: 600;
    color: $grape;
  }

  &__bar {
    inline-size: 100%;
    min-block-size: 2px;
    max-block-size: calc(100% - 40px);
    border-radius: 8px 8px 2px 2px;
    background: linear-gradient(180deg, $mauve, $grape);
  }

  &__day {
    font-size: 11px;
    color: $mauve;
    white-space: nowrap;
  }
}
</style>
