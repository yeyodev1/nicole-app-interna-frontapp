<script setup lang="ts">
import type { CollaborationSale } from '@/services/collaboration.service'

defineProps<{ sales: CollaborationSale[] }>()
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const day = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`
const DELIVERY: Record<string, string> = {
  delivery: 'Delivery',
  retiro: 'Retiro en tienda',
  local: 'Compra en el local',
}
</script>

<template>
  <section class="recent" aria-labelledby="recent-title">
    <h3 id="recent-title" class="recent__title">Últimas ventas</h3>
    <p v-if="!sales.length" class="recent__empty">Todavía no hay ventas.</p>
    <table v-else class="recent__table">
      <thead>
        <tr>
          <th scope="col">Fecha</th>
          <th scope="col">Canal</th>
          <th scope="col">Entrega</th>
          <th scope="col" class="recent__num">Unidades</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(s, i) in sales" :key="i">
          <td>{{ day(s.day) }}</td>
          <td>{{ s.channel }}</td>
          <td>{{ DELIVERY[s.deliveryType] || s.deliveryType }}</td>
          <td class="recent__num">{{ s.units }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped lang="scss">
@use './collab' as *;

.recent {
  background: $cream;
  border: 1px solid $line;
  border-radius: 22px;
  padding: 24px;
  overflow-x: auto;

  &__title {
    margin: 0 0 14px;
    color: $grape;
  }

  &__empty {
    margin: 0;
    color: $mauve;
  }

  &__table {
    inline-size: 100%;
    border-collapse: collapse;
    font-size: 14px;
    color: $grape;

    th {
      text-align: left;
      font-size: 12px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      padding: 8px 10px;
      border-bottom: 1px solid $line;
    }

    td {
      padding: 10px;
      border-bottom: 1px dashed $line;
    }
  }

  &__num {
    text-align: right !important;
  }
}
</style>
