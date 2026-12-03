<script setup lang="ts">
import type { CollaborationSummary } from '@/services/collaboration.service'

defineProps<{ data: CollaborationSummary }>()
const money = (n = 0) => `$${n.toFixed(2).replace('.', ',')}`
</script>

<template>
  <section class="lot" aria-labelledby="lot-title">
    <div class="lot__card lot__card--main">
      <p class="lot__eyebrow">Lote {{ data.lot!.number }} · {{ data.lot!.size }} unidades</p>
      <h2 id="lot-title" class="lot__count">
        <b>{{ data.lot!.sold }}</b
        ><span>vendidos</span>
      </h2>
      <progress
        class="lot__bar"
        :max="data.lot!.size"
        :value="data.lot!.sold"
        aria-labelledby="lot-title"
      ></progress>
      <p class="lot__left" role="status">
        <template v-if="data.lot!.soldOut"
          >Lote {{ data.lot!.number }} agotado. Nicole abre el siguiente lote.</template
        >
        <template v-else
          >Quedan <b>{{ data.lot!.left }}</b> de {{ data.lot!.size }}</template
        >
      </p>
    </div>
    <div class="lot__card">
      <p class="lot__eyebrow">Tu parte estimada</p>
      <p class="lot__money">{{ money(data.estimated) }}</p>
      <p class="lot__note">
        {{ Math.round(data.commissionRate * 100) }} % de {{ data.units }} panettones vendidos en
        total ({{ money(data.perUnit) }} por unidad, sobre {{ money(data.product!.priceNoIva) }} sin
        IVA). Se liquida según el acuerdo.
      </p>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use './collab' as *;

.lot {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;

  &__card {
    flex: 1 1 260px;
    background: $cream;
    border: 1px solid $line;
    border-radius: 22px;
    padding: 24px;

    &--main {
      flex-basis: 380px;
      background: $grape;
      color: $champagne;
      border-color: $grape;
    }
  }

  &__eyebrow {
    margin: 0 0 8px;
    font-size: 12px;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    font-weight: 600;
  }

  &__count {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 0 0 14px;
    font-weight: 400;

    b {
      font-size: clamp(48px, 8vw, 80px);
      line-height: 0.9;
    }

    span {
      color: $lilac;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      font-size: 14px;
    }
  }

  &__bar {
    appearance: none;
    border: 0 solid;
    overflow: clip;
    inline-size: 100%;
    block-size: 12px;
    border-radius: 99px;
    background: rgba(255, 241, 225, 0.18);
  }

  &__bar::-webkit-progress-bar {
    background: transparent;
  }

  &__bar::-webkit-progress-value {
    background: linear-gradient(90deg, $lilac, $champagne);
    border-radius: 99px;
    transition: inline-size 0.3s;
  }

  &__bar::-moz-progress-bar {
    background: linear-gradient(90deg, $lilac, $champagne);
    border-radius: 99px;
  }

  &__left {
    margin: 10px 0 0;
    color: $lilac;
  }

  &__money {
    margin: 0 0 8px;
    font-size: 44px;
    font-weight: 700;
    color: $grape;
  }

  &__note {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: $mauve;
  }
}
</style>
