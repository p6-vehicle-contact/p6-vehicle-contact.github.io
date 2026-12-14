<script setup>
// The owner asks to renew (owner 2026-12-13): the button sits inside the expiry notice, at the top of the vehicle —
// no form, no reason, no photos: one press and one confirmation.
import { computed, inject, ref } from 'vue'
import { myVehiclesRepositoryKey } from '../../../application/vehicles/my-vehicles-port.js'
import ConfirmDialog from '../../../components/common/ConfirmDialog.vue'
import { RENEW_REASON } from '../../../domain/vehicles/owner-actions.js'
import { useVehicleOwnerActions } from '../useVehicleOwnerActions.js'

const props = defineProps({
  vehicle: { type: Object, required: true },
  permissions: { type: Array, default: () => [] },
  changes: { type: Array, default: () => [] },
})
const emit = defineEmits(['done'])
const act = useVehicleOwnerActions({ repository: inject(myVehiclesRepositoryKey), permissions: computed(() => props.permissions) })
const confirming = ref(false)
const pending = computed(() => props.changes.some((c) => c.requestType === 'STICKER' && c.status === 'PENDING'))
const busy = computed(() => act.phase.value === 'submitting')

async function confirm() {
  const ok = await act.requestSticker(props.vehicle.vehicleId, RENEW_REASON, '')
  confirming.value = false
  if (ok) emit('done', { kind: 'STICKER', reason: RENEW_REASON, plate: props.vehicle.plate, ...act.result.value })
}
</script>

<template>
  <div class="mt-2">
    <p v-if="pending" class="text-sm font-medium">ส่งคำขอแล้ว กำลังรอหน่วยตรวจสอบ</p>
    <button v-else class="btn btn-primary min-h-11" type="button" :disabled="!act.canAct.value || busy" data-owner-action="RENEW" @click="confirming = true">ต่ออายุสติกเกอร์</button>
    <p v-if="act.phase.value === 'uncertain'" class="mt-2 text-sm" role="alert">ไม่ทราบผลแน่ชัด อย่าเพิ่งส่งซ้ำ โหลดหน้าใหม่แล้วดู “คำขอของฉัน” ก่อน</p>
    <p v-else-if="act.phase.value === 'error' || act.phase.value === 'forbidden'" class="mt-2 text-sm font-medium" role="alert">{{ act.phase.value === 'forbidden' ? 'เซสชันนี้ไม่มีสิทธิ์ทำรายการนี้' : act.errorText() }}</p>
    <ConfirmDialog :open="confirming" title="ยืนยันต่ออายุสติกเกอร์" :message="`ส่งคำขอต่ออายุสติกเกอร์ของรถ ${vehicle.plate} ใช้ใบเดิม ไม่ต้องถ่ายรูปใหม่`"
      confirm-label="ยืนยันส่งคำขอ" confirm-class="btn-primary" :busy="busy" @cancel="confirming = false" @confirm="confirm" />
  </div>
</template>
