<script setup lang="ts">
import { inject } from 'vue'
import { INGRESO_KEY } from './useIngreso'

const ing = inject(INGRESO_KEY)!
</script>

<template>
        <h3>Foto de la factura</h3>
        <p class="lead">Lo primero es la factura. {{ ing.readerOn ? 'La app lee el proveedor, el número, la fecha, el total y los productos.' : 'Tómale foto y copia los datos del papel.' }}</p>
        <div v-if="ing.reading" class="bd-scan"><img :src="ing.invoicePhoto" alt="Factura" /><div class="bd-note brand"><i class="fa-solid fa-spinner fa-spin"></i><div>Leyendo la factura… puede tardar hasta un minuto.</div></div></div>
        <div v-else-if="!ing.mode" class="bd-scan">
          <i class="fa-solid fa-file-invoice big-ic"></i>
          <label class="bd-btn pri lg" for="invPhoto"><i class="fa-solid fa-camera"></i> Tomar foto de la factura</label>
          <input id="invPhoto" type="file" accept="image/*" capture="environment" hidden @change="ing.onInvoicePhoto" />
          <button class="bd-link" @click="ing.startManual()">Ingresar a mano, sin foto</button>
        </div>
        <template v-else>
          <div v-if="ing.mode === 'ai'" class="bd-note ok"><i class="fa-solid fa-wand-magic-sparkles"></i><div>La app leyó la factura. Revisa los datos y corrige lo que no coincida con el papel.</div></div>
          <div v-if="ing.readNote" class="bd-note" :class="ing.mode === 'ai' ? 'warn' : ''"><i class="fa-solid fa-circle-info"></i><div>{{ ing.readNote }}</div></div>
          <div v-if="ing.unknownProvider" class="bd-note warn"><i class="fa-solid fa-triangle-exclamation"></i><div>El proveedor de la factura (<b>{{ ing.unknownProvider }}</b>) no está en la lista. Elígelo abajo; si no existe, pide al gerente de bodega que lo cree.</div></div>
          <div class="bd-fgrid">
            <div class="bd-field bd-span2">
              <label for="prov">Proveedor <span v-if="ing.mode === 'ai' && ing.providerId" class="bd-read">leído</span></label>
              <select id="prov" v-model="ing.providerId" class="bd-inp"><option value="">Elegir proveedor…</option><option v-for="p in ing.providers" :key="p.id" :value="p.id">{{ p.name }}</option></select>
            </div>
            <div class="bd-field"><label for="num">N° de factura</label><input id="num" v-model="ing.invoiceRef" class="bd-inp" placeholder="001-001-000000000" /></div>
            <div class="bd-field"><label for="fecha">Fecha de la factura</label><input id="fecha" v-model="ing.invoiceDate" type="date" class="bd-inp" :max="ing.today" /></div>
            <div class="bd-field"><span class="bd-label">RUC</span><div class="bd-ro">{{ ing.provider?.ruc || '—' }}</div></div>
            <div class="bd-field"><label for="tot">Total a pagar (con IVA)</label><div class="bd-money"><span>$</span><input id="tot" v-model.number="ing.invoiceTotal" type="number" inputmode="decimal" ing.step="0.01" min="0" class="bd-inp num" /></div></div>
          </div>
          <div v-if="ing.invoicePhoto" class="bd-row"><img :src="ing.invoicePhoto" alt="Foto de la factura" style="max-height: 90px; border-radius: 8px" /><label class="bd-link" for="invPhoto2">Volver a tomar la foto</label><input id="invPhoto2" type="file" accept="image/*" capture="environment" hidden @change="ing.onInvoicePhoto" /></div>
        </template>
</template>
