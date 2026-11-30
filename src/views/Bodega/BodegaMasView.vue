<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import ConfirmationModal from '@/components/ConfirmationModal.vue'
import './bodega.css'

/** "Más" del menú inferior en el celular: inventario, meses anteriores y cerrar sesión. */
const router = useRouter()
const user = (() => {
  try {
    return JSON.parse(localStorage.getItem('user_info') || '{}')
  } catch {
    return {}
  }
})()
const confirmOut = ref(false)
function logout() {
  confirmOut.value = false
  localStorage.removeItem('access_token')
  localStorage.removeItem('user_info')
  router.push('/login')
}
</script>

<template>
  <div class="bd-page">
    <div class="bd-head"><div><h1><i class="fa-solid fa-bars"></i>Más</h1></div></div>
    <div class="bd-panel bd-menu">
      <router-link to="/bodega/inventario"><i class="fa-solid fa-boxes-stacked"></i><span><b>Inventario</b><small>Lo que hay en bodega y su valor</small></span><i class="fa-solid fa-chevron-right"></i></router-link>
      <router-link to="/bodega/meses"><i class="fa-solid fa-box-archive"></i><span><b>Meses anteriores</b><small>Meses cerrados, solo consulta</small></span><i class="fa-solid fa-chevron-right"></i></router-link>
    </div>
    <div class="bd-panel bd-menu">
      <div><i class="fa-solid fa-user"></i><span><b>{{ user.name || 'Bodega' }}</b><small>{{ user.email || '' }}</small></span></div>
      <button @click="confirmOut = true"><i class="fa-solid fa-arrow-right-from-bracket"></i><span><b>Cerrar sesión</b></span><i class="fa-solid fa-chevron-right"></i></button>
    </div>
    <ConfirmationModal :isOpen="confirmOut" title="Cerrar Sesión" message="¿Estás seguro que deseas cerrar sesión?" confirmText="Cerrar Sesión" cancelText="Cancelar" :isDangerous="true" @close="confirmOut = false" @confirm="logout" />
  </div>
</template>
