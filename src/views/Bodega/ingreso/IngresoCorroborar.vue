<script setup lang="ts">
import { inject } from 'vue'
import { INGRESO_KEY } from './useIngreso'
import { shownUnit } from '../bodegaUtils'

const ing = inject(INGRESO_KEY)!
</script>

<template>
        <h3>Corroborar lo que llegó</h3>
        <p class="lead">{{ ing.mode === 'ai' ? 'Las cantidades vienen de la factura. Cuenta y cambia solo lo que no llegó completo.' : 'Agrega cada producto de la factura con su cantidad y precio, y pon cuánto llegó.' }} Al inventario entra lo que llegó.</p>
        <div class="bd-cards">
          <div v-for="(l, i) in ing.lines" :key="l.key" class="bd-card">
            <div class="bd-card-h">
              <select v-model="l.rawMaterial" class="bd-inp" :aria-label="`Producto ${i + 1}`" @change="ing.onMaterial(l)"><option value="">Elegir producto…</option><option v-for="m in ing.materials" :key="m.id" :value="m.id">{{ m.name }}</option></select>
              <button class="bd-icon-btn" :aria-label="`Quitar producto ${i + 1}`" @click="ing.lines.splice(i, 1)"><i class="fa-solid fa-trash-can"></i></button>
            </div>
            <div v-if="l.description" class="bd-card-sub">En la factura: {{ l.description }}</div>
            <div class="bd-row">
              <span class="bd-label">Factura dice</span>
              <div class="bd-qty" style="max-width: 170px"><input v-model.number="l.invoiceQty" class="bd-inp num" type="number" inputmode="decimal" min="0" ing.step="any" aria-label="Cantidad en la factura" @input="ing.onInvoiceQty(l)" /><span class="u">{{ shownUnit(ing.unitOf(l)) }}</span></div>
            </div>
            <div class="bd-row">
              <span class="bd-label">Llegó</span>
              <div class="bd-stp">
                <button class="bd-sb" aria-label="Restar uno" @click="ing.bump(l, -1)">−</button>
                <input v-model.number="l.receivedQty" class="bd-inp" type="number" inputmode="decimal" min="0" ing.step="any" aria-label="Cantidad que llegó" @input="l.touched = true" />
                <button class="bd-sb" aria-label="Sumar uno" @click="ing.bump(l, 1)">+</button>
                <span class="u">{{ shownUnit(ing.unitOf(l)) }}</span>
              </div>
            </div>
            <div class="bd-row">
              <span class="bd-label">Precio por {{ shownUnit(ing.unitOf(l)) }}, sin IVA</span>
              <div class="bd-money" style="max-width: 170px"><span>$</span><input v-model.number="l.price" class="bd-inp num" type="number" inputmode="decimal" min="0" ing.step="any" aria-label="Precio unitario sin IVA" /></div>
            </div>
            <div v-if="ing.diffText(l)"><span class="bd-pill" :class="ing.diffText(l)!.cls"><i v-if="ing.diffText(l)!.cls === 'ok'" class="fa-solid fa-check"></i> {{ ing.diffText(l)!.t }}</span></div>
          </div>
        </div>
        <button class="bd-btn sec" @click="ing.lines.push(ing.newLine())"><i class="fa-solid fa-plus"></i> Agregar producto</button>
        <div v-if="ing.diffLines.length" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div><b>Lo que llegó no cuadra con la factura.</b> Al inventario entra lo que llegó y la ficha queda con el aviso para reclamar al proveedor.</div></div>
</template>
