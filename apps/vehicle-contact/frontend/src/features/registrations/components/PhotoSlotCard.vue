<script setup>
// One of the five vehicle photos. Public (owner 2026-12-13): a big button in Thai opens the camera, instead of the small
// browser "Choose file" control; staff keep the file field.
defineProps({ slotInfo: { type: Object, required: true }, preview: { type: String, default: '' }, problem: { type: String, default: '' }, uploaded: Boolean, simple: Boolean })
defineEmits(['select'])
</script>

<template>
  <div class="rounded-box border border-base-300 p-3">
    <label class="field-stack">
      <span class="label-text flex items-center justify-between font-semibold">{{ slotInfo.label }}<span v-if="uploaded" class="badge badge-success badge-sm">อัปโหลดแล้ว</span><span v-else-if="preview" class="badge badge-ghost badge-sm">{{ simple ? 'ถ่ายแล้ว' : 'พร้อม' }}</span></span>
      <div class="grid aspect-video place-items-center overflow-hidden rounded-box bg-base-200">
        <img v-if="preview" :src="preview" :alt="`ภาพ${slotInfo.label}ที่เลือก`" class="h-full w-full object-cover" />
        <span v-else class="text-sm text-base-content/80">{{ simple ? 'ยังไม่ได้ถ่าย' : 'ยังไม่มีภาพ' }}</span>
      </div>
      <span v-if="simple" class="btn min-h-14 w-full text-lg focus-within:outline-2" :class="preview ? '' : 'btn-primary'">
        {{ preview ? 'ถ่ายใหม่' : `ถ่ายรูป${slotInfo.label}` }}
        <input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" :aria-label="`เลือกภาพ${slotInfo.label}`" @change="$emit('select', $event)" />
      </span>
      <input v-else class="file-input file-input-bordered w-full" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" :aria-label="`เลือกภาพ${slotInfo.label}`" @change="$emit('select', $event)" />
    </label>
    <p v-if="problem" class="mt-2 text-sm font-medium" role="alert">⚠ {{ problem }}</p>
  </div>
</template>
