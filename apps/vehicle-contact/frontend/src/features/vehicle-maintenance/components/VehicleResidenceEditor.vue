<script setup>
import { computed, ref, watch } from 'vue'
import ResidenceFields from '../../registrations/components/ResidenceFields.vue'
import { residenceLine } from '../../../domain/settings/residence.js'

// VC-ADR-095: move a vehicle to another room, or mark it "not a resident" (owner: "การย้ายห้องพัก ก็คือการปรับปรุงข้อมูล").
// The core counts the new room (at most N per room) and refuses a full one with ROOM_FULL; then the editor may give a reason
// (owner: "อนุมัติเกินได้ + เหตุผล"). Emits save with only the fields to send.
const props = defineProps({
  residence: { type: Object, required: true }, // toVehicleResidence(...)
  failureCode: { type: String, default: '' },
  busy: Boolean,
})
const emit = defineEmits(['save'])
const fromVehicle = (r) => (r.buildingCode ? { resident: 'yes', building: r.buildingCode, room: r.room } : { resident: r.enabled ? '' : 'no', building: '', room: '' })
const value = ref(fromVehicle(props.residence))
const reason = ref('')
watch(() => props.residence, (r) => { value.value = fromVehicle(r); reason.value = '' })
// a building turned off since stays choosable as it is now
const buildings = computed(() => {
  const r = props.residence
  return r.buildingCode && !r.buildings.some((b) => b.code === r.buildingCode) ? [...r.buildings, { code: r.buildingCode, label: `${r.buildingLabel || r.buildingCode} (ปิดใช้แล้ว)` }] : r.buildings
})
const current = computed(() => (props.residence.buildingCode ? residenceLine(buildings.value, props.residence.buildingCode, props.residence.room) : residenceLine()))
const askReason = computed(() => props.failureCode === 'ROOM_FULL')
const canSave = computed(() => !props.busy && (value.value.resident === 'no' || (value.value.resident === 'yes' && value.value.building && value.value.room.trim())))

function save() {
  if (value.value.resident !== 'yes') { emit('save', { residenceNone: true }); return }
  const why = askReason.value && reason.value.trim() ? { quotaReason: reason.value.trim() } : {}
  emit('save', { residenceBuilding: value.value.building, residenceRoom: value.value.room.trim(), ...why })
}
</script>

<template>
  <div data-vehicle-residence>
    <p class="mb-3 text-sm">ที่พักตอนนี้: <strong data-vehicle-residence-current>{{ current }}</strong></p>
    <p v-if="!residence.enabled" class="alert alert-info mb-3 py-2 text-sm">ระบบยังไม่เปิดใช้ข้อมูลอาคาร/ห้องพัก แก้ได้เฉพาะ “ไม่ได้พัก”</p>
    <ResidenceFields v-model="value" :buildings="buildings" :disabled="busy" id-prefix="vehicle-residence" />
    <label v-if="askReason" class="field-stack mt-3"><span class="label-text font-semibold">ห้องนี้มีรถครบจำนวนแล้ว — เหตุผลที่ให้เกินจำนวน</span>
      <textarea v-model="reason" class="textarea textarea-bordered w-full" rows="2" maxlength="200" :disabled="busy" placeholder="เช่น ผู้บังคับบัญชาอนุญาตเป็นกรณีพิเศษ" data-quota-reason></textarea></label>
    <div class="mt-4 flex justify-end"><button class="btn btn-primary" type="button" :disabled="!canSave || (askReason && !reason.trim())" data-vehicle-residence-save @click="save">บันทึกที่พัก</button></div>
  </div>
</template>
