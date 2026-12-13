<script setup>
import SignInForm from '../components/auth/SignInForm.vue'
import MaintenanceBanner from '../components/layout/MaintenanceBanner.vue'
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { modeLabels } from '../domain/settings/system-mode.js'
import { useSessionStore } from '../stores/session.js'
const logo = `${import.meta.env.BASE_URL}police6-logo-sm.png` // the Police Region 6 badge (owner 2026-12-03)
// Owner 2026-12-01 ("หน้าจอล็อกอินดูกระจอก" → design A "ทางการ"; then "คง DaisyUI theme ไว้"): the layout is fixed, the colours come
// from the theme (the p6 theme by default). No theme picker here (it stays in the app header). Sign-in behaviour unchanged.
const auth = useSessionStore()
const { systemMode } = storeToRefs(auth)
// F12: sent here because the session ended (idle / expired) — say so plainly instead of a red error code
const route = useRoute()
const expired = computed(() => route.query.reason === 'session-expired')
const passwordChanged = computed(() => route.query.reason === 'password-changed')
if (expired.value && ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_IDLE_EXPIRED'].includes(auth.error?.code)) auth.error = null
onMounted(() => auth.loadSystemMode())
</script>
<template>
  <!-- owner 2026-12-13: compact — the name, the password and the button are on the first screen; text and targets stay as big -->
  <main class="signin-official flex min-h-dvh flex-col bg-base-200 p-0 sm:justify-center sm:p-4">
    <div class="mx-auto grid w-full max-w-4xl content-start overflow-hidden bg-base-100 sm:rounded-2xl sm:border sm:border-base-300 sm:shadow-xl lg:grid-cols-[1fr_1fr]">
      <section class="signin-brand relative flex flex-col justify-between gap-3 overflow-hidden px-5 py-3 lg:gap-6 lg:p-8" aria-label="ศูนย์ประสานข้อมูลยานพาหนะ">
        <div class="relative z-10 flex items-center gap-3">
          <img class="signin-logo" :src="logo" alt="ตราตำรวจภูธรภาค 6" width="64" height="65" data-brand-logo />
          <span><strong class="block text-base tracking-wide signin-strong">ตำรวจภูธรภาค 6</strong><small class="signin-muted">P6 Vehicle Contact</small></span>
        </div>
        <div class="relative z-10 max-w-lg">
          <h1 class="text-xl font-bold leading-snug signin-strong lg:text-4xl lg:leading-tight">ศูนย์ประสาน<br class="hidden lg:block" />ข้อมูลยานพาหนะ</h1>
          <span class="signin-rule hidden lg:block" aria-hidden="true"></span>
          <ul class="signin-points hidden space-y-3 text-base leading-7 lg:block">
            <li>ค้นหาทะเบียนหรือสแกน QR เพื่อติดต่อผู้ประสานงาน</li>
            <li>ตรวจสอบคำขอลงทะเบียนพร้อมภาพหลักฐาน</li>
            <li>ทุกการเข้าถึงข้อมูลถูกบันทึกเพื่อการตรวจสอบ</li>
          </ul>
        </div>
        <p class="signin-muted relative z-10 hidden text-sm lg:block">ใช้งานเฉพาะเจ้าหน้าที่และผู้ที่ได้รับอนุญาตเท่านั้น</p>
      </section>
      <section class="flex flex-col px-5 py-4 sm:p-6">
        <div class="mx-auto my-auto w-full max-w-sm">
          <span class="badge badge-sm mb-2" :class="modeLabels(systemMode).badgeClass" data-signin-mode>{{ systemMode ? modeLabels(systemMode).footer : 'ระบบทดสอบ · ข้อมูลสมมติเท่านั้น' }}</span>
          <h2 class="signin-title text-2xl font-bold">เข้าสู่ระบบ</h2>
          <p class="mt-1 mb-3 text-sm leading-6 text-base-content/80">ใช้ชื่อผู้ใช้และรหัสผ่านที่ได้รับจากผู้ดูแลระบบ<br /><strong>เจ้าของรถ:</strong> ชื่อผู้ใช้คือเบอร์มือถือที่ลงทะเบียนไว้</p>
          <div v-if="expired" class="alert alert-info mb-5 text-sm" role="status" data-session-expired><span>เซสชันหมดอายุ (ไม่ได้ใช้งานนานเกินกำหนด) กรุณาเข้าสู่ระบบใหม่</span></div>
          <div v-if="passwordChanged" class="alert alert-success mb-5 text-base" role="status" data-password-changed><span>เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบอีกครั้งด้วยรหัสผ่านใหม่</span></div>
          <MaintenanceBanner place="signin" class="mb-5 rounded-box" />
          <SignInForm />
          <p class="mt-3 text-sm"><RouterLink class="link link-primary" :to="{ name: 'owner-activate' }" data-owner-activate-link>เจ้าของรถ: เปิดใช้บัญชี / ลืมรหัสผ่าน</RouterLink></p>
          <p class="mt-2 text-sm"><RouterLink class="link link-primary" :to="{ name: 'registration-status' }" data-signin-status-link>ตรวจสถานะคำขอลงทะเบียน</RouterLink></p>
          <p class="mt-3 border-t border-base-300 pt-2 text-sm text-base-content/80">เพื่อความปลอดภัย การเข้าสู่ระบบแยกตามแท็บ เปิดแท็บใหม่ต้องเข้าสู่ระบบอีกครั้ง</p>
        </div>
      </section>
    </div>
  </main>
</template>
<style scoped>
/* colours come from the theme (p6 by default: primary = navy, accent = gold), so the page follows the user's theme */
.signin-brand { background: var(--color-neutral); color: color-mix(in oklab, var(--color-neutral-content) 82%, var(--color-neutral)); }
.signin-brand::after { position: absolute; right: -6rem; bottom: -6rem; width: 22rem; height: 22rem; border: 1px solid color-mix(in oklab, var(--color-accent) 30%, transparent); border-radius: 999px; content: ""; }
.signin-logo { width: 3rem; height: auto; flex-shrink: 0; filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.35)); }
.signin-strong { color: var(--color-neutral-content); }
.signin-muted { color: color-mix(in oklab, var(--color-neutral-content) 72%, var(--color-neutral)); }
.signin-rule { width: 3rem; height: 3px; margin: 1.25rem 0; background: var(--color-accent); }
.signin-points li { position: relative; padding-left: 1.25rem; color: color-mix(in oklab, var(--color-neutral-content) 90%, var(--color-neutral)); }
.signin-points li::before { position: absolute; top: 0.7rem; left: 0; width: 0.45rem; height: 0.45rem; background: var(--color-accent); content: ""; transform: rotate(45deg); }
.signin-official :deep(.input) { width: 100%; }
</style>
