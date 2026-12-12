#!/usr/bin/env node
// Local core like dev-server.mjs, PLUS the parts the plain one lacks, so the data-lifecycle screens can be tried end to end
// on this computer (UAT S.1-S.7, 2026-12-12): a fake Drive backup folder, a data owner (the `sys` user), the job runner that
// runs inside this process, the e-mail the owner would get (read it at /dev/mails) and a clock you can move (/dev/advance?days=N).
// Everything is in memory and lost on exit. Synthetic data only; nothing here is a production path.
//   PORT=8788 node apps/vehicle-contact/backend/core/scripts/dev-server-full.mjs
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createAcceptanceHarness, asyncStoreOver, SAMPLE_PASSWORD} from '../tests/support/core-harness.mjs';
import {fakeDrive} from '../tests/support/backup-fakes.mjs';
import {createCoreHandler} from '../src/server.mjs';
import {DATABASE_SCHEMA} from '../src/lib/domain/ports/SchemaRepository.js';
import {REFERENCE_SEED_V1} from '../src/lib/domain/reference/ReferenceSeedV1.js';
import {runLifecycleWithFacade} from '../src/facade/jobs.mjs';
import {PHOTO_SLOTS} from '../src/lib/domain/policies/VehicleLifecycle.js';

const port = Number(process.env.PORT || 8788);
const mails = [];
let offsetMs = 0;
const nowIso = () => new Date(Date.now() + offsetMs).toISOString();
const backupMedia = fakeDrive();
let h;

// The backup / restore code reads raw documents ({id, fields}) and puts them back. The harness store is a plain in-memory table
// store without those methods, so they are added here (version = a hash of the row, in place of Firestore's update time).
const pkOf = t => DATABASE_SCHEMA.tables[t].columns.find(c => c.key === 'primary')?.name;
const colsOf = t => DATABASE_SCHEMA.tables[t].columns.map(c => c.name);
const onlyColumns = (t, f) => Object.fromEntries(Object.entries(f).filter(([k]) => colsOf(t).includes(k)));
const versionOf = row => 'v' + JSON.stringify(row).length + ':' + [...JSON.stringify(row)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const withRaw = (store, sync) => Object.assign(store, {
  scanRaw: async (t, {after = null, limit = 500} = {}) => sync.list(t).map(r => ({id: String(r[pkOf(t)]), fields: {...r}}))
    .sort((a, b) => (a.id < b.id ? -1 : 1)).filter(d => after === null || d.id > after).slice(0, limit),
  readRaw: async (t, ids) => ids.map(id => { const r = sync.one(t, {[pkOf(t)]: id}); return {id, fields: r ? {...r} : null, updateTime: r ? versionOf(r) : null}; }),
  restoreRaw: async (rows, inserts = []) => {
    for (const r of rows) {
      const cur = sync.one(r.table, {[pkOf(r.table)]: r.id});
      if (r.kind === 'create' && cur) throw new Error('ALREADY_EXISTS');
      if (r.kind === 'replace' && (!cur || versionOf(cur) !== r.ifUpdateTime)) throw new Error('RESTORE_CONFLICT');
    }
    for (const r of rows) {
      const fields = onlyColumns(r.table, r.fields);
      if (r.kind === 'create') sync.insert(r.table, fields);
      else sync.update(r.table, {[pkOf(r.table)]: r.id}, {...Object.fromEntries((r.remove || []).filter(k => colsOf(r.table).includes(k)).map(k => [k, ''])), ...fields});
    }
    for (const [t, data] of inserts) sync.insert(t, data);
    return true;
  },
  restoreTable: async (t, puts, drops) => {
    for (const id of drops) sync.remove(t, {[pkOf(t)]: id});
    for (const p of puts) {
      const fields = onlyColumns(t, p.fields);
      if (sync.one(t, {[pkOf(t)]: p.id})) sync.remove(t, {[pkOf(t)]: p.id}); // a put is the WHOLE row: no field of the current row survives
      sync.insert(t, fields);
    }
    return puts.length + drops.length;
  },
});
let rawStore;

// the job runner: what the Cloud Run Job does in production, here in this process after the answer is sent
const lifecycleRunner = {run: async runId => {
  const dir = new URL('../src/assets/demo-photos/', import.meta.url);
  setTimeout(async () => {
    try {
      const report = await runLifecycleWithFacade({store: rawStore, media: {...mediaOf(), ...backupMedia}, lifecycle: {
        runId, now: nowIso, id: h.security.secretToken, sha256: x => h.security.sha256(x), passwords: {hash: async p => h.security.hashPassword(p), verify: async (p, s) => (s == null ? false : h.security.verifyPassword(p, s))},
        deriveSecret: purpose => h.security.deriveSecret(purpose),
        exporter: {export: async name => ({state: 'SUCCESSFUL', uri: 'local-dev://' + name})}, // production mode exports the database first
        photos: Object.fromEntries(PHOTO_SLOTS.map(s => [s, readFileSync(new URL(s + '.jpg', dir)).toString('base64')]))}});
      console.log('lifecycle job', runId.slice(0, 8), JSON.stringify(report).slice(0, 300));
    } catch (error) { console.error('lifecycle job failed', error); }
  }, 50);
  return true;
}};
const mediaOf = () => ({read: async r => h.drivePhotos.read(r), upload: async (b, m) => h.drivePhotos.upload(b, m), trash: async r => h.drivePhotos.trash(r),
  list: async t => (h.drivePhotos.list ? h.drivePhotos.list(t) : {files: [], nextPageToken: null}), organize: async () => ({folderId: ''}),
  stat: async () => ({files: []}), trashAll: async () => h.drivePhotos.trashAll()});

h = createAcceptanceHarness({allowSystemReset: true, wrapStore: (a, sync) => (rawStore = withRaw(a, sync)), dataOwnerUserId: 'u-sys', lifecycleRunner,
  backupMedia: {...backupMedia, mailOwner: async (subject, body, to) => { mails.push({at: nowIso(), subject, body, to}); return {sent: true, to: 'o***@example.org'}; }}});
for (const row of REFERENCE_SEED_V1.rows) h.store.insert('vc_reference_values', {...row});
const organizationId = await h.createOrganization();
await h.as('sys', 'campaigns.create', {startsAt: new Date(Date.now() - 3600e3).toISOString(), endsAt: new Date(Date.now() + 30 * 86400e3).toISOString(), maxSubmissions: 50});
for (const u of h.store.list('vc_users')) h.store.update('vc_users', {user_id: u.user_id}, {org_id: organizationId});
const tick = () => h.setTime(nowIso());
tick(); setInterval(tick, 1000).unref();

const core = createCoreHandler({legacy: {dispatch: async (e, m) => h.dispatch(e, m)}, core: h.core});
const handler = (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/dev/mails') { res.writeHead(200, {'content-type': 'application/json', 'access-control-allow-origin': '*'}); return res.end(JSON.stringify(mails)); }
  if (url.pathname === '/dev/advance') { offsetMs += Number(url.searchParams.get('days') || 0) * 86400e3; tick();
    res.writeHead(200, {'content-type': 'application/json', 'access-control-allow-origin': '*'}); return res.end(JSON.stringify({now: nowIso()})); }
  if (url.pathname === '/dev/backups') { res.writeHead(200, {'content-type': 'application/json', 'access-control-allow-origin': '*'});
    return res.end(JSON.stringify([...backupMedia.files.values()].map(f => ({name: f.name, size: f.size})))); }
  return core(req, res);
};
const server = http.createServer(handler).listen(port, '127.0.0.1', () => {
  const at = server.address().port;
  console.log(`P6VC local core FULL (fake Drive backups, data owner = sys, job runner in process): http://localhost:${at}/api/frontend`);
  console.log(`  e-mail the owner would get: http://localhost:${at}/dev/mails   move the clock: http://localhost:${at}/dev/advance?days=2`);
  console.log('  sign in as sys | reg | staff | owner | worker — password: SAMPLE_PASSWORD in backend/gas/tests/acceptance-fixture.mjs');
});
void SAMPLE_PASSWORD;
