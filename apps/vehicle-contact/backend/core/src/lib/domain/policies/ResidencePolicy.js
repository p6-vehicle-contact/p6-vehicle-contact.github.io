// VC-ADR-095 (owner 2026-12-08, brief BRIEF_RESIDENCE_ROOM_QUOTA_20261208 "อนุมัติ เริ่ม PR 1"): the building and room of a
// vehicle whose owner lives in the housing, and at most N vehicles per room ("ห้องสามารถมีรถได้ไม่เกิน N คัน"). The system
// admin keeps the building list, N and an ON/OFF switch in one setting 'residence' (default OFF: nothing changes until it is
// switched on). A building is never deleted, only turned off (active:false), so a vehicle never points at a missing building.
// A person who does not live in the housing leaves building and room out.
export const RESIDENCE_KEY = 'residence';
export const RESIDENCE_DEFAULTS = Object.freeze({enabled: false, perRoom: 2, buildings: Object.freeze([])});
export const RESIDENCE_LIMITS = Object.freeze({perRoomMin: 1, perRoomMax: 20, buildingsMax: 200, labelMax: 60, roomMax: 20});
const CODE = /^[A-Z0-9-]{1,16}$/;
const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const bad = () => { throw new Error('INVALID_SETTING_VALUE'); };

function parseBuilding(b, seen) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some(k => !['code', 'label', 'active'].includes(k))) bad();
  const code = typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
  const label = typeof b.label === 'string' ? b.label.trim().replace(/\s+/g, ' ') : '';
  if (!CODE.test(code) || seen.has(code) || !label || label.length > RESIDENCE_LIMITS.labelMax || /^[=+@-]/.test(label)) bad();
  if (b.active !== undefined && typeof b.active !== 'boolean') bad();
  seen.add(code);
  return Object.freeze({code, label, active: b.active !== false});
}

export function parseResidence(value) {
  const v = typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return null; } })() : value;
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k => !(k in RESIDENCE_DEFAULTS))) bad();
  if (typeof v.enabled !== 'boolean' || !Number.isSafeInteger(v.perRoom)
    || v.perRoom < RESIDENCE_LIMITS.perRoomMin || v.perRoom > RESIDENCE_LIMITS.perRoomMax) bad();
  if (!Array.isArray(v.buildings) || v.buildings.length > RESIDENCE_LIMITS.buildingsMax) bad();
  const seen = new Set(), buildings = Object.freeze(v.buildings.map(b => parseBuilding(b, seen)));
  if (v.enabled && !buildings.some(b => b.active)) bad(); // ON needs at least one building to choose
  return Object.freeze({enabled: v.enabled, perRoom: v.perRoom, buildings});
}

// a stored row → the setting; missing or unreadable → the defaults (OFF)
export function readResidence(row) {
  try { return row && row.value !== undefined && row.value !== '' ? parseResidence(row.value) : RESIDENCE_DEFAULTS; }
  catch { return RESIDENCE_DEFAULTS; }
}
export const residenceRead = Object.freeze({kind: 'one', name: 'vc_settings', filter: {key: RESIDENCE_KEY}});
export const residenceSummary = s => `enabled=${s.enabled} perRoom=${s.perRoom} buildings=${s.buildings.filter(b => b.active).length}/${s.buildings.length}`;
// what a form needs: the switch, N and the buildings one may choose
export const residenceChoices = s => ({enabled: s.enabled, perRoom: s.perRoom,
  buildings: s.buildings.filter(b => b.active).map(({code, label}) => ({code, label}))});

// a room as typed → one stored form: Thai digits → 0-9, no spaces, upper case ("ห้อง 1101 " → "1101", "a-12" → "A-12")
export function normalizeRoom(value) {
  if (typeof value !== 'string') throw new Error('INVALID_ROOM');
  const room = value.normalize('NFC').replace(/\s+/g, '').replace(/[๐-๙]/g, d => String(THAI_DIGITS.indexOf(d)))
    .replace(/^ห้อง/, '').toUpperCase();
  if (!room || room.length > RESIDENCE_LIMITS.roomMax || !/^[0-9A-Zก-ฮ./-]+$/.test(room)) throw new Error('INVALID_ROOM');
  return room;
}
// a building code given by a client → upper case; checked against the list by residenceFrom
export const buildingCodeOf = v => (typeof v === 'string' ? v.trim().toUpperCase() : '');

// building + room given by a client (both or neither) → {building_code, room} or null (not a resident). The building must be
// an active one of the setting; with the switch OFF nothing may be given.
export function residenceFrom(building, room, setting) {
  const hasB = building !== undefined && building !== '', hasR = room !== undefined && room !== '';
  if (!hasB && !hasR) return null;
  if (!setting.enabled) throw new Error('RESIDENCE_DISABLED');
  if (hasB !== hasR) throw new Error('INVALID_RESIDENCE');
  const code = buildingCodeOf(building);
  if (!setting.buildings.some(b => b.active && b.code === code)) throw new Error('UNKNOWN_BUILDING');
  return {building_code: code, room: normalizeRoom(room)};
}
// the shape alone (the public submit does not read the setting: the reviewer checks the building at approval)
export function residenceShape(building, room) {
  const hasB = building !== undefined && building !== '', hasR = room !== undefined && room !== '';
  if (!hasB && !hasR) return null;
  if (hasB !== hasR || !CODE.test(buildingCodeOf(building))) throw new Error('INVALID_RESIDENCE');
  return {building_code: buildingCodeOf(building), room: normalizeRoom(room)};
}
export const roomGuardKey = r => r.building_code + '|' + r.room;
export const sameResidence = (a, b) => (!a && !b) || (!!a && !!b && a.building_code === b.building_code && a.room === b.room);
export const residenceText = r => (r ? `${r.building_code}/${r.room}` : 'none');
