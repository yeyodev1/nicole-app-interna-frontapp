<script setup lang="ts">
import { computed } from 'vue'
import { portionsText } from '@/utils/wholeCake'

/**
 * Aviso de tortas enteras para el centro de producción (tablet y toma): el entero no se ofrece; se registra
 * como porciones en su porción. Un solo componente con su estilo (revisión de Diego, #201).
 */
const props = defineProps<{ items: Array<{ name: string; portions: number }> }>()
const text = computed(() => portionsText(props.items))
</script>

<template>
  <p v-if="text" class="porc-hint">{{ text }}</p>
</template>

<style scoped>
.porc-hint { margin: 6px 0 0; font-size: .8rem; color: #6d28d9; background: #f3e8ff; border-radius: 8px; padding: 6px 10px; }
</style>
