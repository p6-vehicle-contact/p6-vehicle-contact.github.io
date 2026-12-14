<script setup>
// รายงานรถ → สติกเกอร์หมดอายุ: who to phone, the soonest first.
import { thaiDay } from '../../domain/vehicles/sticker-expiry.js'
import { carText, phoneText, plateText } from './report-sheet.js'

defineProps({ rows: { type: Array, required: true }, title: { type: String, required: true } })
</script>

<template>
  <div class="p6-table-wrap" tabindex="0" role="region" :aria-label="title">
    <table class="p6-table">
      <thead><tr><th>ใช้ได้ถึง</th><th>ทะเบียน / รถ</th><th>ผู้ที่ให้ติดต่อ</th><th>เบอร์โทร</th><th>หน่วยงาน</th></tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.vehicles[0].vehicleId">
          <td class="p6-col-name">{{ thaiDay(row.validUntil) }}<span v-if="row.expired" class="badge badge-warning ml-2">หมดอายุแล้ว</span></td>
          <td class="p6-col-text"><RouterLink class="link" :to="{ name: 'vehicle-detail', params: { vehicleId: row.vehicles[0].vehicleId } }">{{ plateText(row.vehicles[0]) }}</RouterLink> {{ carText(row.vehicles[0]) }}</td>
          <td class="p6-col-text">{{ row.name || '-' }}</td>
          <td class="p6-col-nowrap">{{ phoneText(row.phone) || '-' }}</td>
          <td class="p6-col-text">{{ row.organization || '-' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
