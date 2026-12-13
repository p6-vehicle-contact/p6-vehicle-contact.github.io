<script setup>
// What is happening while a request is being sent (moved out of RegistrationIntakePage). The public reads everyday words
// (owner 2026-12-13): no "upload", no "queue".
defineProps({ phase: { type: String, required: true }, uploaded: { type: Number, default: 0 }, simple: Boolean })
</script>

<template>
  <div v-if="phase === 'uploading'" class="alert alert-info" role="status"><span class="loading loading-spinner loading-sm"></span><span>{{ simple ? 'กำลังส่งรูป' : 'กำลังอัปโหลดภาพ' }} {{ uploaded }} / 5</span><progress class="progress w-32" :value="uploaded" max="5"></progress></div>
  <div v-else-if="phase === 'submitting'" class="alert alert-info" role="status"><span class="loading loading-spinner loading-sm"></span><span>{{ simple ? 'ส่งรูปครบแล้ว กำลังส่งคำขอ' : 'อัปโหลดครบแล้ว กำลังส่งคำขอลงทะเบียน' }}</span></div>
</template>
