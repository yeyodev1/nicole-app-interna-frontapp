<script setup lang="ts">
/** Casilla de pagado: un toque marca; si ya está pagada, el padre abre el desmarcar con motivo. */
defineProps<{ paid: boolean; busy?: boolean }>()
defineEmits<{ (e: 'toggle'): void }>()
</script>

<template>
  <button type="button" class="bd-pay" :class="{ on: paid }" :aria-pressed="paid" :disabled="busy" @click.stop="$emit('toggle')">
    <span class="box"><i v-if="paid" class="fa-solid fa-check"></i></span>
    {{ paid ? 'Pagada' : 'Marcar pagada' }}
  </button>
</template>
