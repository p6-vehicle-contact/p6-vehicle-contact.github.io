<script setup>
import { computed, ref, watch } from 'vue'
import ResidenceFields from './ResidenceFields.vue'
import { residenceLine } from '../../../domain/settings/residence.js'
import { provinceLabel } from '../../../domain/reference/provinces.js'

// VC-ADR-095: at approval the reviewer sees where the applicant said they live and which vehicles already use that room
// (at most N per room). The reviewer may change it or mark "not a resident". A full room may still be approved with a reason
// (owner: "อนุมัติเกินได้ + เหตุผล"). v-model = only the fields to send: {} keeps the applicant's answer.
// Mount it with :key = the request id, so a new request starts clean.
const props = defineProps({
  info: { type: Object, required: true }, // toResidenceReview(...)
  failureCode: { type: String, default: '' },
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const asked = props.info.asked
const editing = ref(false)
const value = ref(asked ? { resident: 'yes', building: asked.buildingCode, room: asked.room } : { resident: 'no', building: '', room: '' })
const reason = ref('')
const room = computed(() => (editing.value ? null : props.info.room))
const full = computed(() => Boolean(room.value && room.value.used >= room.value.limit))
const askReason = computed(() => full.value || props.failureCode === 'ROOM_FULL')

const payload = computed(() => {
  const why = askReason.value && reason.value.trim() ? { quotaReason: reason.value.trim() } : {}
  if (!editing.value) return why
  if (value.value.resident !== 'yes') return { residenceNone: true }
  return { residenceBuilding: value.value.building, residenceRoom: value.value.room.trim(), ...why }
})
watch(payload, (v) => emit('update:modelValue', v), { immediate: true })
const ready = computed(() => !editing.value || value.value.resident === 'no' || (value.value.resident === 'yes' && value.value.building && value.value.room.trim()))
const reasonMissing = computed(() => full.value && !reason.value.trim())
defineExpose({ ready, reasonMissing })
</script>

<template>
  <div class="mt-3 rounded-box border border-base-300 p-3" data-residence-review>
    <h3 class="text-sm font-semibold">ที่พัก (อาคาร / ห้อง)</h3>
    <p class="mt-1 text-sm" data-residence-asked>ผู้ยื่นแจ้ง: <strong>{{ asked ? residenceLine(info.buildings, asked.buildingCode, asked.room) : residenceLine() }}</strong></p>
    <div v-if="room" class="mt-2 text-sm" :class="full ? 'alert alert-warning py-2' : ''" data-residence-room-usage>
      <p>ห้องนี้มีรถที่ใช้งานอยู่แล้ว <strong data-residence-used>{{ room.used }}</strong> คัน (กำหนดไม่เกิน {{ room.limit }} คันต่อห้อง){{ full ? ' — ถ้าอนุมัติจะเกินจำนวน' : '' }}</p>
      <ul v-if="room.plates.length" class="mt-1 list-inside list-disc"><li v-for="p in room.plates" :key="p.plate + p.province">{{ p.plate }} {{ provinceLabel(p.province) || p.province }}</li></ul>
    </div>
    <label v-if="info.enabled" class="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input v-model="editing" type="checkbox" class="checkbox" :disabled="disabled" data-residence-edit />แก้ไขที่พัก</label>
    <ResidenceFields v-if="editing" v-model="value" class="mt-2" :buildings="info.buildings" :disabled="disabled" id-prefix="review-residence" />
    <label v-if="askReason" class="field-stack mt-2"><span class="label-text font-semibold">เหตุผลที่อนุมัติเกินจำนวน</span>
      <textarea v-model="reason" class="textarea textarea-bordered w-full" rows="2" maxlength="200" :disabled="disabled" placeholder="เช่น ผู้บังคับบัญชาอนุญาตเป็นกรณีพิเศษ" data-quota-reason></textarea></label>
  </div>
</template>
