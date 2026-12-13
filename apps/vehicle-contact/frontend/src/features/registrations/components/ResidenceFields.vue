<script setup>
import { computed } from 'vue'
import { RESIDENCE_LIMITS } from '../../../domain/settings/residence.js'

// VC-ADR-095: "do you live in the housing?" then building + room. One component for the request form, the approval and the
// vehicle edit page. v-model = { resident: '' | 'yes' | 'no', building: code, room: text }; the server stores the room in
// one form (Thai digits, spaces and "ห้อง" are fine). Plain words: many owners are elderly.
const props = defineProps({
  modelValue: { type: Object, required: true },
  buildings: { type: Array, default: () => [] },
  disabled: Boolean,
  required: Boolean, // the request form asks the question; the reviewer / editor may leave it as it was
  idPrefix: { type: String, default: 'residence' },
  quota: { type: Number, default: 0 }, // the request form of the public: cars one room may register (owner 2026-12-13); 0 = no note
})
const emit = defineEmits(['update:modelValue'])
const set = (patch) => emit('update:modelValue', { ...props.modelValue, ...patch })
const resident = computed({ get: () => props.modelValue.resident, set: (v) => set(v === 'yes' ? { resident: v } : { resident: v, building: '', room: '' }) })
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-3" data-residence-fields>
    <fieldset class="field-stack sm:col-span-3">
      <legend class="label-text mb-1 font-semibold">พักอยู่ในอาคารบ้านพักหรือไม่</legend>
      <div class="flex flex-wrap gap-4">
        <label class="flex min-h-11 cursor-pointer items-center gap-2"><input v-model="resident" type="radio" class="radio" value="yes" :name="`${idPrefix}-resident`" :required="required" :disabled="disabled" data-residence-yes />พักในอาคารบ้านพัก</label>
        <label class="flex min-h-11 cursor-pointer items-center gap-2"><input v-model="resident" type="radio" class="radio" value="no" :name="`${idPrefix}-resident`" :required="required" :disabled="disabled" data-residence-no />ไม่ได้พัก</label>
      </div>
    </fieldset>
    <template v-if="modelValue.resident === 'yes'">
      <label class="field-stack"><span class="label-text font-semibold">อาคาร</span>
        <select class="select select-bordered w-full" :value="modelValue.building" required :disabled="disabled" data-residence-building-select @change="set({ building: $event.target.value })">
          <option disabled value="">เลือกอาคาร</option>
          <option v-for="b in buildings" :key="b.code" :value="b.code">{{ b.label }}</option>
        </select></label>
      <label class="field-stack"><span class="label-text font-semibold">เลขห้อง</span>
        <input class="input input-bordered w-full" :value="modelValue.room" required :maxlength="RESIDENCE_LIMITS.roomMax" inputmode="text" placeholder="เช่น 1101" :disabled="disabled" data-residence-room @input="set({ room: $event.target.value })" /></label>
      <p v-if="quota > 0" class="text-base sm:col-span-3" data-residence-quota>ห้องหนึ่งลงได้ {{ quota }} คัน หากเกิน เจ้าหน้าที่จะพิจารณาเป็นกรณี</p>
    </template>
  </div>
</template>
