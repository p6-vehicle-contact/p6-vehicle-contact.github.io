<script setup>
// รายงานรถ (owner 2026-12-13): vehicles by room and by person. The server groups and filters; this page shows, pages and
// downloads (PDF from the core, Excel built here from the same rows).
import { computed, inject, onMounted, reactive, ref } from 'vue'
import PageTemplateComponent from '../components/page/PageTemplateComponent.vue'
import PaginationControl from '../components/common/PaginationControl.vue'
import ExpiryTable from '../features/vehicle-reports/ExpiryTable.vue'
import { vehicleReportRepositoryKey } from '../application/vehicles/vehicle-report-port.js'
import { carText, phoneText, plateText, reportSheet } from '../features/vehicle-reports/report-sheet.js'
import { xlsx } from '../domain/export/xlsx.js'
import { formatBangkokDateTime } from '../domain/time/bangkok-date-time.js'

const source = inject(vehicleReportRepositoryKey)
const kind = ref('ROOM')
const filters = reactive({ q: '', buildingCode: '', organizationId: '', overOnly: false, minCount: 0 })
const report = ref(null)
const phase = ref('idle') // idle | loading | ready | error
const failure = ref('')
const busyFile = ref('')
const page = ref(1)
const pageSize = ref(10)
const TABS = [['ROOM', 'ตามห้องพัก'], ['PERSON', 'ตามคน'], ['EXPIRY', 'สติกเกอร์หมดอายุ']]

const ask = (format) => ({ kind: kind.value, format, q: filters.q.trim(), organizationId: filters.organizationId,
  ...(kind.value === 'ROOM' ? { buildingCode: filters.buildingCode, overOnly: filters.overOnly } : {}), minCount: Number(filters.minCount) || 0 })

let latest = 0 // only the newest question may answer: a slow earlier tab never lands under the next one
let shownQuery = null // the files are built from the filters the screen shows, not from ones typed and not yet applied
async function load() {
  const turn = ++latest, query = ask('VIEW')
  phase.value = 'loading'; failure.value = ''; page.value = 1
  try {
    const data = await source.fetch(query)
    if (turn !== latest) return
    report.value = data; shownQuery = query; phase.value = 'ready'
  } catch (error) { if (turn === latest) { failure.value = error?.code || 'UNEXPECTED_ERROR'; phase.value = 'error' } }
}
function show(next) { kind.value = next; report.value = null; filters.minCount = 0; load() }
async function download(format) {
  busyFile.value = format; failure.value = ''
  try {
    const data = await source.fetch({ ...shownQuery, format })
    if (format === 'PDF') source.savePdf(data.pdfBase64, data.fileName)
    else source.saveExcel(xlsx(reportSheet(data, formatBangkokDateTime(data.generatedAt, '-'))), `${data.reportId}.xlsx`)
  } catch (error) { failure.value = error?.code || 'UNEXPECTED_ERROR' }
  busyFile.value = ''
}
const shown = computed(() => (report.value?.rows || []).slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
onMounted(load)
</script>

<template>
  <PageTemplateComponent eyebrow="รายงาน" title="รายงานรถ" description="นับเฉพาะรถที่ใช้งานอยู่ ทุกครั้งที่เปิดหรือดาวน์โหลดรายงานจะถูกบันทึกในประวัติการใช้งาน">
    <template #breadcrumbs><RouterLink class="link" :to="{ name: 'dashboard' }">ภาพรวม</RouterLink><span> / รายงานรถ</span></template>

    <div role="tablist" aria-label="ชนิดรายงาน" class="tabs tabs-box mb-4 w-fit">
      <button v-for="[id, label] in TABS" :key="id" type="button" role="tab" class="tab min-h-11" :class="{ 'tab-active': kind === id }" :aria-selected="kind === id" @click="show(id)">{{ label }}</button>
    </div>

    <form class="mb-4 flex flex-wrap items-end gap-3" role="search" @submit.prevent="load">
      <label v-if="kind === 'ROOM'" class="field-stack"><span class="label-text font-semibold">อาคาร</span>
        <select v-model="filters.buildingCode" class="select select-bordered"><option value="">ทุกอาคาร</option><option v-for="b in report?.buildings || []" :key="b.code" :value="b.code">{{ b.label }}</option></select></label>
      <label class="field-stack"><span class="label-text font-semibold">หน่วยงาน</span>
        <select v-model="filters.organizationId" class="select select-bordered"><option value="">ทุกหน่วยงาน</option><option v-for="o in report?.organizations || []" :key="o.organizationId" :value="o.organizationId">{{ o.name }}</option></select></label>
      <label class="field-stack"><span class="label-text font-semibold">{{ kind === 'ROOM' ? 'ค้นเลขห้อง ทะเบียน หรือชื่อ' : 'ค้นชื่อ เบอร์ หรือทะเบียน' }}</span>
        <input v-model="filters.q" class="input input-bordered" type="search" maxlength="80" /></label>
      <label v-if="kind === 'PERSON'" class="field-stack"><span class="label-text font-semibold">มีรถตั้งแต่</span>
        <select v-model.number="filters.minCount" class="select select-bordered"><option :value="0">ทั้งหมด</option><option :value="2">2 คันขึ้นไป</option><option :value="3">3 คันขึ้นไป</option></select></label>
      <label v-else-if="kind === 'ROOM'" class="flex min-h-11 cursor-pointer items-center gap-2"><input v-model="filters.overOnly" type="checkbox" class="checkbox" />เฉพาะห้องที่เกินโควตา</label>
      <button class="btn btn-primary" type="submit" :disabled="phase === 'loading'">ดูรายงาน</button>
    </form>

    <div v-if="failure" class="alert alert-error mb-4" role="alert">ทำรายงานไม่สำเร็จ ({{ failure }})</div>
    <div v-if="phase === 'loading'" class="space-y-3" role="status"><span class="sr-only">กำลังทำรายงาน</span><div class="skeleton h-12 w-full"></div><div class="skeleton h-12 w-full"></div></div>

    <template v-else-if="phase === 'ready' && report">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p class="font-semibold" data-report-summary>{{ kind === 'EXPIRY' ? `หมดอายุหรือใกล้หมดใน 30 วัน ${report.rowCount} คัน` : `${report.rowCount} ${kind === 'ROOM' ? 'ห้อง' : 'คน'} · รถ ${report.vehicleCount} คัน` }}<template v-if="kind === 'ROOM'"> · โควตาห้องละ {{ report.perRoom }} คัน</template></p>
        <div class="flex flex-wrap gap-2">
          <button class="btn min-h-11" type="button" :disabled="Boolean(busyFile) || !report.rowCount" data-report-excel @click="download('EXCEL')"><span v-if="busyFile === 'EXCEL'" class="loading loading-spinner loading-sm"></span>ดาวน์โหลด Excel</button>
          <button class="btn min-h-11" type="button" :disabled="Boolean(busyFile) || !report.rowCount" data-report-pdf @click="download('PDF')"><span v-if="busyFile === 'PDF'" class="loading loading-spinner loading-sm"></span>ดาวน์โหลด PDF</button>
        </div>
      </div>
      <p v-if="report.dataAt" class="mb-3 text-sm text-base-content/80" data-report-data-at>ข้อมูล ณ {{ formatBangkokDateTime(report.dataAt, '-') }} (อาจช้ากว่าจริงไม่เกิน 2 นาที)</p>
      <div v-if="report.truncated" class="alert alert-warning mb-3" role="alert">ข้อมูลมีมากเกินกว่าที่รายงานอ่านได้ในครั้งเดียว ตัวเลขอาจไม่ครบ</div>
      <div v-if="!report.rowCount" class="alert alert-info">ไม่มีข้อมูลตรงกับที่เลือก</div>
      <template v-else-if="kind === 'EXPIRY'">
        <ExpiryTable :rows="shown" :title="report.title" />
        <PaginationControl class="mt-4" :page="page" :page-size="pageSize" :total-items="report.rows.length" label="แบ่งหน้ารายงาน" @update:page="page = $event" @update:page-size="pageSize = $event" />
      </template>
      <template v-else>
        <div class="p6-table-wrap" tabindex="0" role="region" :aria-label="report.title">
          <table class="p6-table">
            <thead><tr>
              <th v-if="kind === 'ROOM'">อาคาร / ห้อง</th><th v-else>ผู้ที่ให้ติดต่อ</th><th v-if="kind === 'PERSON'">เบอร์โทร</th>
              <th class="p6-col-number">จำนวน (คัน)</th><th>ทะเบียน / รถ</th><th>{{ kind === 'ROOM' ? 'ผู้ที่ให้ติดต่อ' : 'หน่วยงาน' }}</th>
            </tr></thead>
            <tbody>
              <tr v-for="(row, index) in shown" :key="index">
                <td v-if="kind === 'ROOM'" class="p6-col-name">{{ row.building }} ห้อง {{ row.room }}<span v-if="row.over" class="badge badge-warning ml-2">เกินโควตา</span><p v-if="row.reason" class="text-sm font-normal">เหตุผล: {{ row.reason }}</p></td>
                <td v-else class="p6-col-name">{{ row.name || '-' }}<span v-if="row.manyNames" class="badge badge-ghost ml-2" :title="row.otherNames.join(', ')">หลายชื่อ</span></td>
                <td v-if="kind === 'PERSON'" class="p6-col-nowrap">{{ phoneText(row.phone) || '-' }}</td>
                <td class="p6-col-number">{{ row.count }}</td>
                <td class="p6-col-text"><p v-for="v in row.vehicles" :key="v.vehicleId"><RouterLink class="link" :to="{ name: 'vehicle-detail', params: { vehicleId: v.vehicleId } }">{{ plateText(v) }}</RouterLink> {{ carText(v) }}</p></td>
                <td class="p6-col-text"><template v-if="kind === 'ROOM'"><p v-for="v in row.vehicles" :key="v.vehicleId">{{ v.contactName || '-' }} {{ phoneText(v.phone) }}</p></template><template v-else>{{ row.organization || '-' }}</template></td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationControl class="mt-4" :page="page" :page-size="pageSize" :total-items="report.rows.length" label="แบ่งหน้ารายงาน" @update:page="page = $event" @update:page-size="pageSize = $event" />
      </template>
    </template>
  </PageTemplateComponent>
</template>
