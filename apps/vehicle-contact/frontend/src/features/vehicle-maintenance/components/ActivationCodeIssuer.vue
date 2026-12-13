<script setup>
// VC-ADR-092 PR 5c (FE 0.9.86; UC-OWNER-05): the unit gives an owner who remembers nothing a one-time activation code,
// after checking his ID card against the vehicle. The code is shown once (the core keeps only its digest), works once,
// for 24 hours; a new code replaces the old one. Permission vehicle.change.approve (the core checks it again).
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { vehicleMaintenanceRepositoryKey } from '../../../application/vehicles/vehicle-maintenance-port.js'
import ConfirmDialog from '../../../components/common/ConfirmDialog.vue'
import { copySecret, useOneTimeSecretGuard } from '../../common/useOneTimeSecretGuard.js'
import { formatBangkokDateTime } from '../../../domain/time/bangkok-date-time.js'

const props = defineProps({
  vehicleId: { type: String, required: true },
  plate: { type: String, default: '' },
  active: { type: Boolean, default: true },
})
const repository = inject(vehicleMaintenanceRepositoryKey)
const idChecked = ref(false)
const confirming = ref(false)
const phase = ref('idle') // idle | submitting | shown | error | uncertain
const issued = ref(null) // {code, expiresAt} — in memory only, cleared when closed or the page is left
const failure = ref('')
const copied = ref(false)
useOneTimeSecretGuard(computed(() => Boolean(issued.value)))
const ERRORS = { VEHICLE_NOT_ACTIVE: 'รถคันนี้ไม่ได้ใช้งานอยู่ ออกรหัสไม่ได้', FORBIDDEN: 'เซสชันนี้ไม่มีสิทธิ์ออกรหัสเปิดใช้' }

function clear() { issued.value = null; copied.value = false; phase.value = 'idle'; idChecked.value = false }
watch(() => props.vehicleId, clear)
onBeforeUnmount(() => { issued.value = null })

async function issue() {
  confirming.value = false
  phase.value = 'submitting'; failure.value = ''; issued.value = null
  try {
    const r = await repository.issueActivationCode({ vehicleId: props.vehicleId })
    issued.value = { code: r.code, expiresAt: r.expiresAt }
    phase.value = 'shown'
  } catch (error) {
    const code = error?.code || 'UNEXPECTED_ERROR'
    phase.value = ['TIMEOUT', 'NETWORK_ERROR'].includes(code) ? 'uncertain' : 'error'
    failure.value = ERRORS[code] || `ออกรหัสไม่สำเร็จ (${code})`
  }
}
async function copy() { copied.value = await copySecret(issued.value.code) }
</script>

<template>
  <div data-activation-code>
    <p class="text-sm text-base-content/80">ใช้เมื่อเจ้าของรถจำเลขรับคำขอไม่ได้ หรือเปลี่ยนเบอร์โทร รหัสใช้เปิดบัญชี / ตั้งรหัสผ่านใหม่ที่หน้า “เปิดใช้บัญชีเจ้าของรถ” ได้ครั้งเดียว ภายใน 24 ชั่วโมง ออกรหัสใหม่แล้วรหัสเดิมใช้ไม่ได้</p>
    <ol class="mt-3 list-decimal space-y-1 pl-5 text-sm">
      <li>ตรวจบัตรประชาชนของผู้มาติดต่อให้ตรงกับเจ้าของรถคันนี้</li>
      <li>ถ้าเปลี่ยนเบอร์โทร แก้เบอร์ที่แท็บ “ผู้ประสานงาน” ก่อน — บัญชีจะผูกกับเบอร์ผู้ติดต่อหลัก</li>
      <li>ออกรหัส แล้วให้รหัสกับเจ้าของรถโดยตรง (เขียนให้ หรืออ่านให้ฟัง)</li>
    </ol>

    <div v-if="issued" class="mt-4 flex flex-col items-start gap-2 rounded-box bg-success p-4 text-success-content" role="status" data-activation-code-shown>
      <p class="font-semibold">รหัสเปิดใช้ของรถ {{ plate }} (แสดงครั้งเดียว)</p>
      <p class="font-mono text-3xl tracking-widest" data-activation-code-value>{{ issued.code }}</p>
      <p class="text-sm">ใช้ได้ถึง {{ formatBangkokDateTime(issued.expiresAt, '-') }} · ระบบไม่เก็บรหัสนี้ ถ้าหายต้องออกใหม่</p>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-sm" type="button" @click="copy">{{ copied ? 'คัดลอกแล้ว' : 'คัดลอกรหัส' }}</button>
        <button class="btn btn-sm" type="button" data-activation-code-close @click="clear">ให้รหัสแล้ว ปิด</button>
      </div>
    </div>
    <template v-else>
      <label class="mt-4 flex min-h-11 cursor-pointer items-start gap-2 rounded-box border border-base-300 p-3">
        <input v-model="idChecked" class="checkbox checkbox-primary mt-0.5" type="checkbox" :disabled="!active" data-activation-id-checked />
        <span>ตรวจบัตรประชาชนแล้ว ตรงกับเจ้าของรถคันนี้</span></label>
      <div class="mt-4 flex justify-end">
        <button class="btn btn-primary" type="button" :disabled="!active || !idChecked || phase === 'submitting'" data-activation-issue @click="confirming = true">
          <span v-if="phase === 'submitting'" class="loading loading-spinner loading-xs"></span>ออกรหัสเปิดใช้ใหม่</button>
      </div>
      <p v-if="!active" class="mt-2 text-sm">รถคันนี้ไม่ได้ใช้งานอยู่ ออกรหัสไม่ได้</p>
    </template>
    <div v-if="phase === 'uncertain'" class="alert alert-warning mt-3" role="alert">ไม่ทราบผลแน่ชัด ถ้ารหัสถูกออกแล้วแต่ไม่ได้แสดง ให้ออกรหัสใหม่ (รหัสใหม่แทนรหัสเดิม)</div>
    <div v-else-if="phase === 'error'" class="alert alert-error mt-3" role="alert">{{ failure }}</div>
  </div>

  <ConfirmDialog :open="confirming" title="ออกรหัสเปิดใช้ใหม่หรือไม่" :message="`รหัสใหม่ของรถ ${plate} จะแสดงครั้งเดียว ใช้ได้ 24 ชั่วโมง และรหัสเดิม (ถ้ามี) จะใช้ไม่ได้`"
    confirm-label="ออกรหัส" @cancel="confirming = false" @confirm="issue" />
</template>
