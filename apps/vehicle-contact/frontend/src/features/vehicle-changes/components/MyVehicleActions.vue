<script setup>
// VC-ADR-092 PR 5a (FE 0.9.83): on "ยานพาหนะของฉัน" the owner asks for a new sticker or stops using the vehicle.
// Step 1 = the form (reason + note), step 2 = the confirm dialog. Retiring cannot be undone by the owner.
import { computed, inject, ref, watch } from 'vue'
import { myVehiclesRepositoryKey } from '../../../application/vehicles/my-vehicles-port.js'
import ConfirmDialog from '../../../components/common/ConfirmDialog.vue'
import { NOTE_MAX, RETIRE_REASON_LABELS, STICKER_REASON_LABELS, STICKER_REVOKE_AT_ONCE, noteProblem } from '../../../domain/vehicles/owner-actions.js'
import { useVehicleOwnerActions } from '../useVehicleOwnerActions.js'

const props = defineProps({
  vehicle: { type: Object, required: true },
  permissions: { type: Array, default: () => [] },
  changes: { type: Array, default: () => [] },
})
const emit = defineEmits(['done'])
const act = useVehicleOwnerActions({ repository: inject(myVehiclesRepositoryKey), permissions: computed(() => props.permissions) })
const open = ref('') // '' | STICKER | RETIRE
const reason = ref('')
const note = ref('')
const shown = ref(false)
const confirming = ref(false)

const labels = computed(() => (open.value === 'RETIRE' ? RETIRE_REASON_LABELS : STICKER_REASON_LABELS))
const pendingSticker = computed(() => props.changes.some((c) => c.requestType === 'STICKER' && c.status === 'PENDING' && c.stickerReason !== 'RENEW'))
const problem = computed(() => (!reason.value ? 'เลือกเหตุผล' : noteProblem(reason.value, note.value)))
const busy = computed(() => act.phase.value === 'submitting')
const plate = computed(() => `${props.vehicle.plate}`)
const confirmText = computed(() => (open.value === 'RETIRE'
  ? `รถ ${plate.value} จะออกจากรายการของคุณ สติกเกอร์ทุกใบของรถคันนี้ใช้ไม่ได้ทันที และยกเลิกเองไม่ได้ (ถ้าจะใช้อีกต้องลงทะเบียนใหม่)`
  : STICKER_REVOKE_AT_ONCE.includes(reason.value)
    ? `สติกเกอร์ใบเดิมของรถ ${plate.value} จะใช้ไม่ได้ทันที แล้วคำขอจะส่งให้หน่วยตรวจสอบ`
    : `คำขอจะส่งให้หน่วยตรวจสอบ สติกเกอร์ใบเดิมยังใช้ได้จนกว่าจะอนุมัติ`))

watch(() => props.vehicle.vehicleId, () => { close(); act.reset() })

function start(kind) { open.value = kind; reason.value = ''; note.value = ''; shown.value = false; act.reset() }
function close() { open.value = ''; confirming.value = false }
function review() { shown.value = true; if (!problem.value) confirming.value = true }
async function confirm() {
  confirming.value = false
  const kind = open.value
  const ok = kind === 'RETIRE' ? await act.retire(props.vehicle.vehicleId, reason.value, note.value)
    : await act.requestSticker(props.vehicle.vehicleId, reason.value, note.value)
  if (!ok) return
  const done = { kind, reason: reason.value, plate: plate.value, ...act.result.value }
  open.value = ''
  emit('done', done)
}
</script>

<template>
  <section class="mt-5 rounded-box border border-base-300 p-4" aria-labelledby="my-vehicle-actions-title" data-owner-actions>
    <h3 id="my-vehicle-actions-title" class="font-semibold">จัดการรถคันนี้</h3>
    <div v-if="!open" class="mt-3 flex flex-wrap gap-2">
      <button class="btn btn-sm min-h-11" type="button" :disabled="!act.canAct.value || pendingSticker" data-owner-action="STICKER" @click="start('STICKER')">ขอสติกเกอร์ใหม่</button>
      <button class="btn btn-sm btn-outline btn-error min-h-11" type="button" :disabled="!act.canAct.value" data-owner-action="RETIRE" @click="start('RETIRE')">แจ้งเลิกใช้รถคันนี้</button>
    </div>
    <p v-if="!open && pendingSticker" class="mt-2 text-sm text-base-content/80">มีคำขอสติกเกอร์ใหม่รอตรวจสอบอยู่ ดูสถานะใน “คำขอของฉัน”</p>

    <fieldset v-if="open" class="fieldset mt-3" :data-owner-form="open">
      <legend class="fieldset-legend font-semibold">{{ open === 'RETIRE' ? 'แจ้งเลิกใช้รถคันนี้' : 'ขอสติกเกอร์ใหม่' }}</legend>
      <div v-if="open === 'RETIRE'" class="alert alert-warning text-sm">เมื่อยืนยัน รถคันนี้จะออกจากรายการของคุณ สติกเกอร์ทุกใบใช้ไม่ได้ทันที และยกเลิกเองไม่ได้</div>
      <div role="radiogroup" :aria-label="open === 'RETIRE' ? 'เหตุผลที่เลิกใช้' : 'เหตุผลที่ขอสติกเกอร์ใหม่'" class="mt-2 grid gap-2">
        <label v-for="(text, code) in labels" :key="code" class="flex min-h-11 cursor-pointer items-center gap-3">
          <input v-model="reason" type="radio" class="radio radio-primary" :name="`owner-reason-${open}`" :value="code" :data-owner-reason="code" />
          <span>{{ text }}</span>
        </label>
      </div>
      <p v-if="open === 'RETIRE' && reason === 'STOLEN'" class="mt-2 text-sm">เจ้าหน้าที่ที่สแกนสติกเกอร์หรือค้นทะเบียนรถคันนี้จะเห็นว่าถูกแจ้งขโมย — แจ้งความที่สถานีตำรวจด้วย</p>
      <p v-if="open === 'STICKER' && STICKER_REVOKE_AT_ONCE.includes(reason)" class="mt-2 text-sm">สติกเกอร์ใบเดิมจะใช้ไม่ได้ทันทีที่ส่งคำขอ</p>
      <label class="field-stack mt-3"><span class="label-text font-semibold">หมายเหตุ{{ reason === 'OTHER' ? ' (ต้องระบุ)' : ' (ถ้ามี)' }}</span>
        <textarea v-model="note" class="textarea textarea-bordered min-h-20 w-full" :maxlength="NOTE_MAX" data-owner-note></textarea></label>
      <p v-if="shown && problem" class="mt-1 text-sm font-medium" role="alert">⚠ {{ problem }}</p>
      <div class="mt-3 flex flex-wrap justify-end gap-2">
        <button class="btn btn-ghost min-h-11" type="button" :disabled="busy" @click="close">ยกเลิก</button>
        <button class="btn min-h-11" :class="open === 'RETIRE' ? 'btn-error' : 'btn-primary'" type="button" :disabled="busy" data-owner-submit @click="review">
          <span v-if="busy" class="loading loading-spinner loading-xs"></span>{{ open === 'RETIRE' ? 'แจ้งเลิกใช้' : 'ส่งคำขอ' }}</button>
      </div>
    </fieldset>

    <div v-if="act.phase.value === 'uncertain'" class="alert alert-warning mt-3">ไม่ทราบผลแน่ชัด อย่าเพิ่งส่งซ้ำ โหลดหน้าใหม่แล้วดู “คำขอของฉัน” ก่อน</div>
    <div v-else-if="act.phase.value === 'error' || act.phase.value === 'forbidden'" class="alert alert-error mt-3" role="alert">{{ act.phase.value === 'forbidden' ? 'เซสชันนี้ไม่มีสิทธิ์ทำรายการนี้' : act.errorText() }}</div>
  </section>

  <ConfirmDialog :open="confirming" :title="open === 'RETIRE' ? 'ยืนยันเลิกใช้รถคันนี้' : 'ยืนยันขอสติกเกอร์ใหม่'" :message="confirmText"
    :confirm-label="open === 'RETIRE' ? 'ยืนยันเลิกใช้' : 'ยืนยันส่งคำขอ'" :busy="busy" @cancel="confirming = false" @confirm="confirm" />
</template>
