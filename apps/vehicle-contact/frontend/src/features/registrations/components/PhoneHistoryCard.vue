<script setup>
// VC-ADR-094 (owner 2026-12-08 "ให้ systemadmin มีสิทธิ์นี้เท่านั้น"): the system admin types a mobile number and sees its
// vehicles, requests, stickers and change / sticker requests — the same panel as at approval. The core checks the number and
// the permission (audit.read) and records every lookup in the audit (PHONE_HISTORY_VIEWED).
import { ref } from 'vue'
import ApplicantHistoryPanel from './ApplicantHistoryPanel.vue'

defineProps({ permissions: { type: Array, default: () => [] } })
const typed = ref('')
const phone = ref('')
function search() { phone.value = typed.value.trim() }
</script>

<template>
  <section class="card card-border bg-base-100" aria-labelledby="phone-history-title" data-phone-history>
    <div class="card-body gap-3">
      <div>
        <h2 id="phone-history-title" class="card-title">ค้นประวัติด้วยเบอร์มือถือ</h2>
        <p class="text-sm text-base-content/80">ดูรถ คำขอลงทะเบียน สติกเกอร์ และคำขอแก้ไข / ขอสติกเกอร์ของเบอร์นี้ ทุกครั้งที่ค้นถูกบันทึกใน audit</p>
      </div>
      <form class="grid gap-3 sm:grid-cols-[1fr_auto]" @submit.prevent="search">
        <label class="field-stack"><span class="label-text font-semibold">เบอร์มือถือ</span>
          <input v-model="typed" class="input input-bordered w-full" type="tel" inputmode="tel" maxlength="20" placeholder="08x-xxx-xxxx" autocomplete="off" data-phone-history-input /></label>
        <button class="btn btn-primary self-end" type="submit" :disabled="!typed.trim()" data-phone-history-search>ค้นด้วยเบอร์</button>
      </form>
      <ApplicantHistoryPanel v-if="phone" :key="phone" :phone="phone" :permissions="permissions" />
    </div>
  </section>
</template>
