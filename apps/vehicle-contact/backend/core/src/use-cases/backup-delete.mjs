// VC-ADR-101 (owner 2026-12-22 "ต้องเลือกลบไฟล์ backup ได้ด้วย"; UC-ADMIN-11): a system admin deletes ONE backup set.
//   system.backup.delete {date: <set id>, confirm: true} → every file of that set to the Drive trash (Google keeps it 30 days)
// The manifest goes first: a delete that stops half way leaves a set shown as incomplete, never one that looks usable.
// Refused while a lifecycle run (init, restore, back up now) is going, and for tonight's unfinished set (being written now).
import {backupDate, isSetId, manifestName, setOf} from '../lib/domain/policies/BackupPolicy.js';
import {KEYS, LOCK_TTL_MS, readJson} from '../lib/domain/policies/LifecyclePolicy.js';
import {listBackupFiles} from './backup-writer.mjs';
import {systemAdmin} from './system-lifecycle.mjs';

const AT_ONCE = 4; // each file is one signed call to the Apps Script bridge

export async function backupDelete(p, actor, ctx) {
  const me = systemAdmin(actor);
  if (p.confirm !== true) throw new Error('BACKUP_DELETE_NOT_CONFIRMED');
  if (!isSetId(p.date)) throw new Error('INVALID_REQUEST');
  const at = ctx.now(), nowMs = Date.parse(at), run = readJson(await ctx.store.one('vc_settings', {key: KEYS.run}), null);
  if (run && ['QUEUED', 'RUNNING'].includes(run.status) && nowMs - Date.parse(run.startedAt) < LOCK_TTL_MS) throw new Error('LIFECYCLE_IN_PROGRESS');
  const files = (await listBackupFiles(ctx.media)).filter(f => setOf(f.name) === p.date);
  if (!files.length) throw new Error('BACKUP_SET_NOT_FOUND');
  const manifests = files.filter(f => f.name === manifestName(p.date)), parts = files.filter(f => f.name !== manifestName(p.date));
  if (!manifests.length && p.date === backupDate(nowMs)) throw new Error('BACKUP_SET_IN_USE');
  for (const f of manifests) await ctx.media.backupTrash(f.id); // fails → nothing else is touched
  let failed = 0;
  for (let i = 0; i < parts.length; i += AT_ONCE)
    failed += (await Promise.allSettled(parts.slice(i, i + AT_ONCE).map(f => ctx.media.backupTrash(f.id)))).filter(r => r.status === 'rejected').length;
  const deleted = files.length - failed;
  await ctx.store.insert('vc_change_audit', {audit_id: ctx.id(), actor_id: me, entity_type: 'administration', entity_id: 'GLOBAL', action: 'BACKUP_SET_DELETED',
    redacted_summary: `BACKUP_SET_DELETED set=${p.date} files=${deleted} failed=${failed}`, correlation_id: ctx.id().slice(0, 16), created_at: at});
  return {date: p.date, deleted, failed};
}
