<script setup>
// VC-ADR-092 (FE 0.9.85): the thresholds of the warning badges the approver sees in "ประวัติผู้ยื่น". The system admin
// sets them here (owner 2026-12-07 "ผู้ใช้สามารถตั้งค่าได้ผ่านหน้า setting"); the server checks the ranges and audits
// before → after. A badge only informs; nothing is blocked.
import { computed, ref, watch } from 'vue'
import { WATCH_DEFAULTS, WATCH_GROUPS, validWatch, validWatchField, watchRange } from '../../../domain/settings/applicant-watch.js'

const props = defineProps({
  value: { type: Object, required: true },
  canManage: { type: Boolean, default: false },
  phase: { type: String, default: 'idle' }, // idle | submitting | success | error | uncertain | forbidden
  failureCode: { type: String, default: '' },
})
const emit = defineEmits(['save'])
const keys = Object.keys(WATCH_DEFAULTS)
const draft = ref({ ...props.value })
watch(() => props.value, (v) => { draft.value = { ...v } })
const values = computed(() => Object.fromEntries(keys.map((k) => [k, Number(draft.value[k])])))
const valid = computed(() => validWatch(values.value))
const dirty = computed(() => keys.some((k) => values.value[k] !== props.value[k]))
const isDefault = computed(() => keys.every((k) => values.value[k] === WATCH_DEFAULTS[k]))
const busy = computed(() => props.phase === 'submitting')
const range = (k) => `${watchRange(k)[0]}–${watchRange(k)[1].toLocaleString('th-TH')}`
function save() { if (props.canManage && valid.value && dirty.value && !busy.value) emit('save', values.value) }
</script>

<template>
  <section class="card card-border bg-base-100 shadow-none" aria-labelledby="applicant-watch-title" data-applicant-watch>
    <div class="card-body gap-4">
      <div>
        <h2 id="applicant-watch-title" class="card-title">เกณฑ์ข้อสังเกตในการอนุมัติ</h2>
        <p class="text-sm text-base-content/80">ผู้อนุมัติจะเห็นข้อสังเกตในแผง “ประวัติผู้ยื่น” เมื่อจำนวนถึงเกณฑ์นี้ ข้อสังเกตใช้ประกอบการพิจารณาเท่านั้น ไม่ได้ปิดกั้นการอนุมัติ การเปลี่ยนค่าถูกบันทึกใน audit</p>
      </div>
      <div v-if="phase === 'error' || phase === 'uncertain' || phase === 'forbidden'" class="alert alert-error" role="alert"><span>{{ phase === 'uncertain' ? 'ไม่สามารถยืนยันผลการบันทึกได้ กรุณาโหลดหน้าใหม่' : `บันทึกไม่สำเร็จ${failureCode ? ` (${failureCode})` : ''}` }}</span></div>
      <div v-else-if="phase === 'success' && !dirty" class="alert alert-success" role="status" data-applicant-watch-saved><span>บันทึกเกณฑ์ข้อสังเกตแล้ว</span></div>
      <fieldset v-for="g in WATCH_GROUPS" :key="g.title" class="fieldset rounded-box border border-base-300 p-3">
        <legend class="fieldset-legend font-semibold">{{ g.title }}</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <label v-for="f in g.fields" :key="f.key" class="field-stack">
            <span class="label-text font-semibold">{{ f.label }} ({{ f.unit }})</span>
            <input v-model="draft[f.key]" class="input input-bordered text-right" :class="validWatchField(f.key, Number(draft[f.key])) ? '' : 'input-error'" type="number" inputmode="numeric"
              :min="watchRange(f.key)[0]" :max="watchRange(f.key)[1]" :disabled="!canManage || busy" :data-watch="f.key" />
            <span class="text-xs text-base-content/80">ช่วง {{ range(f.key) }} · ค่าเริ่มต้น {{ WATCH_DEFAULTS[f.key] }}{{ f.hint ? ` · ${f.hint}` : '' }}</span>
          </label>
        </div>
      </fieldset>
      <p v-if="!valid" class="text-sm font-medium text-error" role="alert">ค่าต้องเป็นจำนวนเต็มในช่วงที่กำหนด</p>
      <p v-if="!canManage" class="text-sm text-base-content/80">เซสชันนี้ดูได้อย่างเดียว</p>
      <div class="flex flex-wrap justify-end gap-2">
        <button class="btn" type="button" :disabled="!canManage || isDefault || busy" data-applicant-watch-defaults @click="draft = { ...WATCH_DEFAULTS }">ใช้ค่าเริ่มต้น</button>
        <button class="btn" type="button" :disabled="!dirty || busy" @click="draft = { ...value }">ยกเลิกการแก้ไข</button>
        <button class="btn btn-primary" type="button" :disabled="!canManage || !dirty || !valid || busy" data-applicant-watch-save @click="save"><span v-if="busy" class="loading loading-spinner loading-sm"></span>บันทึก</button>
      </div>
    </div>
  </section>
</template>
