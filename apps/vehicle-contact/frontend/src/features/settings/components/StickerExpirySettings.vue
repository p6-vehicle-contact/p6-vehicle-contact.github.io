<script setup>
// owner 2026-12-13: how many days a sticker is valid (0 = it does not expire). Stickers already issued keep their dates.
import { computed, ref, watch } from 'vue'

const props = defineProps({
  value: { type: Object, required: true }, // {days, since}
  canManage: Boolean,
  phase: { type: String, default: 'idle' },
  failureCode: { type: String, default: '' },
})
const emit = defineEmits(['save'])
const draft = ref(props.value.days)
watch(() => props.value.days, (d) => { draft.value = d })
const days = computed(() => Number(draft.value))
const valid = computed(() => draft.value !== '' && Number.isSafeInteger(days.value) && days.value >= 0 && days.value <= 3650)
const dirty = computed(() => days.value !== props.value.days)
const busy = computed(() => props.phase === 'submitting')
function save() { if (valid.value && dirty.value && !busy.value) emit('save', { days: days.value }) }
</script>

<template>
  <section class="card card-border bg-base-100 shadow-none" aria-labelledby="expiry-settings-title" data-expiry-settings>
    <div class="card-body gap-4">
      <div>
        <h2 id="expiry-settings-title" class="card-title">อายุสติกเกอร์</h2>
        <p class="text-sm text-base-content/80">สติกเกอร์ที่หมดอายุยังสแกนได้ตามปกติ ระบบเพียงแจ้งว่าหมดอายุ และต่ออายุได้ก่อนหมด 30 วันโดยใช้ใบเดิม</p>
      </div>
      <div v-if="phase === 'error' || phase === 'uncertain'" class="alert alert-error" role="alert"><span>{{ phase === 'uncertain' ? 'ไม่สามารถยืนยันผลการบันทึกได้ กรุณาโหลดหน้าใหม่' : `บันทึกไม่สำเร็จ${failureCode ? ` (${failureCode})` : ''}` }}</span></div>
      <div v-else-if="phase === 'success' && !dirty" class="alert alert-success" role="status"><span>บันทึกอายุสติกเกอร์แล้ว</span></div>
      <label class="field-stack max-w-xs">
        <span class="label-text font-semibold">อายุ (จำนวนวัน) · 0 = ไม่มีวันหมดอายุ</span>
        <input v-model="draft" class="input input-bordered" :class="valid ? '' : 'input-error'" type="number" inputmode="numeric" min="0" max="3650" :disabled="!canManage || busy" data-expiry-days />
      </label>
      <p v-if="!valid" class="text-sm font-medium text-error" role="alert">ตั้งได้ 0 ถึง 3,650 วัน</p>
      <div v-else-if="dirty" class="alert alert-warning" role="status"><span>มีผลกับสติกเกอร์ที่ออกหลังจากนี้ ใบที่ออกไปแล้วมีวันหมดอายุเดิม ส่วนใบเก่าที่ยังไม่มีวันหมดอายุจะเริ่มนับจากวันที่เปิดใช้</span></div>
      <div v-if="canManage" class="flex justify-end gap-2">
        <button class="btn" type="button" :disabled="!dirty || busy" @click="draft = value.days">ยกเลิกการแก้ไข</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || !valid || busy" data-expiry-save @click="save"><span v-if="busy" class="loading loading-spinner loading-sm"></span>บันทึก</button>
      </div>
    </div>
  </section>
</template>
