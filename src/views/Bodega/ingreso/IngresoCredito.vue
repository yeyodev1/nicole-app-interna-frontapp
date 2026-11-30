<script setup lang="ts">
import { inject } from 'vue'
import { INGRESO_KEY } from './useIngreso'
import { fmtDay, fmtDayLong } from '../bodegaUtils'

const ing = inject(INGRESO_KEY)!
</script>

<template>
        <h3>Días de crédito</h3>
        <p class="lead">{{ ing.provider?.name }} tiene <b>{{ ing.provider?.creditDays ? `${ing.provider.creditDays} días de crédito` : 'pago de contado' }}</b> en su ficha. Si esta factura tiene otro plazo, cámbialo aquí; solo afecta a esta factura.</p>
        <div class="bd-row" style="justify-content: flex-start">
          <div class="bd-field"><label for="dias">Días de crédito</label><div class="bd-qty"><input id="dias" v-model.number="ing.creditDays" class="bd-inp num" style="max-width: 120px; font-size: 1.3rem; font-weight: 700" type="number" inputmode="numeric" min="0" ing.step="1" /><span class="u">días</span></div></div>
          <div class="bd-chips"><button v-for="d in [0, 8, 15, 30, 45, 60]" :key="d" class="bd-chip" :class="{ on: ing.creditDays === d }" @click="ing.creditDays = d">{{ d === 0 ? 'Contado' : `${d} días` }}</button></div>
        </div>
        <div class="bd-dates2">
          <div class="bd-dbox"><span class="dk">Fecha de ingreso</span><span class="dv">{{ fmtDayLong(ing.today) }}</span><span class="ds">Hoy, el día que llegó la mercadería</span></div>
          <div class="bd-dbox pay"><span class="dk">Fecha de pago</span><span class="dv">{{ fmtDayLong(ing.dueDay) }}</span><span class="ds">Fecha de la factura ({{ fmtDay(ing.invoiceDate) }}) + {{ Number(ing.creditDays) || 0 }} días</span></div>
        </div>
</template>
