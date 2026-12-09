// VC-ADR-095: building + room at approval (owner: "ในขั้นตอนการพิจารณาคำขอ ผู้ตรวจสอบ สามารถปรับปรุงข้อมูลต่างๆ ได้").
//   reviewResidence(p, app, setting) → the residence the approval writes: what the reviewer set (residenceBuilding +
//     residenceRoom, or residenceNone = not a resident), else what the applicant asked; null = not a resident. With the
//     switch OFF nothing is written (a request that asked keeps its answer, unused).
//   residenceReviewView(store, app, setting, vehicleId) → what the review screen shows: the switch, N, the buildings to choose
//     from, what was asked and who is already in that room.
import {residenceFrom, residenceChoices, residenceText, sameResidence} from '../lib/domain/policies/ResidencePolicy.js';
import {roomView} from './room-quota.mjs';

const asked = app => (app && app.residence_building ? {building_code: String(app.residence_building), room: String(app.residence_room || '')} : null);
const reviewerSet = p => p.residenceNone === true || p.residenceBuilding !== undefined || p.residenceRoom !== undefined;

export function reviewResidence(p, app, setting) {
  if (!setting.enabled) { if (reviewerSet(p) && p.residenceNone !== true) throw new Error('RESIDENCE_DISABLED'); return null; }
  if (p.residenceNone === true) return null;
  if (reviewerSet(p)) return residenceFrom(p.residenceBuilding, p.residenceRoom, setting);
  const a = asked(app);
  return a ? residenceFrom(a.building_code, a.room, setting) : null;
}

// the approval's own audit summary: where the vehicle went, and what was asked when the reviewer changed it
export function residenceSummaryOf(residence, app) {
  if (!residence && !asked(app)) return '';
  return ` room=${residenceText(residence)}` + (sameResidence(residence, asked(app)) ? '' : ` asked=${residenceText(asked(app))}`);
}

export async function residenceReviewView(store, app, setting, vehicleId) {
  const a = asked(app);
  let room = null;
  try { room = setting.enabled && a ? await roomView(store, residenceFrom(a.building_code, a.room, setting), vehicleId, setting.perRoom) : null; }
  catch { room = null; } // a building turned off since: the reviewer picks another one
  return {...residenceChoices(setting), asked: a ? {buildingCode: a.building_code, room: a.room} : null, room};
}
