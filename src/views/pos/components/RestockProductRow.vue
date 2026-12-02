<script setup lang="ts">
import type { RestockItemData } from '@/views/pos/composables/useDailyClosing';
import RestockCountFields from './RestockCountFields.vue';

const props = defineProps<{
  item: RestockItemData;
  vendido: number | null;
  salesLoading: boolean;
}>();

const emit = defineEmits(['open-losses']);

const getFinalPedido = (): number =>
  props.item.pedidoOverride !== null && props.item.pedidoOverride >= 0 ? props.item.pedidoOverride : 0;

const setPedido = (value: string) => {
  props.item.pedidoOverride = value === '' ? null : Number(value);
};

const isSimpleSupply = () => props.item.isGeneral && !props.item.requiresMinimum;
</script>

<template>
  <div class="product-row" :class="{ 'zero-order': !item.isGeneral && getFinalPedido() === 0, 'is-general': item.isGeneral }">
    <div class="row-header">
      <div class="name-wrap">
        <span class="product-name">{{ item.masterName || item.contificoName || item.productName }}</span>
        <span v-if="item.code" class="master-code">{{ item.code }}</span>
        <span class="unit-badge">{{ item.unit }}</span>
        <span v-if="item.isGeneral" class="tag general">SUMINISTRO</span>
        <span class="tag dest" :class="item.category.toLowerCase()">{{ item.category }}</span>
        <span v-if="!isSimpleSupply()" class="goal-pill" title="Stock mínimo configurado para mañana">
          <i class="fa-solid fa-bullseye"></i> Mín. mañana: <strong>{{ item.stockObjectiveTomorrow }}</strong>
        </span>
      </div>
      <button
        v-if="!isSimpleSupply()"
        type="button"
        class="btn-losses"
        :class="{ 'has-losses': item.detailedLosses.length > 0 }"
        title="Detallar motivos de las bajas"
        @click="emit('open-losses')"
      >
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>{{ item.detailedLosses.length > 0 ? `Bajas: ${item.bajas}` : 'Detallar Bajas' }}</span>
      </button>
    </div>

    <!-- Suministro simple: solo cantidad a pedir -->
    <div v-if="isSimpleSupply()" class="simple-supply">
      <div class="field pedido">
        <label>Cantidad a Pedir</label>
        <input
          type="number" min="0" inputmode="numeric" class="num pedido-input"
          :class="{ 'has-value': getFinalPedido() > 0 }"
          :value="getFinalPedido()"
          @focus="($event.target as HTMLInputElement).select()"
          @input="setPedido(($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="supply-note">
        <i class="fa-solid fa-info-circle"></i>
        <span>Se pedirá directamente a <strong>{{ item.category.toLowerCase() }}</strong>.</span>
      </div>
    </div>

    <!-- Producto de catálogo: ventas + conteo + pedido -->
    <RestockCountFields
      v-else
      :item="item"
      :vendido="vendido"
      :sales-loading="salesLoading"
    />

    <div v-if="item.detailedLosses.length > 0" class="losses-summary">
      <div v-for="(loss, idx) in item.detailedLosses" :key="idx" class="loss-tag">
        <strong>{{ loss.quantity }}</strong>: {{ loss.reason }}
      </div>
    </div>

    <div
      v-if="!item.isGeneral && item.pedidoOverride !== null && item.pedidoOverride > item.stockObjectiveTomorrow"
      class="excess-alert"
    >
      <i class="fa-solid fa-triangle-exclamation"></i>
      <span>
        Pedido <strong>supera el mínimo</strong> en
        <strong class="delta">+{{ item.pedidoOverride - item.stockObjectiveTomorrow }}</strong> unidades
      </span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.master-code {
  font-size: 0.7rem;
  color: #64748b;
  font-weight: 600;
  margin-left: 6px;
}

@include restock-fields;

.product-row {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 1rem 1.1rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.03);

  &.zero-order { opacity: 0.92; }

  &.is-general {
    border-left: 6px solid #6366F1;
    background: #F8FAFF;
  }
}

.row-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.85rem;

  .name-wrap {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .product-name { font-weight: 700; color: #1e293b; font-size: 1rem; }

  .unit-badge {
    background: #f1f5f9; padding: 2px 6px; border-radius: 4px;
    font-size: 0.7rem; color: #64748b; font-weight: 600; text-transform: uppercase;
  }

  .tag {
    font-size: 0.62rem; font-weight: 800; padding: 2px 6px;
    border-radius: 4px; letter-spacing: 0.5px; text-transform: uppercase;

    &.general { background: #EEF2FF; color: #6366F1; }
    &.dest.producción { background: rgba(#A855F7, 0.1); color: #A855F7; }
    &.dest.bodega { background: rgba(#16a34a, 0.1); color: #16a34a; }
  }

  .goal-pill {
    font-size: 0.72rem; color: #475569; background: #f8fafc;
    padding: 3px 8px; border-radius: 6px; border: 1px solid #e2e8f0;
    display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap;

    i { font-size: 0.65rem; color: #94a3b8; }
    strong { color: #0f172a; }
  }
}

.btn-losses {
  background: white; border: 1px solid #fee2e2; color: #ef4444;
  padding: 0.4rem 0.75rem; border-radius: 8px; font-size: 0.8rem; font-weight: 700;
  display: flex; align-items: center; gap: 0.5rem; cursor: pointer;
  transition: all 0.2s; white-space: nowrap; flex-shrink: 0;

  &:hover { background: #fef2f2; border-color: #ef4444; }

  &.has-losses {
    background: #ef4444; color: white; border-color: #ef4444;
    box-shadow: 0 2px 6px rgba(239, 68, 68, 0.25);
  }
}

.simple-supply {
  display: flex; align-items: end; gap: 1.25rem;

  .field { width: 150px; }

  .supply-note {
    display: flex; align-items: center; gap: 0.5rem; font-size: 0.8rem; color: #64748B;
    background: white; padding: 8px 12px; border-radius: 8px; border: 1px dashed #E2E8F0;

    i { color: #6366F1; }
  }
}

.losses-summary {
  margin-top: 0.85rem; display: flex; flex-wrap: wrap; gap: 0.5rem;
  padding-top: 0.6rem; border-top: 1px dashed #e2e8f0;

  .loss-tag {
    background: #fef2f2; color: #991b1b; padding: 2px 8px; border-radius: 4px;
    font-size: 0.75rem; border: 1px solid #fee2e2;

    strong { color: #ef4444; }
  }
}

.excess-alert {
  display: flex; align-items: center; gap: 0.5rem; margin-top: 0.6rem;
  background: #fff7ed; border: 1px solid #fed7aa; border-left: 4px solid #f97316;
  border-radius: 6px; padding: 0.5rem 0.75rem; font-size: 0.82rem; color: #9a3412;

  i { color: #f97316; flex-shrink: 0; }
  .delta { color: #ea580c; font-size: 1rem; }
}

@media (max-width: 560px) {
  .simple-supply { flex-direction: column; align-items: stretch; .field { width: 100%; } }
}
</style>
