<script setup>
import { computed, onMounted, onUpdated, ref } from 'vue'
import { pageWindow } from './page-window.js'
import { holdPosition, restorePosition } from './keep-position.js'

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
const pageOptions = computed(() => Array.from({ length: totalPages.value }, (_, index) => index + 1))
const safePage = computed(() => Math.min(Math.max(1, props.page), totalPages.value))
// many pages: the numbers are 1 … 4 5 6 … 13 (sm and up) and the drop-down on a phone; up to 7: every number, everywhere
const many = computed(() => totalPages.value > PAGE_BUTTONS_MAX)
const windowPages = computed(() => pageWindow(safePage.value, totalPages.value))
const shownPages = computed(() => (many.value ? windowPages.value : pageOptions.value))
const firstItem = computed(() => props.totalItems ? (safePage.value - 1) * props.pageSize + 1 : 0)
const lastItem = computed(() => Math.min(safePage.value * props.pageSize, Math.max(0, props.totalItems)))

const bar = ref(null)
const settle = () => { if (!props.disabled) restorePosition(bar.value, props.label) }
onMounted(settle)
onUpdated(settle)
function goTo(page) {
  holdPosition(bar.value, props.label)
  emit('update:page', page)
}

function changePageSize(event) {
  holdPosition(bar.value, props.label)
  emit('update:pageSize', Number(event.target.value))
  emit('update:page', 1)
}
</script>

<template>
  <!-- owner 2026-12-03 "ทำเป็น 2 บรรทัด จะได้ไม่บู้บี้": always two lines, whatever the width of the box it sits in
       (a viewport breakpoint put all of it on one row inside narrow panels) — line 1 = count + page size, line 2 = pages -->
  <nav ref="bar" class="flex min-w-0 flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-3" :aria-label="label">
    <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p class="text-sm text-base-content/70" aria-live="polite">แสดง {{ firstItem }}–{{ lastItem }} จาก {{ totalItems }} รายการ</p>
      <label v-if="totalItems > 5" class="flex min-h-11 items-center gap-2 text-sm"><span class="whitespace-nowrap">รายการต่อหน้า</span><select class="select select-bordered select-sm min-h-11 min-w-20" :value="pageSize" :disabled="disabled" aria-label="จำนวนรายการต่อหน้า" @change="changePageSize"><option v-for="option in sizeChoices" :key="option" :value="option">{{ option }}</option></select></label>
    </div>
    <!-- owner 2026-12-13: the daisyUI pagination look (join + btn, « » arrows) -->
    <div v-if="totalPages > 1" class="flex justify-center">
      <div class="join w-full sm:w-auto" role="group" aria-label="เลือกหน้า">
        <button class="btn join-item min-h-11 min-w-11 px-3 text-lg" type="button" :disabled="disabled || safePage <= 1" aria-label="ก่อนหน้า" @click="goTo(safePage - 1)">«</button>
        <template v-for="(option, index) in shownPages" :key="index">
          <span v-if="option === '…'" class="btn join-item btn-disabled min-h-11 px-3" :class="{ 'hidden sm:inline-flex': many }" aria-hidden="true">…</span>
          <button v-else class="btn join-item min-h-11 min-w-0 flex-1 px-1 sm:min-w-11 sm:flex-none sm:px-3" :class="{ 'btn-active': option === safePage, 'hidden sm:inline-flex': many }" type="button" :disabled="disabled" :aria-current="option === safePage ? 'page' : undefined" :aria-label="`หน้า ${option}`" @click="goTo(option)">{{ option }}</button>
        </template>
        <select v-if="many" class="select join-item min-h-11 w-full min-w-0 flex-1 text-center sm:hidden" :value="safePage" :disabled="disabled" aria-label="เลือกหน้าปัจจุบัน" @change="goTo(Number($event.target.value))"><option v-for="option in pageOptions" :key="option" :value="option">หน้า {{ option }} / {{ totalPages }}</option></select>
        <button class="btn join-item min-h-11 min-w-11 px-3 text-lg" type="button" :disabled="disabled || safePage >= totalPages" aria-label="ถัดไป" @click="goTo(safePage + 1)">»</button>
      </div>
    </div>
  </nav>
</template>
