<script setup>
// VC-ADR-100 (owner 2026-12-22): how often the nightly job backs up — weekly (default), every night, or off.
import { computed, ref, watch } from 'vue'
import { BACKUP_FREQUENCIES } from '../../../domain/settings/backup-schedule.js'

const props = defineProps({
  value: { type: Object, required: true }, // {frequency}
  canManage: Boolean,
  phase: { type: String, default: 'idle' },
  failureCode: { type: String, default: '' },
})
const emit = defineEmits(['save'])
const draft = ref(props.value.frequency)
watch(() => props.value.frequency, (f) => { draft.value = f })
const dirty = computed(() => draft.value !== props.value.frequency)
const busy = computed(() => props.phase === 'submitting')
function save() { if (dirty.value && !busy.value) emit('save', { frequency: draft.value }) }
</script>

<template>
  <section class="card card-border bg-base-100 shadow-none" aria-labelledby="backup-schedule-title" data-backup-schedule>
    <div class="card-body gap-4">
      <div>
        <h2 id="backup-schedule-title" class="card-title text-lg">ความถี่การสำรองข้อมูลอัตโนมัติ</h2>
        <p class="text-sm text-base-content/80">ปุ่ม "สำรองข้อมูลตอนนี้" ใช้ได้เสมอไม่ว่าจะเลือกแบบใด</p>
      </div>
      <div v-if="phase === 'error' || phase === 'uncertain'" class="alert alert-error" role="alert"><span>{{ phase === 'uncertain' ? 'ไม่สามารถยืนยันผลการบันทึกได้ กรุณาโหลดหน้าใหม่' : `บันทึกไม่สำเร็จ${failureCode ? ` (${failureCode})` : ''}` }}</span></div>
      <div v-else-if="phase === 'success' && !dirty" class="alert alert-success" role="status"><span>บันทึกความถี่การสำรองแล้ว</span></div>
      <fieldset class="space-y-2" :disabled="!canManage || busy">
        <legend class="sr-only">ความถี่การสำรองข้อมูลอัตโนมัติ</legend>
        <label v-for="f in BACKUP_FREQUENCIES" :key="f.value" class="flex min-h-11 cursor-pointer items-start gap-3">
          <input v-model="draft" class="radio mt-0.5" type="radio" name="backup-frequency" :value="f.value" :data-backup-frequency="f.value" />
          <span><span class="font-semibold">{{ f.label }}</span><span class="block text-sm text-base-content/80">{{ f.help }}</span></span>
        </label>
      </fieldset>
      <div v-if="draft === 'OFF'" class="alert alert-warning" role="status"><span>เมื่อปิด ระบบไม่มีสำเนาข้อมูลอื่น และจะไม่ลบรถถาวรที่อนุมัติไว้ เพราะระบบลบเฉพาะคืนที่สำรองสำเร็จ</span></div>
      <div v-if="canManage" class="flex justify-end gap-2">
        <button class="btn" type="button" :disabled="!dirty || busy" @click="draft = value.frequency">ยกเลิกการแก้ไข</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || busy" data-backup-schedule-save @click="save"><span v-if="busy" class="loading loading-spinner loading-sm"></span>บันทึก</button>
      </div>
    </div>
  </section>
</template>
