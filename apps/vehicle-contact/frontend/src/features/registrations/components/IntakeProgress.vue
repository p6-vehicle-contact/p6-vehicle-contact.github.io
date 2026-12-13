<script setup>
// Owner 2026-12-13 (older owners): the public form says in big words which step this is, with a plain bar. The campaign
// check is not a step the person does, so it is not counted.
defineProps({ current: { type: Number, required: true }, total: { type: Number, required: true }, label: { type: String, required: true } })
</script>

<template>
  <div data-intake-progress>
    <p class="text-lg font-semibold" aria-live="polite">ขั้นที่ {{ current }} จาก {{ total }}: {{ label }}</p>
    <progress class="progress progress-primary h-3 w-full" :value="current" :max="total" aria-hidden="true"></progress>
  </div>
</template>
