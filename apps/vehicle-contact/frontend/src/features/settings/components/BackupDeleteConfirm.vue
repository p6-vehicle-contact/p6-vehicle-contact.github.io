<script setup>
// VC-ADR-101 (owner 2026-12-22): delete one chosen backup set — asks first; the files go to the Drive trash for 30 days.
import { ref } from 'vue'
import { backupDateText, backupErrorText } from '../../../domain/settings/backup-review.js'

const props = defineProps({
  date: { type: String, required: true },
  lastComplete: Boolean, // the only usable set left
  repository: { type: Object, required: true },
})
const emit = defineEmits(['deleted', 'close'])
const busy = ref(false)
const error = ref('')
async function remove() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try {
    const { failed } = await props.repository.backupDelete({ date: props.date })
    emit('deleted', failed ? `ลบชุด ${backupDateText(props.date)} ได้ไม่ครบ เหลือ ${failed} ไฟล์ กดลบอีกครั้งได้` : `ลบชุด ${backupDateText(props.date)} แล้ว`)
  } catch (e) { error.value = backupErrorText(e?.code) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="rounded-box border border-error/40 p-3" role="group" :aria-label="`ยืนยันลบชุด ${backupDateText(date)}`" data-backup-delete>
    <p class="font-semibold">ลบชุดสำรอง {{ backupDateText(date) }} ?</p>
    <p class="text-sm">ไฟล์จะย้ายไปถังขยะของ Google Drive กู้คืนจากที่นั่นได้ภายใน 30 วัน · ข้อมูลในระบบไม่เปลี่ยน</p>
    <p v-if="lastComplete" class="mt-2 text-sm font-semibold text-error">ชุดนี้เป็นชุดที่ใช้กู้ได้ชุดสุดท้าย ลบแล้วจะไม่มีข้อมูลสำรองเหลือ ควรกดสำรองข้อมูลตอนนี้ก่อน</p>
    <p v-if="error" class="mt-2 text-sm text-error" role="alert">{{ error }}</p>
    <div class="mt-3 flex flex-wrap gap-2">
      <button class="btn btn-error min-h-11" type="button" :disabled="busy" data-backup-delete-confirm @click="remove">{{ busy ? 'กำลังลบ… ประมาณครึ่งนาที' : 'ยืนยันลบชุดนี้' }}</button>
      <button class="btn btn-ghost min-h-11" type="button" :disabled="busy" @click="emit('close')">ยกเลิก</button>
    </div>
  </div>
</template>
