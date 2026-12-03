<script setup lang="ts">
import { ref } from 'vue'
import { collaborationService, type CollaborationSummary } from '@/services/collaboration.service'
import { useToast } from '@/composables/useToast'

/** Solo Dirección: enlazar el producto de Contífico y abrir el siguiente lote. Michela no lo ve. */
const props = defineProps<{ data: CollaborationSummary }>()
const emit = defineEmits<{ (e: 'changed'): void }>()
const toast = useToast()
const code = ref(props.data.product?.code || '')
const busy = ref(false)

const errorOf = (e: any) => e?.response?.data?.message || e?.message || 'No se pudo guardar'

async function link() {
  if (busy.value || !code.value.trim()) return
  busy.value = true
  try {
    const p = await collaborationService.linkProduct(code.value.trim())
    toast.add(`Enlazado a ${p.code} · ${p.name}`, 'success')
    emit('changed')
  } catch (e) {
    toast.add(errorOf(e), 'error', 5000)
  } finally {
    busy.value = false
  }
}

async function openNextLot() {
  const next = (props.data.lot?.number || 1) + 1
  if (
    busy.value ||
    !window.confirm(
      `¿Abrir el Lote ${next} de ${props.data.lot?.size} unidades? La web vuelve a vender.`,
    )
  )
    return
  busy.value = true
  try {
    await collaborationService.setLotsOpen(next)
    toast.add(`Lote ${next} abierto`, 'success')
    emit('changed')
  } catch (e) {
    toast.add(errorOf(e), 'error', 5000)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="admin" aria-label="Ajustes de la colaboración">
    <form class="admin__search" @submit.prevent="link">
      <label for="collab-code" class="admin__label">Producto en Contífico</label>
      <div class="admin__row">
        <input
          id="collab-code"
          v-model="code"
          class="admin__input"
          placeholder="Código, ej. PAN-020"
          autocomplete="off"
        />
        <button class="admin__btn" type="submit" :disabled="busy">Enlazar</button>
      </div>
      <p v-if="data.product" class="admin__hint">
        {{ data.product.code }} · {{ data.product.name }}
      </p>
      <p v-else class="admin__hint">
        Aún sin enlazar: Michela ve "Muy pronto" hasta que se ponga el código.
      </p>
    </form>
    <button
      v-if="data.lot"
      class="admin__btn admin__btn--ghost"
      type="button"
      :disabled="busy"
      @click="openNextLot"
    >
      Abrir Lote {{ data.lot.number + 1 }}
    </button>
  </section>
</template>

<style scoped lang="scss">
@use './collab' as *;

.admin {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  border: 1px dashed $mauve;
  border-radius: 18px;
  padding: 16px 20px;
  background: rgba(227, 186, 215, 0.25);

  &__search {
    flex: 1 1 320px;
  }

  &__label {
    display: block;
    font-weight: 600;
    margin-bottom: 6px;
    color: $grape;
  }

  &__row {
    display: flex;
    gap: 8px;
  }

  &__input {
    flex: 1;
    min-inline-size: 0;
    border: 1px solid $line;
    border-radius: 12px;
    padding: 10px 14px;
    font-size: 15px;
    background: #fff;
  }

  &__btn {
    border: 1.5px solid $grape;
    background: $grape;
    color: $champagne;
    border-radius: 99px;
    padding: 10px 20px;
    font-weight: 600;
    cursor: pointer;

    &--ghost {
      background: transparent;
      color: $grape;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }

    &:focus-visible {
      outline: 2px solid $mauve;
      outline-offset: 2px;
    }
  }

  &__hint {
    margin: 6px 0 0;
    font-size: 13px;
    color: $mauve;
  }
}
</style>
