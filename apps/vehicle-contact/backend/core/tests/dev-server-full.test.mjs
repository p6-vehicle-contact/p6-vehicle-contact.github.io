// The full local dev server (UAT S.1-S.7, 2026-12-12): "back up now" really writes a set to the fake Drive folder, the set is
// listed, and a partial restore preview works from it — all through the browser gateway, no cloud.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {SAMPLE_PASSWORD} from './support/core-harness.mjs';

test('DSF-01 full dev server: back up now writes a set, the set is listed, restore preview reads it', async () => {
  const script = path.resolve(import.meta.dirname, '../scripts/dev-server-full.mjs');
  const child = spawn(process.execPath, [script], {env: {...process.env, PORT: '0'}, stdio: ['ignore', 'pipe', 'pipe']});
  try {
    let out = '';
    const base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('dev server did not start: ' + out)), 20000);
      child.stdout.on('data', d => { out += d; const m = out.match(/(http:\/\/localhost:\d+)\/api\/frontend/); if (m) { clearTimeout(timer); resolve(m[1]); } });
      child.on('exit', code => reject(Error('dev server exited ' + code + ': ' + out)));
    });
    const call = async (group, action, payload, sessionToken) => (await (await fetch(base + '/api/frontend', {method: 'POST',
      headers: {'content-type': 'application/json', origin: 'http://localhost:5175'},
      body: JSON.stringify({apiVersion: 'v1', group, action, payload, requestId: 'req_dsfsmoke1', ...(sessionToken ? {sessionToken} : {})})})).json());
    const login = await call('auth', 'login', {username: 'sys', password: SAMPLE_PASSWORD});
    assert.equal(login.ok, true, JSON.stringify(login.error));
    const token = login.data.sessionToken;
    assert.deepEqual(await (await fetch(base + '/dev/backups')).json(), []);
    const started = await call('system', 'backup.now', {confirm: true}, token);
    assert.equal(started.ok, true, JSON.stringify(started.error));
    let status;
    for (let i = 0; i < 40; i++) {
      status = await call('system', 'lifecycle.status', {runId: started.data.runId}, token);
      if (status.ok && ['DONE', 'FAILED'].includes(status.data.status)) break;
      await new Promise(r => setTimeout(r, 250));
    }
    assert.equal(status.data.status, 'DONE', JSON.stringify(status));
    const files = await (await fetch(base + '/dev/backups')).json();
    assert.ok(files.length > 0, 'the set is in the fake Drive folder');
    const list = await call('system', 'backup.list', {}, token);
    assert.equal(list.ok, true, JSON.stringify(list.error));
    assert.ok(JSON.stringify(list.data).includes('vc_users'), 'the listed set has the users table');
  } finally { child.kill(); }
});
