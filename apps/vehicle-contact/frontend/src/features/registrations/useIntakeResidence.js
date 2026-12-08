// VC-ADR-095: building + room on the intake form. Asked only while the system admin has the switch ON (the campaign check
// returns the choices). Sent only when the person answers "พักในอาคารบ้านพัก"; a non-resident sends nothing.
import { computed, ref } from 'vue'
import { normalizeRoom, residenceLine } from '../../domain/settings/residence.js'

const EMPTY = Object.freeze({ resident: '', building: '', room: '' })
// the review step shows the room the way the core will store it ("ห้อง ๑๑๐๑" → "1101"); a room it will refuse shows as typed
const shownRoom = (room) => { try { return normalizeRoom(room) } catch { return room.trim() } }

export function useIntakeResidence(campaign) {
  const setting = computed(() => campaign.value?.residence || null)
  const value = ref({ ...EMPTY })
  const asked = computed(() => setting.value?.enabled === true)
  const isResident = () => asked.value && value.value.resident === 'yes'
  const payload = () => (isResident() ? { residenceBuilding: value.value.building, residenceRoom: value.value.room.trim() } : {})
  const reviewRows = () => (asked.value
    ? [['ที่พัก', isResident() ? residenceLine(setting.value.buildings, value.value.building, shownRoom(value.value.room)) : residenceLine()]]
    : [])
  const reset = () => { value.value = { ...EMPTY } }
  return { setting, value, asked, payload, reviewRows, reset }
}
