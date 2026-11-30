<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import bodegaService from '@/services/bodega.service'
import '../bodega.css'

/** Menú inferior del usuario de bodega en el celular. Se esconde durante el Nuevo ingreso (tiene su propio botón abajo). */
const route = useRoute()
const overdue = ref(0)
const hidden = computed(() => route.path.startsWith('/bodega/ingreso'))
const cur = computed(() => {
  const p = route.path
  if (p.startsWith('/bodega/fichas')) return 'fichas'
  if (p.startsWith('/bodega/enviar')) return 'enviar'
  if (p.startsWith('/bodega/inventario') || p.startsWith('/bodega/meses') || p.startsWith('/bodega/mas')) return 'mas'
  return 'mes'
})
const loadOverdue = async () => {
  try {
    overdue.value = (await bodegaService.receipts('vencidas')).length
  } catch {
    overdue.value = 0
  }
}
onMounted(loadOverdue)
watch(() => route.path, loadOverdue)
</script>

<template>
  <nav v-if="!hidden" class="bd-tabbar" aria-label="Menú de bodega">
    <router-link to="/bodega" :class="{ on: cur === 'mes' }"><i class="fa-solid fa-chart-simple"></i>Mes</router-link>
    <router-link to="/bodega/fichas" :class="{ on: cur === 'fichas' }"><i class="fa-solid fa-file-invoice-dollar"></i>Fichas<span v-if="overdue" class="tb">{{ overdue }}</span></router-link>
    <router-link to="/bodega/ingreso" aria-label="Nuevo ingreso"><span class="ring"><i class="fa-solid fa-plus"></i></span>Ingreso</router-link>
    <router-link to="/bodega/enviar" :class="{ on: cur === 'enviar' }"><i class="fa-solid fa-dolly"></i>Enviar</router-link>
    <router-link to="/bodega/mas" :class="{ on: cur === 'mas' }"><i class="fa-solid fa-bars"></i>Más</router-link>
  </nav>
</template>
