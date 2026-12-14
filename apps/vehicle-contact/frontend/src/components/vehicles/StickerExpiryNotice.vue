<script setup>
// The sticker's end date: yellow when expired or ending soon (it still works — the notice only says so).
import { thaiDay } from '../../domain/vehicles/sticker-expiry.js'

defineProps({ expiry: { type: Object, default: null } })
</script>

<template>
  <div v-if="expiry && (expiry.expired || expiry.renewable)" class="alert alert-warning" role="status" data-sticker-expiry>
    <div>
      <p class="font-semibold">{{ expiry.expired ? `สติกเกอร์หมดอายุเมื่อ ${thaiDay(expiry.validUntil)}` : `สติกเกอร์จะหมดอายุ ${thaiDay(expiry.validUntil)}` }}</p>
      <p class="text-sm">ยังใช้สติกเกอร์ใบเดิมได้ เมื่อต่ออายุแล้วไม่ต้องเปลี่ยนใบและไม่ต้องถ่ายรูปใหม่</p>
      <slot />
    </div>
  </div>
  <p v-else-if="expiry" class="text-sm" data-sticker-expiry>สติกเกอร์ใช้ได้ถึง {{ thaiDay(expiry.validUntil) }}</p>
</template>
