<script setup>
// The connection was lost while sending. photos = it was lost during the photos: the request itself was not sent yet.
defineProps({ photos: Boolean, uploaded: { type: Number, default: 0 }, requestId: { type: String, default: '' } })
defineEmits(['resend'])
</script>

<template>
  <div class="alert alert-warning" role="alert" data-interrupted>
    <div v-if="photos">
      <p class="font-semibold">สัญญาณขาดระหว่างส่งรูป (ส่งแล้ว {{ uploaded }} จาก 5 รูป)</p>
      <p class="text-sm">ข้อมูลที่กรอกยังอยู่ครบ ไม่ต้องกรอกใหม่ ตรวจสัญญาณแล้วกด “ส่งต่อ” ระบบจะส่งเฉพาะรูปที่ยังไม่ได้ส่ง</p>
    </div>
    <div v-else>
      <p class="font-semibold">ไม่ทราบผลแน่ชัด (การเชื่อมต่อขาดระหว่างส่ง)</p>
      <p class="text-sm">ข้อมูลถูกล็อกไว้ กด “ส่งซ้ำด้วยข้อมูลเดิม” ได้อย่างปลอดภัย ถ้าคำขอแรกบันทึกแล้ว ระบบจะคืนรหัสคำขอเดิมและไม่สร้างซ้ำ</p>
      <p v-if="requestId" class="font-mono text-sm">{{ requestId }}</p>
    </div>
    <button class="btn min-h-11" type="button" @click="$emit('resend')">{{ photos ? 'ส่งต่อ' : 'ส่งซ้ำด้วยข้อมูลเดิม' }}</button>
  </div>
</template>
