// The photo jobs decide what is NOT referenced, so they must see every row: a list that stops at MAX_LIMIT (oldest first)
// would call the newest files unused and put them in the Drive trash. A list without a filter is therefore read page by
// page to the end. A store that cannot page fails at the limit instead of guessing.
import {MAX_LIMIT} from '../lib/infrastructure/persistence/firestore/FirestoreRules.js';

export const PAGE = 1000;

export async function wholeList(store, name) {
  if (typeof store.scanRaw !== 'function') {
    const rows = await store.list(name);
    if (rows.length >= MAX_LIMIT) throw new Error('LIST_TRUNCATED');
    return rows;
  }
  const out = [];
  for (let after = null; ;) {
    const page = await store.scanRaw(name, {after, limit: PAGE});
    for (const doc of page) out.push(doc.fields);
    if (page.length < PAGE) return out;
    after = page[page.length - 1].id;
  }
}

const unfiltered = r => r.kind === 'list' && !r.limit && !(r.filter && Object.keys(r.filter).length);

// a store that can only run a round (the signed-bridge tests) is left as it is; the core's store always pages
export const wholeListStore = store => (typeof store.scanRaw !== 'function' && typeof store.list !== 'function' ? store : {...store,
  readMany: (reqs, opts) => (reqs.some(unfiltered) && !(opts && opts.inserts)
    ? Promise.all(reqs.map(r => (unfiltered(r) ? wholeList(store, r.name) : store.readMany([r]).then(rows => rows[0]))))
    : store.readMany(reqs, opts))});
