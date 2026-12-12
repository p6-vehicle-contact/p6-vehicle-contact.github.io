<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { pageWindow } from './page-window.js'

const PAGE_SIZE_OPTIONS = Object.freeze([1, 5, 10, 15, 25, 50, 100])
// owner 2026-12-12: a list with one page needs no page control; up to 7 pages show the page numbers (every page one tap away);
// more than that: a phone keeps the drop-down, a wider screen (sm and up) shows 1 … 9 10 11 … 20 (owner 2026-12-12: no drop-down above a smartphone). A page size of 1 is a valid value but is not offered to people (only shown when it is the current one).
const PAGE_BUTTONS_MAX = 7

const props = defineProps({
  page: { type: Number, required: true },
  pageSize: { type: Number, required: true, validator: (value) => [1, 5, 10, 15, 25, 50, 100].includes(value) },
  totalItems: { type: Number, required: true },
  label: { type: String, default: 'การแบ่งหน้า' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:page', 'update:pageSize'])
const totalPages = computed(() => Math.max(1, Math.ceil(Math.max(0, props.totalItems) / props.pageSize)))
const sizeChoices = computed(() => PAGE_SIZE_OPTIONS.filter((value) => value !== 1 || props.pageSize === 1))
const windowPages = computed(() => pageWindow(safePage.value, totalPages.value))
const pageOptions = computed(() => Array.from({ length: totalPages.value }, (_, index) => index + 1))
const safePage = computed(() => Math.min(Math.max(1, props.page), totalPages.value))
const firstItem = computed(() => props.totalItems ? (safePage.value - 1) * props.pageSize + 1 : 0)
const lastItem = computed(() => Math.min(safePage.value * props.pageSize, Math.max(0, props.totalItems)))

function changePageSize(event) {
  emit('update:pageSize', Number(event.target.value))
  emit('update:page', 1)
}
</script>

<template>
  <!-- owner 2026-12-03 "ทำเป็น 2 บรรทัด จะได้ไม่บู้บี้": always two lines, whatever the width of the box it sits in
       (a viewport breakpoint put all of it on one row inside narrow panels) — line 1 = count + page size, line 2 = pages -->
  <nav class="flex min-w-0 flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-3" :aria-label="label">
    <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p class="text-sm text-base-content/70" aria-live="polite">แสดง {{ firstItem }}–{{ lastItem }} จาก {{ totalItems }} รายการ</p>
      <label class="flex min-h-11 items-center gap-2 text-sm"><span class="whitespace-nowrap">รายการต่อหน้า</span><select class="select select-bordered select-sm min-h-11 min-w-20" :value="pageSize" :disabled="disabled" aria-label="จำนวนรายการต่อหน้า" @change="changePageSize"><option v-for="option in sizeChoices" :key="option" :value="option">{{ option }}</option></select></label>
    </div>
    <div v-if="totalPages > 1" class="join grid w-full grid-cols-[auto_minmax(7rem,1fr)_auto]" role="group" aria-label="เลือกหน้า">
      <button class="btn join-item min-h-11 gap-1 whitespace-nowrap" type="button" :disabled="disabled || safePage <= 1" aria-label="ก่อนหน้า" @click="emit('update:page', safePage - 1)"><AppIcon name="previous" size-class="size-4" /><span>ก่อนหน้า</span></button>
      <div v-if="totalPages <= PAGE_BUTTONS_MAX" class="join join-item flex w-full min-w-0" data-page-buttons><button v-for="option in pageOptions" :key="option" class="btn join-item min-h-11 min-w-0 flex-1 px-1" :class="{ 'btn-primary': option === safePage }" type="button" :disabled="disabled" :aria-current="option === safePage ? 'page' : undefined" :aria-label="`หน้า ${option}`" @click="emit('update:page', option)">{{ option }}</button></div>
      <div v-else class="join join-item hidden w-full min-w-0 justify-center sm:flex" data-page-window><template v-for="(option, index) in windowPages" :key="index"><span v-if="option === '…'" class="btn join-item pointer-events-none min-h-11 px-2" aria-hidden="true">…</span><button v-else class="btn join-item min-h-11 min-w-11 px-2" :class="{ 'btn-primary': option === safePage }" type="button" :disabled="disabled" :aria-current="option === safePage ? 'page' : undefined" :aria-label="`หน้า ${option}`" @click="emit('update:page', option)">{{ option }}</button></template></div>
      <select v-if="totalPages > PAGE_BUTTONS_MAX" class="select join-item min-h-11 w-full min-w-0 text-center sm:hidden" :value="safePage" :disabled="disabled" aria-label="เลือกหน้าปัจจุบัน" @change="emit('update:page', Number($event.target.value))"><option v-for="option in pageOptions" :key="option" :value="option">หน้า {{ option }} / {{ totalPages }}</option></select>
      <button class="btn join-item min-h-11 gap-1 whitespace-nowrap" type="button" :disabled="disabled || safePage >= totalPages" aria-label="ถัดไป" @click="emit('update:page', safePage + 1)"><span>ถัดไป</span><AppIcon name="next" size-class="size-4" /></button>
    </div>
  </nav>
</template>
