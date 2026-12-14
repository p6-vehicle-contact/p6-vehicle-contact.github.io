<script setup>
// สุขภาพระบบ (owner 2026-12-13): the system admin sees in green / yellow / red whether the parts are working. Checked when
// the page opens and on the button; nothing runs on a schedule.
import { computed, inject, onMounted, ref } from 'vue'
import PageTemplateComponent from '../components/page/PageTemplateComponent.vue'
import { systemHealthRepositoryKey } from '../application/settings/system-health-port.js'
import { describeCheck, levelView } from '../features/system-health/health-text.js'
import { formatBangkokDateTime } from '../domain/time/bangkok-date-time.js'

const source = inject(systemHealthRepositoryKey)
const result = ref(null)
const busy = ref(false)
const failure = ref('')
const time = (value) => formatBangkokDateTime(value, '-')
const cards = computed(() => (result.value?.checks || []).map((c) => describeCheck(c, time)))

async function check() {
  busy.value = true; failure.value = ''
  try { result.value = await source.check() }
  catch (error) { result.value = null; failure.value = error?.code || 'UNEXPECTED_ERROR' }
  busy.value = false
}
onMounted(check)
</script>

<template>
  <PageTemplateComponent eyebrow="ผู้ดูแลระบบ" title="สุขภาพระบบ" description="ตรวจส่วนสำคัญของระบบ ณ ตอนนี้ ไม่แก้ไขข้อมูลใด ๆ">
    <template #breadcrumbs><RouterLink class="link" :to="{ name: 'dashboard' }">ภาพรวม</RouterLink><span> / สุขภาพระบบ</span></template>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <button type="button" class="btn btn-primary min-h-11" :disabled="busy" data-health-check @click="check">{{ busy ? 'กำลังตรวจ…' : 'ตรวจอีกครั้ง' }}</button>
      <span v-if="result && !busy" class="text-sm text-base-content/70">ตรวจเมื่อ {{ time(result.checkedAt) }}</span>
    </div>

    <div v-if="failure" class="alert alert-error shadow-none" role="alert" data-health-failure>ตรวจระบบไม่ได้ ({{ failure }}) กดตรวจอีกครั้ง ถ้ายังไม่ได้ ให้แจ้งผู้ดูแลเทคนิค</div>
    <p v-else-if="!result" class="flex items-center gap-2" role="status"><span class="loading loading-spinner" aria-hidden="true"></span>กำลังตรวจ…</p>

    <template v-if="result">
      <div class="alert mb-4 shadow-none" :class="levelView(result.level).alert" role="status" data-health-overall>
        <span class="text-lg font-bold">{{ levelView(result.level).headline }}</span>
      </div>
      <ul class="grid gap-4 md:grid-cols-2">
        <li v-for="card in cards" :key="card.id" class="card card-border bg-base-100" :data-health="card.id">
          <div class="card-body gap-2">
            <div class="flex items-start justify-between gap-2">
              <h2 class="card-title text-base">{{ card.title }}</h2>
              <span class="badge whitespace-nowrap" :class="levelView(card.level).badge">{{ levelView(card.level).label }}</span>
            </div>
            <p v-for="line in card.lines" :key="line">{{ line }}</p>
            <p v-if="card.todo" class="font-semibold">ต้องทำ: {{ card.todo }}</p>
          </div>
        </li>
      </ul>
    </template>
  </PageTemplateComponent>
</template>
