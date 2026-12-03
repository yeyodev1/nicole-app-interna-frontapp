<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { collaborationService, type CollaborationSummary } from '@/services/collaboration.service'
import { useLogout } from '@/composables/useLogout'
import CollabLot from '@/components/collaboration/CollabLot.vue'
import CollabDaily from '@/components/collaboration/CollabDaily.vue'
import CollabRecent from '@/components/collaboration/CollabRecent.vue'
import CollabAdmin from '@/components/collaboration/CollabAdmin.vue'

/**
 * Panel de la colaboración Panettone de Autor × Michela Pincay. Las cifras salen de las ventas
 * reales (Contífico + pedidos de la app); se actualiza solo cada minuto mientras la pestaña está a la vista.
 */
const REFRESH_MS = 60_000
const logout = useLogout()
const data = ref<CollaborationSummary | null>(null)
const error = ref('')
let timer: ReturnType<typeof setInterval> | undefined

async function load() {
  try {
    data.value = await collaborationService.summary()
    error.value = ''
  } catch (e: any) {
    // Con datos en pantalla se dejan los últimos; solo se avisa si no hay nada que mostrar.
    error.value =
      e?.response?.data?.message || 'No pudimos cargar las ventas. Intenta en un momento.'
  }
}

const onVisible = () => {
  if (document.visibilityState === 'visible') load()
}

onMounted(() => {
  load()
  timer = setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
})

const time = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleTimeString('es-EC', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Guayaquil',
      })
    : ''
</script>

<template>
  <main class="collab">
    <header class="collab__head">
      <div>
        <p class="collab__brand">Nicole <span>×</span> Michela Pincay</p>
        <h1 class="collab__title">Tu panel de ventas</h1>
        <p v-if="data?.linked" class="collab__sub">
          {{ data.product!.name }} · ${{
            data.product!.priceWithIva.toFixed(2).replace('.', ',')
          }}
          con IVA
          <span v-if="data.updatedAt"> · actualizado {{ time(data.updatedAt) }}</span>
        </p>
      </div>
      <button class="collab__logout" type="button" @click="logout()">Salir</button>
    </header>

    <CollabAdmin v-if="data?.canManage" :data="data" @changed="load" />

    <p v-if="!data && !error" class="collab__state" role="status">Cargando ventas…</p>
    <p v-else-if="!data && error" class="collab__state" role="alert">{{ error }}</p>
    <p v-else-if="data && !data.linked" class="collab__state">
      Muy pronto. El panel se activa cuando el Panettone de Autor esté listo para la venta.
    </p>
    <template v-else-if="data">
      <CollabLot :data="data" />
      <CollabDaily :daily="data.daily || []" />
      <CollabRecent :sales="data.recent || []" />
      <p class="collab__fine">
        Acceso privado de la colaboración: solo ventas, sin datos de clientes. Cifras estimadas; se
        liquida según el acuerdo.
      </p>
    </template>
  </main>
</template>

<style scoped lang="scss">
@use '@/components/collaboration/collab' as *;

.collab {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-inline-size: 1040px;
  margin: 0 auto;
  padding: 32px 20px 60px;
  min-block-size: 100%;
  color: $grape;

  &__head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
  }

  &__brand {
    margin: 0 0 6px;
    font-size: 13px;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: $mauve;

    span {
      color: $lilac;
    }
  }

  &__title {
    margin: 0;
    font-size: clamp(32px, 5vw, 48px);
    line-height: 1;
  }

  &__sub {
    margin: 8px 0 0;
    color: $mauve;
  }

  &__logout {
    border: 1.5px solid $grape;
    background: transparent;
    color: $grape;
    border-radius: 99px;
    padding: 8px 18px;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $mauve;
      outline-offset: 2px;
    }
  }

  &__state {
    background: $cream;
    border: 1px solid $line;
    border-radius: 22px;
    padding: 28px;
    font-size: 18px;
    margin: 0;
  }

  &__fine {
    margin: 0;
    font-size: 13px;
    color: $mauve;
    text-align: center;
  }
}
</style>
