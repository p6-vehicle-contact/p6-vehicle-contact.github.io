// The user directory reads the page it shows: no search and no role → the window + a COUNT + the roles of those rows.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {usersList} from '../src/use-cases/identity-admin.mjs';

function store(n) {
  const users = Array.from({length: n}, (_, i) => ({user_id: 'u' + i, username_normalized: 'name' + i, display_name: 'คน ' + i, org_id: i % 2 ? 'o1' : '', status: i % 5 ? 'ACTIVE' : 'SUSPENDED'}));
  const tables = {vc_users: users, vc_user_roles: users.map((u, i) => ({user_id: u.user_id, role_id: i % 3 ? 'STAFF' : 'OWNER', status: 'ACTIVE'})),
    vc_organizations: [{organization_id: 'o1', name: 'หน่วย 1'}]};
  const read = {rows: 0};
  const match = r => (tables[r.name] || []).filter(x => Object.entries(r.filter || {}).every(([k, v]) => x[k] === v));
  return {read, readMany: async reqs => reqs.map(r => {
    const hits = match(r);
    if (r.kind === 'count') { read.rows += 1; return hits.length; }
    const got = r.kind === 'one' ? hits.slice(0, 1) : hits.slice(0, r.limit || 5000);
    read.rows += got.length;
    return r.kind === 'one' ? got[0] || null : got;
  })};
}

test('UP-01 a page of 2,000 users reads about the page, and says the same as a full read would', async () => {
  const s = store(2000);
  const page = await usersList({page: 2, pageSize: 10}, {}, {store: s});
  assert.deepEqual([page.total, page.totalPages, page.items.length, page.items[0].userId], [2000, 200, 10, 'u10']);
  assert.ok(s.read.rows <= 40, 'read ' + s.read.rows);
  const full = await usersList({page: 2, pageSize: 10, q: 'name'}, {}, {store: store(2000)});
  assert.deepEqual(page.items, full.items);
});

test('UP-02 a status page stays narrow; a role still answers from every row', async () => {
  const s = store(2000);
  const suspended = await usersList({page: 1, pageSize: 5, status: 'SUSPENDED'}, {}, {store: s});
  assert.equal(suspended.total, 400);
  assert.ok(s.read.rows <= 20, 'read ' + s.read.rows);
  const owners = await usersList({page: 1, pageSize: 5, role: 'OWNER'}, {}, {store: store(2000)});
  assert.equal(owners.total, 667);
});
