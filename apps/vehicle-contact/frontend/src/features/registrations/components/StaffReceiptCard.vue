<script setup>
// The staff intake result: the request is in the review queue (moved out of RegistrationIntakePage).
import { RouterLink } from 'vue-router'
defineProps({ result: { type: Object, required: true } })
defineEmits(['next'])
</script>

<template>
  <div class="card card-border bg-base-100"><div class="card-body"><span class="badge badge-success">ส่งคำขอแล้ว</span><h2 class="card-title text-2xl">คำขอเข้าสู่คิวตรวจสอบ</h2><p>รหัสคำขอ <strong class="break-all">{{ result.requestId }}</strong></p><p class="text-sm text-base-content/80">รหัสยานพาหนะ {{ result.vehicleId }}</p><div class="card-actions mt-3"><button class="btn btn-primary" type="button" @click="$emit('next')">รับคันถัดไป (แคมเปญเดิม)</button><RouterLink class="btn" :to="{ name: 'registration-review' }">เปิดคิวตรวจสอบ</RouterLink></div></div></div>
</template>
