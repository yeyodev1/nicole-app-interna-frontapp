<script setup lang="ts">
import { provide, reactive } from 'vue'
import { createIngreso, INGRESO_KEY } from './ingreso/useIngreso'
import IngresoFactura from './ingreso/IngresoFactura.vue'
import IngresoFotos from './ingreso/IngresoFotos.vue'
import IngresoCorroborar from './ingreso/IngresoCorroborar.vue'
import IngresoCredito from './ingreso/IngresoCredito.vue'
import IngresoFin from './ingreso/IngresoFin.vue'
import './bodega.css'

/**
 * Nuevo ingreso (pedido de Operaciones, 30/11/2026): factura → fotos de lo que llegó → corroborar → crédito → fin.
 * El estado y el guardado viven en ./ingreso/useIngreso.ts; cada paso es un componente (revisión de Diego).
 */
const ing = reactive(createIngreso())
provide(INGRESO_KEY, ing)
</script>

<template>
  <div class="bd-page wizard">
    <div class="bd-head">
      <div><h1><i class="fa-solid fa-truck-ramp-box"></i>Nuevo ingreso</h1><p>Paso {{ ing.step }} de 5 · {{ ing.STEPS[ing.step - 1] }}</p></div>
      <div style="display: flex; gap: 6px">
        <button v-if="ing.step > 1 || ing.mode" class="bd-btn sec sm" @click="ing.restart"><i class="fa-solid fa-rotate-left"></i> Empezar de nuevo</button>
        <router-link class="bd-btn sec sm" to="/bodega" aria-label="Salir del ingreso"><i class="fa-solid fa-xmark"></i></router-link>
      </div>
    </div>
    <div class="bd-prog" aria-hidden="true"><span :style="{ width: `${ing.step * 20}%` }"></span></div>
    <ol class="bd-steps" aria-label="Pasos del ingreso">
      <li v-for="(t, i) in ing.STEPS" :key="t" :class="{ cur: i + 1 === ing.step, done: i + 1 < ing.step }" :aria-current="i + 1 === ing.step ? 'step' : undefined">
        <span class="n"><i v-if="i + 1 < ing.step" class="fa-solid fa-check"></i><template v-else>{{ i + 1 }}</template></span>{{ t }}
      </li>
    </ol>

    <div v-if="ing.loading" class="bd-loading">Cargando…</div>
    <div v-else class="bd-panel bd-wiz-panel"><div class="bd-wiz-body">
      <IngresoFactura v-if="ing.step === 1" />
      <IngresoFotos v-else-if="ing.step === 2" />
      <IngresoCorroborar v-else-if="ing.step === 3" />
      <IngresoCredito v-else-if="ing.step === 4" />
      <IngresoFin v-else />
    </div></div>

    <div v-if="!ing.loading" class="bd-foot sticky">
      <span class="bd-hint">{{ ing.check.ok ? '' : ing.check.msg }}</span>
      <div class="r">
        <button v-if="ing.step > 1" class="bd-btn sec" aria-label="Atrás" @click="ing.back"><i class="fa-solid fa-arrow-left"></i></button>
        <button v-if="ing.step < 5" class="bd-btn pri" :disabled="!ing.check.ok || ing.reading" @click="ing.next">Siguiente <i class="fa-solid fa-arrow-right"></i></button>
        <button v-else class="bd-btn pri" :disabled="ing.saving" @click="ing.save"><i class="fa-solid fa-floppy-disk"></i> {{ ing.saving ? 'Guardando…' : 'Guardar ficha' }}</button>
      </div>
    </div>
  </div>
</template>
