<script setup lang="ts">
import { inject } from 'vue'
import { INGRESO_KEY } from './useIngreso'

const ing = inject(INGRESO_KEY)!
</script>

<template>
        <h3>Foto de lo que llegó</h3>
        <p class="lead">Una foto general y las que hagan falta de cajas o productos dañados. Quedan en la ficha como respaldo (máximo 6).</p>
        <div class="bd-photos">
          <div v-for="(p, i) in ing.goods" :key="i" class="bd-photo"><img :src="p" :alt="`Foto ${i + 1} de lo que llegó`" /><button class="x" :aria-label="`Quitar foto ${i + 1}`" @click="ing.goods.splice(i, 1)"><i class="fa-solid fa-xmark"></i></button></div>
          <label v-if="ing.goods.length < 6" class="bd-photo add" for="goodsPhoto"><i class="fa-solid fa-camera fa-lg"></i>Tomar o subir foto</label>
        </div>
        <input id="goodsPhoto" type="file" accept="image/*" capture="environment" multiple hidden @change="ing.onGoodsPhotos" />
</template>
