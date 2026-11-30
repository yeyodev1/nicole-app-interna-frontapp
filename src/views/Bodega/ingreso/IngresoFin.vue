<script setup lang="ts">
import { inject } from 'vue'
import { INGRESO_KEY } from './useIngreso'
import { fmtDay, fmtDayLong, money, pl, shownUnit } from '../bodegaUtils'

const ing = inject(INGRESO_KEY)!
</script>

<template>
        <h3>Revisar y guardar</h3>
        <p class="lead">Al guardar, el inventario sube con lo que llegó y la factura aparece en Fichas de ingreso. Se marca pagada cuando se pague.</p>
        <div class="bd-total"><span class="dk">{{ ing.provider?.name }} · Factura {{ ing.invoiceRef }}</span><span class="big">{{ money(Number(ing.invoiceTotal)) }}</span></div>
        <div class="bd-dates2">
          <div class="bd-dbox"><span class="dk">Fecha de ingreso</span><span class="dv">{{ fmtDayLong(ing.today) }}</span><span class="ds">Fecha de la factura: {{ fmtDay(ing.invoiceDate) }}</span></div>
          <div class="bd-dbox pay"><span class="dk">Fecha de pago</span><span class="dv">{{ fmtDayLong(ing.dueDay) }}</span><span class="ds">{{ Number(ing.creditDays) === 0 ? 'De contado' : `${ing.creditDays} días de crédito` }}</span></div>
        </div>
        <ul class="bd-list bd-panel">
          <li v-for="l in ing.lines" :key="l.key">
            <div class="l"><b>{{ ing.matById.get(l.rawMaterial)?.name }}</b><span>Factura {{ l.invoiceQty }} {{ shownUnit(ing.unitOf(l)) }} · {{ money(Number(l.price)) }} / {{ shownUnit(ing.unitOf(l)) }}</span></div>
            <div class="r"><b>{{ l.receivedQty }} {{ shownUnit(ing.unitOf(l)) }}</b><span>{{ money(Number(l.receivedQty) * Number(l.price)) }}</span></div>
          </li>
        </ul>
        <div class="bd-row"><span class="bd-label">Entra al inventario (sin IVA)</span><b class="bd-num">{{ money(ing.valueIn) }}</b></div>
        <div class="bd-row"><span class="bd-label">Fotos</span><span>{{ ing.goods.length + (ing.invoicePhoto ? 1 : 0) }}</span></div>
        <div v-if="ing.diffLines.length" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div>La ficha queda con aviso: {{ ing.diffLines.length }} {{ pl(ing.diffLines.length, 'producto no cuadra', 'productos no cuadran') }} con la factura.</div></div>
</template>
