<script setup lang="ts">
/** ▲ ▼ para ordenar categorías y productos en Ajustes. */
defineProps<{ first: boolean; last: boolean; label: string }>()
const emit = defineEmits<{ move: [d: -1 | 1] }>()
</script>

<template>
  <span class="ord">
    <button :disabled="first" :aria-label="`Subir ${label}`" @click="emit('move', -1)">▲</button>
    <button :disabled="last" :aria-label="`Bajar ${label}`" @click="emit('move', 1)">▼</button>
  </span>
</template>

<style scoped>
.ord { display: inline-flex; flex-direction: column; gap: 2px; }
.ord button { width: 26px; height: 18px; padding: 0; border: 1px solid #e8ecf2; border-radius: 6px; background: #fff; color: #64748b; font-size: .6rem; line-height: 1; cursor: pointer; }
.ord button:disabled { opacity: .35; cursor: default; }
@media (max-width: 860px) { .ord { flex-direction: row; } }
</style>
