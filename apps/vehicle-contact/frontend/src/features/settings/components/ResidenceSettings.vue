<script setup>
import { computed, ref, watch } from 'vue'
import { RESIDENCE_LIMITS } from '../../../domain/settings/residence.js'

// VC-ADR-095: the system admin keeps the housing buildings, at most N vehicles per room and the switch. A building is never
// deleted, only turned off (vehicles keep pointing at it). The server checks again and audits (RESIDENCE_UPDATED).
const props = defineProps({
  value: { type: Object, required: true },
  canManage: Boolean,
  phase: { type: String, default: 'idle' },
  failureCode: { type: String, default: '' },
})
const emit = defineEmits(['save'])
const copy = (v) => ({ enabled: v.enabled, perRoom: v.perRoom, buildings: v.buildings.map((b) => ({ ...b })) })
const draft = ref(copy(props.value))
const newLabel = ref('')
watch(() => props.value, (v) => { draft.value = copy(v) })
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(copy(props.value)))
const busy = computed(() => props.phase === 'submitting')
const activeCount = computed(() => draft.value.buildings.filter((b) => b.active).length)
const perRoomOk = computed(() => Number.isInteger(draft.value.perRoom) && draft.value.perRoom >= RESIDENCE_LIMITS.perRoomMin && draft.value.perRoom <= RESIDENCE_LIMITS.perRoomMax)
const problem = computed(() => (!perRoomOk.value ? `จำนวนรถต่อห้องต้องอยู่ระหว่าง ${RESIDENCE_LIMITS.perRoomMin}–${RESIDENCE_LIMITS.perRoomMax} คัน`
  : draft.value.enabled && !activeCount.value ? 'เปิดใช้ได้เมื่อมีอาคารที่ใช้งานอย่างน้อย 1 อาคาร'
    : draft.value.buildings.some((b) => !b.label.trim()) ? 'ชื่ออาคารต้องไม่ว่าง' : ''))
// a new building gets the next free code B1, B2, … (the code never changes, so renaming a building is safe)
function addBuilding() {
  const label = newLabel.value.trim()
  if (!label || draft.value.buildings.length >= RESIDENCE_LIMITS.buildingsMax) return
  const used = new Set(draft.value.buildings.map((b) => b.code))
  let n = 1; while (used.has(`B${n}`)) n++
  draft.value.buildings.push({ code: `B${n}`, label: label.slice(0, RESIDENCE_LIMITS.labelMax), active: true })
  newLabel.value = ''
}
function save() { if (dirty.value && !busy.value && !problem.value) emit('save', copy(draft.value)) }
</script>

<template>
  <section class="card card-border bg-base-100 shadow-none" aria-labelledby="residence-title" data-residence-settings>
    <div class="card-body gap-4">
      <div>
        <h2 id="residence-title" class="card-title">อาคารบ้านพักและจำนวนรถต่อห้อง</h2>
        <p class="text-sm text-base-content/80">เมื่อเปิดใช้ ผู้ยื่นคำขอที่พักในอาคารบ้านพักจะเลือกอาคารและกรอกเลขห้อง ผู้อนุมัติแก้ได้ และระบบนับรถที่ใช้งานอยู่ในแต่ละห้องไม่ให้เกินจำนวนที่กำหนด (อนุมัติเกินได้เมื่อใส่เหตุผล) การเปลี่ยนค่าถูกบันทึกใน audit</p>
      </div>
      <div v-if="phase === 'error' || phase === 'uncertain' || phase === 'forbidden'" class="alert alert-error" role="alert"><span>{{ phase === 'uncertain' ? 'ไม่สามารถยืนยันผลการบันทึกได้ กรุณาโหลดหน้าใหม่' : `บันทึกไม่สำเร็จ${failureCode ? ` (${failureCode})` : ''}` }}</span></div>
      <div v-else-if="phase === 'success' && !dirty" class="alert alert-success" role="status" data-residence-saved><span>บันทึกการตั้งค่าอาคาร/ห้องพักแล้ว</span></div>
      <label class="flex min-h-11 cursor-pointer items-center gap-3"><input v-model="draft.enabled" type="checkbox" class="toggle toggle-primary" :disabled="!canManage || busy" data-residence-enabled /><span class="font-semibold">{{ draft.enabled ? 'เปิดใช้ข้อมูลอาคาร/ห้องพัก' : 'ปิดอยู่ (คำขอไม่ถามอาคาร/ห้อง)' }}</span></label>
      <label class="field-stack max-w-xs"><span class="label-text font-semibold">จำนวนรถสูงสุดต่อห้อง (คัน)</span><input v-model.number="draft.perRoom" class="input input-bordered w-full text-right" type="number" :min="RESIDENCE_LIMITS.perRoomMin" :max="RESIDENCE_LIMITS.perRoomMax" :disabled="!canManage || busy" data-residence-per-room /></label>
      <div>
        <p class="label-text mb-2 font-semibold">อาคาร ({{ activeCount }} ใช้งาน / {{ draft.buildings.length }})</p>
        <ul class="space-y-2" aria-label="รายการอาคาร">
          <li v-for="b in draft.buildings" :key="b.code" class="flex flex-wrap items-center gap-2" data-residence-building>
            <span class="badge badge-ghost font-mono">{{ b.code }}</span>
            <input v-model="b.label" class="input input-bordered input-sm min-w-40 flex-1" :maxlength="RESIDENCE_LIMITS.labelMax" :aria-label="`ชื่ออาคาร ${b.code}`" :disabled="!canManage || busy" />
            <label class="flex cursor-pointer items-center gap-2 text-sm"><input v-model="b.active" type="checkbox" class="checkbox checkbox-sm" :disabled="!canManage || busy" />ใช้งาน</label>
          </li>
        </ul>
        <div v-if="canManage" class="mt-3 flex flex-wrap gap-2">
          <input v-model="newLabel" class="input input-bordered input-sm min-w-40 flex-1" :maxlength="RESIDENCE_LIMITS.labelMax" placeholder="ชื่ออาคารใหม่ เช่น อาคาร 1" aria-label="ชื่ออาคารใหม่" :disabled="busy" data-residence-new-label @keydown.enter.prevent="addBuilding" />
          <button class="btn btn-sm" type="button" :disabled="busy || !newLabel.trim()" data-residence-add @click="addBuilding">เพิ่มอาคาร</button>
        </div>
        <p class="mt-2 text-xs text-base-content/70">อาคารลบไม่ได้ ถ้าไม่ใช้แล้วให้เอาเครื่องหมาย "ใช้งาน" ออก รถที่อยู่อาคารนั้นยังแสดงชื่อเดิม</p>
      </div>
      <p v-if="problem" class="text-sm font-medium" role="alert">⚠ {{ problem }}</p>
      <div v-if="canManage" class="flex justify-end gap-2">
        <button class="btn" type="button" :disabled="!dirty || busy" @click="draft = copy(value)">ยกเลิกการแก้ไข</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || busy || !!problem" data-residence-save @click="save"><span v-if="busy" class="loading loading-spinner loading-sm"></span>บันทึก</button>
      </div>
    </div>
  </section>
</template>
