<script setup>
// VC-ADR-071: what a vehicle owner sees after sending a request from the public form: the receipt to keep, a link to check
// the status, and "the next vehicle". (Moved out of RegistrationIntakePage.vue to keep that page under the size limit.)
defineProps({ receiptCode: { type: String, default: '' } })
defineEmits(['next'])
</script>

<template>
  <div class="card card-border bg-base-100" data-public-receipt><div class="card-body gap-3"><span class="badge badge-success">ส่งคำขอแล้ว</span><h2 class="card-title text-2xl">ได้รับคำขอของท่านแล้ว</h2><p>เลขรับคำขอ</p><p class="font-mono text-3xl font-bold tracking-wider" data-receipt-code>{{ receiptCode || '—' }}</p><p class="text-sm leading-6 text-base-content/80">โปรดเก็บเลขนี้ไว้ (ถ่ายภาพหน้าจอได้) เจ้าหน้าที่จะตรวจสอบคำขอ และอาจโทรติดต่อตามเบอร์ที่ให้ไว้ ระหว่างนี้ยังไม่ใช่การอนุมัติ</p><div class="alert alert-warning items-start text-base" data-receipt-no-notice><span><strong>ระบบไม่ส่งข้อความแจ้งผล</strong> กรุณากลับมาตรวจสถานะเอง กดปุ่ม “ตรวจสถานะคำขอ” ด้านล่าง หรือเข้าเว็บแล้วกด “ตรวจสถานะคำขอลงทะเบียน” ที่หน้าเข้าสู่ระบบ</span></div><p class="text-sm" data-receipt-activate-hint>หลังอนุมัติ ใช้เลขนี้กับเบอร์มือถือที่กรอกไว้เปิดใช้บัญชีเจ้าของรถ</p><div class="card-actions mt-2"><RouterLink class="btn btn-primary" :to="{ name: 'registration-status', query: { r: receiptCode } }" data-status-link>ตรวจสถานะคำขอ</RouterLink><button class="btn" type="button" @click="$emit('next')">ยื่นคำขอคันถัดไป</button></div></div></div>
</template>
