<script setup>
// The approver renews at the desk (an owner without an account): one press, then a second to confirm.
import { ref } from 'vue'

const props = defineProps({ renew: { type: Function, required: true } })
const step = ref('idle') // idle | confirm | busy | error
const failure = ref('')
async function go() {
  step.value = 'busy'
  try { await props.renew(); step.value = 'idle' } catch (error) { failure.value = error?.code || 'UNEXPECTED_ERROR'; step.value = 'error' }
}
</script>

<template>
  <div class="mt-2 flex flex-wrap items-center gap-2">
    <button v-if="step === 'idle' || step === 'error'" class="btn btn-sm min-h-11" type="button" data-sticker-renew @click="step = 'confirm'">ต่ออายุสติกเกอร์</button>
    <template v-else>
      <button class="btn btn-sm btn-primary min-h-11" type="button" :disabled="step === 'busy'" data-sticker-renew-confirm @click="go"><span v-if="step === 'busy'" class="loading loading-spinner loading-xs"></span>ยืนยันต่ออายุ (ใช้ใบเดิม)</button>
      <button class="btn btn-sm btn-ghost min-h-11" type="button" :disabled="step === 'busy'" @click="step = 'idle'">ยกเลิก</button>
    </template>
    <p v-if="step === 'error'" class="text-sm font-medium" role="alert">ต่ออายุไม่สำเร็จ ({{ failure }})</p>
  </div>
</template>
