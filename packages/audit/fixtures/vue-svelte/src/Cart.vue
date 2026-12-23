<template>
  <div class="cart ml-4 text-right" :class="{ 'pl-2': dense }">
    <input type="number" v-model="qty" />
    <input :type="'number'" v-model="other" />
    <span :dir="direction">{{ qty }} items</span>
    <p dir="rtl" class="hint">السعر 2 000 ريال</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
const qty = ref(1)
const other = ref(0)
const dense = ref(false)
const direction = ref<'rtl' | 'ltr'>('rtl')
const total = (price: number) => (price * 1.15).toFixed(2)
const label = (count: number) => `${count} منتجات`
</script>

<style scoped lang="scss">
.cart {
  padding-left: 1rem;
  // nested
  .hint {
    text-align: right;
    letter-spacing: 1px;
  }
}
</style>
