<script setup lang="ts">
import { computed } from 'vue'
import type { MonthSummary } from '@/services/bodega.service'
import { money, qty } from '../bodegaUtils'

/** Lo que recibió cada empresa en el mes: cantidad y valor al costo promedio. */
const props = defineProps<{ products: MonthSummary['products']; emptyText?: string }>()
const totals = computed(() => ({
  nicole: props.products.reduce((s, p) => s + (p.nicole?.value || 0), 0),
  sucree: props.products.reduce((s, p) => s + (p.sucree?.value || 0), 0),
}))
</script>

<template>
  <div v-if="!products.length" class="bd-empty"><i class="fa-solid fa-dolly"></i><p>{{ emptyText || 'Todavía no hay envíos a producción este mes.' }}</p></div>
  <div v-else class="bd-tw">
    <table class="bd-t">
      <thead>
        <tr>
          <th>Producto</th>
          <th class="num"><span class="bd-dot nicole"></span>La Finestra</th>
          <th class="num"><span class="bd-dot sucree"></span>Sucrenda</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in products" :key="p.rawMaterial">
          <td>{{ p.name }}</td>
          <td class="num">
            <template v-if="p.nicole"><b>{{ qty(p.nicole.quantity, p.unit) }}</b><span class="cv">{{ money(p.nicole.value) }}</span></template>
            <span v-else class="bd-faint">—</span>
          </td>
          <td class="num">
            <template v-if="p.sucree"><b>{{ qty(p.sucree.quantity, p.unit) }}</b><span class="cv">{{ money(p.sucree.value) }}</span></template>
            <span v-else class="bd-faint">—</span>
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr><td>Total</td><td class="num">{{ money(totals.nicole) }}</td><td class="num">{{ money(totals.sucree) }}</td></tr>
      </tfoot>
    </table>
  </div>
</template>
