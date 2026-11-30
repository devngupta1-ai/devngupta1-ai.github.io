import { firebaseConfig } from './firebase-config.js';

export const DEMO = firebaseConfig.apiKey === 'PASTE_HERE';
export const SDK = 'https://www.gstatic.com/firebasejs/13.1.0/';
export const SUBJECTS = {
  Biology: { icon: '🧬', cls: 'bio' },
  Physics: { icon: '⚛️', cls: 'phy' },
  Chemistry: { icon: '🧪', cls: 'che' }
};
export const COLLECTIONS = ['questions', 'notes', 'tests', 'tricks'];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function ask(message) {
  return new Promise(done => {
    const d = document.createElement('div');
    d.className = 'ask';
    d.innerHTML = `<div><p>${esc(message)}</p><button class="btn" data-yes>Yes</button><button class="btn alt">No</button></div>`;
    d.onclick = e => { e.stopPropagation(); const b = e.target.closest('button'); if (b) { d.remove(); done(b.hasAttribute('data-yes')); } };
    document.body.append(d);
  });
}

let fb;
export async function firebase() {
  if (!fb) {
    const [a, f] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
    const app = a.initializeApp(firebaseConfig);
    fb = { app, f, db: f.getFirestore(app) };
  }
  return fb;
}

// Phone mein content save karne ke liye chhota IndexedDB store
function idb(mode, fn) {
  return new Promise((ok, fail) => {
    const open = indexedDB.open('neet-cracker', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = () => fail(tx.error);
    };
  });
}
const cacheKey = () => 'content:' + firebaseConfig.projectId;
const empty = () => ({ questions: {}, notes: {}, tests: {}, tricks: {}, since: {} });

export async function cached() {
  if (DEMO) return (await import('./demo-data.js')).demo();
  try { return { ...empty(), ...await idb('readonly', s => s.get(cacheKey())) }; }
  catch { return empty(); }
}

// Sirf naye ya badle hue documents download karta hai (free quota bachane ke liye)
export async function sync(store) {
  if (DEMO) return store;
  const { f, db } = await firebase();
  for (const name of COLLECTIONS) {
    const since = store.since[name] || 0;
    const snap = await f.getDocs(f.query(f.collection(db, name), f.where('updatedAt', '>', f.Timestamp.fromMillis(since))));
    snap.forEach(d => {
      const { updatedAt, ...v } = d.data();
      if (v.deleted) delete store[name][d.id];
      else store[name][d.id] = { ...v, id: d.id };
      store.since[name] = Math.max(store.since[name] || 0, updatedAt.toMillis());
    });
  }
  try { await idb('readwrite', s => s.put(store, cacheKey())); } catch {}
  return store;
}
