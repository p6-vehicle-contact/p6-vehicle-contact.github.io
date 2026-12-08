<script setup>
import { computed, ref, watch } from 'vue'

// VC-ADR-093: a system admin turns the CAPTCHA (Cloudflare Turnstile) of the 3 public pages on or off. The server checks
// again and audits (CAPTCHA_UPDATED). Switch it on only after the secret key is stored (ops/turnstile-secret-setup.sh) and
// the backend redeployed — otherwise every public request is refused; switching it off again fixes that at once.
const props = defineProps({
  value: { type: Object, required: true },
  canManage: Boolean,
  phase: { type: String, default: 'idle' },
  failureCode: { type: String, default: '' },
})
const emit = defineEmits(['save'])
const enabled = ref(props.value.enabled)
watch(() => props.value, (v) => { enabled.value = v.enabled })
const dirty = computed(() => enabled.value !== props.value.enabled)
const busy = computed(() => props.phase === 'submitting')
function save() { if (dirty.value && !busy.value) emit('save', { enabled: enabled.value }) }
</script>

<template>
  <section class="card card-border bg-base-100 shadow-none" aria-labelledby="captcha-title" data-captcha-settings>
    <div class="card-body gap-4">
      <div>
        <h2 id="captcha-title" class="card-title">แคปชาหน้าสาธารณะ</h2>
        <p class="text-sm text-base-content/80">กันโปรแกรมอัตโนมัติอีกชั้นในหน้ายื่นคำขอ ตรวจสถานะ และเปิดใช้บัญชีเจ้าของรถ เจ้าหน้าที่ที่เข้าสู่ระบบไม่ต้องผ่านแคปชา การเปลี่ยนค่าถูกบันทึกใน audit</p>
      </div>
      <div v-if="phase === 'error' || phase === 'uncertain' || phase === 'forbidden'" class="alert alert-error" role="alert"><span>{{ phase === 'uncertain' ? 'ไม่สามารถยืนยันผลการบันทึกได้ กรุณาโหลดหน้าใหม่' : `บันทึกไม่สำเร็จ${failureCode ? ` (${failureCode})` : ''}` }}</span></div>
      <div v-else-if="phase === 'success' && !dirty" class="alert alert-success" role="status" data-captcha-saved><span>บันทึกการตั้งค่าแคปชาแล้ว</span></div>
      <label class="flex min-h-11 cursor-pointer items-center gap-3"><input v-model="enabled" type="checkbox" class="toggle toggle-primary" :disabled="!canManage || busy" data-captcha-enabled /><span class="font-semibold">{{ enabled ? 'เปิดใช้แคปชา' : 'ปิดอยู่ (ใช้เฉพาะการตรวจบอทของระบบ)' }}</span></label>
      <p class="text-xs text-base-content/70">เปิดได้หลังเก็บ secret key ของ Turnstile และ deploy backend แล้วเท่านั้น ถ้าเปิดก่อน ประชาชนจะส่งคำขอไม่ได้ ให้ปิดกลับเพื่อแก้ทันที</p>
      <div v-if="canManage" class="flex justify-end gap-2">
        <button class="btn" type="button" :disabled="!dirty || busy" @click="enabled = value.enabled">ยกเลิกการแก้ไข</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || busy" data-captcha-save @click="save"><span v-if="busy" class="loading loading-spinner loading-sm"></span>บันทึก</button>
      </div>
    </div>
  </section>
</template>
