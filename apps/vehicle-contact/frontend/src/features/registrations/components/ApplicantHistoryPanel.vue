<script setup>
// VC-ADR-092 PR 5b (FE 0.9.84; UC-ADMIN-14): the applicant's history at approval — the warning badges first, then four
// tabs (vehicles, registration requests, stickers, change / sticker requests). Owner 2026-12-07: "ต้องการให้การพิจารณา
// มีเหตุผลประกอบครบทุกด้านเท่าที่เป็นไปได้". The badges inform; the approver decides. Numbers align right.
import { computed, inject, ref, watch } from 'vue'
import { applicantHistoryRepositoryKey } from '../../../application/registrations/applicant-history-port.js'
import { formatBangkokDateTime } from '../../../domain/time/bangkok-date-time.js'
import { provinceLabel } from '../../../domain/reference/provinces.js'
import { formatThaiPhone } from '../../../domain/reference/vehicle-presentation.js'
import { qrReasonLabel } from '../../../domain/reference/qr-reasons.js'
import { badgeText, roomLabel, changeFieldsLabel, endedByLabel, requestStatusLabel, retireReasonLabel, reviewReasonLabel, stickerRequestReasonLabel,
  stickerStatusLabel, vehicleStatusLabel } from '../../../domain/review/applicant-history.js'
import { useApplicantHistory } from '../useApplicantHistory.js'

// VC-ADR-094: phone instead of requestId = the system admin's lookup from a mobile number (audit page)
const props = defineProps({ requestId: { type: String, default: '' }, phone: { type: String, default: '' }, permissions: { type: Array, default: () => [] } })
const work = useApplicantHistory({ repository: inject(applicantHistoryRepositoryKey), permissions: computed(() => props.permissions), byPhone: Boolean(props.phone) })
const tab = ref('vehicles')
const h = computed(() => work.history.value)
const tabs = computed(() => [
  { id: 'vehicles', label: 'รถ', n: h.value?.vehicles.length || 0 },
  { id: 'requests', label: 'คำขอลงทะเบียน', n: h.value?.requests.length || 0 },
  { id: 'stickers', label: 'สติกเกอร์', n: h.value?.stickers.length || 0 },
  { id: 'changes', label: 'คำขอแก้ไข / สติกเกอร์', n: h.value?.changes.length || 0 }])
const when = (v) => formatBangkokDateTime(v, '—')
// VC-ADR-095 PR 2: the room columns only when someone has a room
const withRooms = computed(() => Boolean(h.value && (h.value.rooms.length || h.value.vehicles.some((v) => v.room) || h.value.requests.some((r) => r.room))))
const roomLine = (x) => `${roomLabel(x)}${x.plates.length ? ` (${x.plates.join(', ')})` : ''}${x.asked ? ' ← ห้องที่ขอ' : ''}`
const plateOf = (plate, province) => [plate, provinceLabel(province) || province].filter(Boolean).join(' ') || '—'
watch(() => props.phone || props.requestId, (key) => { tab.value = 'vehicles'; work.load(key) }, { immediate: true })
</script>

<template>
  <section v-if="work.phase.value !== 'hidden' && work.phase.value !== 'idle'" class="mt-3 rounded-box border border-base-300 p-3" aria-labelledby="applicant-history-title" data-applicant-history>
    <h3 id="applicant-history-title" class="text-sm font-semibold">{{ phone ? 'ประวัติของเบอร์นี้' : 'ประวัติผู้ยื่น' }}<template v-if="h"><template v-if="h.subject.name"> · {{ h.subject.name }}</template> · <span class="font-mono">{{ formatThaiPhone(h.subject.phone) }}</span></template></h3>
    <div v-if="work.phase.value === 'loading'" class="mt-2 flex items-center gap-2 text-sm" role="status"><span class="loading loading-spinner loading-sm"></span>กำลังโหลดประวัติ</div>
    <div v-else-if="work.phase.value === 'forbidden'" class="mt-2 text-sm text-base-content/80">เซสชันนี้ไม่มีสิทธิ์ดูประวัติผู้ยื่น</div>
    <div v-else-if="work.phase.value === 'error'" class="alert alert-error mt-2 py-2"><span>{{ phone && work.failure.value?.code === 'INVALID_REQUEST' ? 'เบอร์มือถือไม่ถูกต้อง กรุณาตรวจแล้วพิมพ์ใหม่' : `โหลดประวัติไม่สำเร็จ (${work.failure.value?.code})` }}</span><button class="btn btn-sm" type="button" @click="work.load(requestId)">ลองอีกครั้ง</button></div>
    <template v-else-if="h">
      <ul v-if="h.badges.length" class="mt-2 flex flex-wrap gap-1.5" aria-label="ข้อสังเกต" data-applicant-badges>
        <li v-for="b in h.badges" :key="b.code" class="badge h-auto min-h-6 py-1" :class="b.level === 'RED' ? 'badge-error' : 'badge-warning'" :data-badge="b.code">{{ b.level === 'RED' ? '⚠ ' : '' }}{{ badgeText(b, h.watch) }}</li>
      </ul>
      <p v-else class="mt-2 text-sm" data-applicant-badges-none>ไม่พบข้อสังเกต</p>
      <p v-if="h.rooms.length" class="mt-2 text-sm" data-applicant-rooms>ห้องพัก: {{ h.rooms.map(roomLine).join(' · ') }}</p>
      <p v-if="h.names.length > 1" class="mt-2 text-sm">ชื่อที่ใช้กับเบอร์นี้: {{ h.names.join(' · ') }}</p>
      <div role="tablist" class="tabs tabs-border mt-2 flex-nowrap overflow-x-auto" aria-label="ประวัติผู้ยื่น">
        <button v-for="t in tabs" :id="`ah-tab-${t.id}`" :key="t.id" role="tab" type="button" class="tab whitespace-nowrap" :class="{ 'tab-active': tab === t.id }"
          :aria-selected="tab === t.id" :aria-controls="`ah-panel-${t.id}`" :data-ah-tab="t.id" @click="tab = t.id">{{ t.label }} ({{ t.n }})</button>
      </div>
      <div :id="`ah-panel-${tab}`" role="tabpanel" :aria-labelledby="`ah-tab-${tab}`" tabindex="0" class="p6-table-wrap mt-2">
        <p v-if="!tabs.find((t) => t.id === tab).n" class="p-2 text-sm text-base-content/80">ไม่มีรายการ</p>
        <table v-else-if="tab === 'vehicles'" class="p6-table" aria-label="รถของผู้ยื่น">
          <thead><tr><th>ทะเบียน</th><th>สถานะ</th><th>ลงทะเบียน</th><th>สิ้นสุด</th><th class="p6-col-number">ถือครอง (วัน)</th><th class="p6-col-number">สติกเกอร์ (ใบ)</th><th v-if="withRooms">ห้องพัก</th><th>หมายเหตุ</th></tr></thead>
          <tbody><tr v-for="v in h.vehicles" :key="v.vehicleId">
            <td class="p6-col-nowrap">{{ plateOf(v.plate, v.provinceCode) }}</td><td class="p6-col-status">{{ vehicleStatusLabel(v.status) }}</td>
            <td class="p6-col-date">{{ when(v.registeredAt) }}</td><td class="p6-col-date">{{ v.endedAt ? when(v.endedAt) : '—' }}</td>
            <td class="p6-col-number">{{ v.heldDays ?? '—' }}</td><td class="p6-col-number">{{ v.stickers }}</td><td v-if="withRooms" class="p6-col-nowrap" data-ah-room>{{ roomLabel(v) || '—' }}</td>
            <td class="p6-col-text">{{ [v.endedBy && endedByLabel(v.endedBy), retireReasonLabel(v.retireReason), v.stolenReportedAt && 'แจ้งขโมย'].filter(Boolean).join(' · ') || '—' }}</td>
          </tr></tbody>
        </table>
        <table v-else-if="tab === 'requests'" class="p6-table" aria-label="คำขอลงทะเบียนของผู้ยื่น">
          <thead><tr><th>ส่งเมื่อ</th><th>ทะเบียน</th><th>สถานะ</th><th v-if="withRooms">ห้องที่ขอ</th><th>ตรวจเมื่อ</th><th>ผู้ตรวจ</th><th>เหตุผล</th></tr></thead>
          <tbody><tr v-for="r in h.requests" :key="r.requestId" :class="{ 'font-semibold': requestId && r.requestId === requestId }">
            <td class="p6-col-date">{{ when(r.submittedAt) }}</td><td class="p6-col-nowrap">{{ plateOf(r.plate, r.provinceCode) }}</td>
            <td class="p6-col-status">{{ requestStatusLabel(r.status) }}{{ requestId && r.requestId === requestId ? ' (คำขอนี้)' : '' }}</td>
            <td v-if="withRooms" class="p6-col-nowrap">{{ roomLabel(r) || '—' }}</td>
            <td class="p6-col-date">{{ r.reviewedAt ? when(r.reviewedAt) : '—' }}</td><td class="p6-col-name">{{ r.reviewedBy || '—' }}</td><td class="p6-col-text">{{ reviewReasonLabel(r.reviewReason) || '—' }}</td>
          </tr></tbody>
        </table>
        <table v-else-if="tab === 'stickers'" class="p6-table" aria-label="สติกเกอร์ของรถผู้ยื่น">
          <thead><tr><th>ทะเบียน</th><th>สถานะ</th><th>ออกเมื่อ</th><th>เหตุผลที่ออก</th><th>ยกเลิกเมื่อ</th><th>เหตุผลที่ยกเลิก</th></tr></thead>
          <tbody><tr v-for="(q, i) in h.stickers" :key="i">
            <td class="p6-col-nowrap">{{ q.plate || '—' }}</td><td class="p6-col-status">{{ stickerStatusLabel(q.status) }}</td><td class="p6-col-date">{{ when(q.issuedAt) }}</td>
            <td class="p6-col-text">{{ q.reason ? qrReasonLabel(q.reason) : '—' }}</td><td class="p6-col-date">{{ q.revokedAt ? when(q.revokedAt) : '—' }}</td>
            <td class="p6-col-text">{{ q.revokeReason ? qrReasonLabel(q.revokeReason) : '—' }}{{ q.revokedByOwner ? ' (เจ้าของแจ้ง)' : '' }}</td>
          </tr></tbody>
        </table>
        <table v-else class="p6-table" aria-label="คำขอแก้ไขและคำขอสติกเกอร์ของผู้ยื่น">
          <thead><tr><th>ส่งเมื่อ</th><th>ทะเบียน</th><th>ประเภท</th><th>รายละเอียด</th><th>สถานะ</th><th>ผู้ตรวจ</th></tr></thead>
          <tbody><tr v-for="c in h.changes" :key="c.requestId">
            <td class="p6-col-date">{{ when(c.submittedAt) }}</td><td class="p6-col-nowrap">{{ c.plate || '—' }}</td><td class="p6-col-status">{{ c.type === 'STICKER' ? 'สติกเกอร์' : 'แก้ไขข้อมูล' }}</td>
            <td class="p6-col-text">{{ c.type === 'STICKER' ? stickerRequestReasonLabel(c.reason) : changeFieldsLabel(c.fields) }}</td>
            <td class="p6-col-status">{{ requestStatusLabel(c.status) }}</td><td class="p6-col-name">{{ c.reviewedBy || '—' }}</td>
          </tr></tbody>
        </table>
      </div>
      <p v-if="h.truncated" class="mt-2 text-sm">⚠ ประวัติยาวเกินที่แสดงได้ทั้งหมด แสดงเฉพาะรายการล่าสุด</p>
      <p class="mt-2 text-xs text-base-content/80">ข้อสังเกตใช้ประกอบการพิจารณาเท่านั้น ไม่ได้ปิดกั้นการอนุมัติ · การเปิดดูประวัตินี้ถูกบันทึก</p>
    </template>
  </section>
</template>
