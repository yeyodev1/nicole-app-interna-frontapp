<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import type { PendingDelete } from '@/composables/useCatalogEdits'

/**
 * Confirmación al borrar en Ajustes (Operaciones, 02/12/2026), con <dialog> y showModal(): el navegador se
 * encarga del foco, de Esc y de bloquear lo de atrás. En Producto terminado ofrece Desactivar en vez de Borrar.
 */
const props = defineProps<{ pending: PendingDelete | null; canDeactivate: boolean }>()
const emit = defineEmits<{ cancel: []; confirm: []; deactivate: [] }>()

const dlg = ref<HTMLDialogElement | null>(null)
function sync() {
  const d = dlg.value
  if (!d) return
  if (props.pending && !d.open) d.showModal()
  else if (!props.pending && d.open) d.close()
}
watch(() => props.pending, sync, { flush: 'post' })
onMounted(sync)
// Clic fuera de la tarjeta (en el fondo del diálogo) = cancelar.
const onClick = (ev: MouseEvent) => { if (ev.target === dlg.value) emit('cancel') }
</script>

<template>
  <dialog ref="dlg" class="del-dlg" aria-labelledby="del-title" @cancel.prevent="emit('cancel')" @click="onClick">
    <div v-if="pending" class="del-card">
      <h3 id="del-title">{{ pending.kind === 'category' ? '¿Borrar la categoría?' : '¿Borrar el producto?' }}</h3>
      <p v-if="pending.kind === 'category'">¿Seguro que quieres borrar la categoría <b>{{ pending.name }}</b>?</p>
      <template v-else>
        <p>¿Seguro que quieres borrar <b>{{ pending.name }}</b> ({{ pending.code }}) de la lista?</p>
        <p v-if="canDeactivate" class="del-hint">
          Si solo dejó de producirse, mejor <b>desactívalo</b>: deja de salir en la tablet y en la toma, pero su historial se sigue viendo.
        </p>
      </template>
      <p class="del-hint">El cambio se aplica al tocar <b>Guardar cambios</b>.</p>
      <div class="del-actions">
        <button class="btn sm ghost" @click="emit('cancel')">Cancelar</button>
        <button v-if="canDeactivate" class="btn sm" @click="emit('deactivate')">Desactivar</button>
        <button class="btn sm danger" @click="emit('confirm')">Borrar</button>
      </div>
    </div>
  </dialog>
</template>

<style lang="scss" scoped>
@use '@/views/inventory/inventory.scss';
.del-dlg { border: 0; padding: 0; background: transparent; max-width: 460px; width: calc(100% - 2rem); }
.del-dlg::backdrop { background: rgba(15, 23, 42, .45); }
.del-card { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; background: #fff; border-radius: 16px; padding: 22px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 20px 50px -20px rgba(0, 0, 0, .35); }
.del-card h3 { margin: 0; font-size: 1.15rem; color: #1e293b; }
.del-card p { margin: 0; color: #334155; }
.del-hint { font-size: .88rem; color: #64748b !important; }
.del-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
.btn.danger { background: #b91c1c; color: #fff; border-color: #b91c1c; }
</style>
