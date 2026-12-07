import { DEMO, SDK, SUBJECTS, cached, sync, firebase, esc, ask } from '../data.js';
import { SYLLABUS } from '../syllabus.js';

const $ = s => document.querySelector(s);
const main = $('#main');
let store, reports = [], tab = 'Reports', editing = null, editingText = null, fb;
// Questions, PYQs, Notes, Tricks aur Tests ke andar: subject > chapter > list
const freshNav = () => ({ subject: 'Biology', chapter: null, testId: null, mode: null, limit: 50, search: '' });
let nav = freshNav();
const resetNav = () => { nav = { ...freshNav(), subject: nav.subject }; };

function toast(m) { $('#toast').textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').textContent = '', 4000); }
const val = id => $('#' + id).value.trim();
const opts = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const subjectOpts = sel => opts(Object.keys(SUBJECTS).map(s => [s, s]), sel);
const btn = (text, act, id = '', cls = '') => `<button class="act ${cls}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const chapterOpts = (subject = 'Biology', sel = '') => {
  const groups = Object.entries(SYLLABUS[subject]);
  const known = groups.flatMap(g => g[1]);
  if (sel && !known.includes(sel)) groups.push(['Other', [sel]]);
  return '<option value="">Select chapter</option>' + groups.map(([g, list]) => `<optgroup label="${g}">${opts(list.map(c => [c, c]), sel)}</optgroup>`).join('');
};
const picker = (p, subject = 'Biology', chapter = '') => `<label>Subject<select id="${p}subject" data-chapters="${p}chapter">${subjectOpts(subject)}</select></label><label>Chapter<select id="${p}chapter">${chapterOpts(subject, chapter)}</select></label>`;
const newId = col => DEMO ? 'demo' + Math.random().toString(36).slice(2) : fb.f.doc(fb.f.collection(fb.db, col)).id;

/* ---------- save / delete ---------- */
// Delete = "deleted: true" mark, taki students ke phone se bhi hat jaye
async function write(col, items) {
  if (!DEMO) {
    const { f, db } = fb;
    for (let i = 0; i < items.length; i += 400) {
      const batch = f.writeBatch(db);
      items.slice(i, i + 400).forEach(({ id, ...v }) => batch.set(f.doc(db, col, id), { ...v, updatedAt: f.serverTimestamp() }));
      await batch.commit();
    }
  }
  items.forEach(v => v.deleted ? delete store[col][v.id] : store[col][v.id] = v);
}

/* ---------- reports ---------- */
async function loadReports() {
  if (DEMO) { reports = [{ id: 'r1', questionId: 'b2', questionText: 'Which phase has DNA replication?', reason: 'Typo', note: 'Demo report', status: 'open' }]; return; }
  const { f, db } = fb;
  const snap = await f.getDocs(f.query(f.collection(db, 'reports'), f.orderBy('createdAt', 'desc'), f.limit(200)));
  reports = snap.docs.map(d => ({ ...d.data(), id: d.id }));
}

/* ---------- subject > chapter > list (sab tabs ke liye ek jaisa) ---------- */
const isQ = () => ['Questions', 'PYQs', 'Tests'].includes(tab);
const noun = () => ({ Questions: 'question', PYQs: 'PYQ', Notes: 'note', Tricks: 'trick', Tests: 'question' })[tab];

// Test ke apne questions "testId" se jude hote hain. Practice aur PYQ mein ye nahi dikhte.
function scopeItems() {
  if (tab === 'Notes') return Object.values(store.notes);
  if (tab === 'Tricks') return Object.values(store.tricks);
  const all = Object.values(store.questions);
  if (tab === 'Tests') return all.filter(q => q.testId === nav.testId);
  const practice = all.filter(q => !q.testId);
  return tab === 'PYQs' ? practice.filter(q => q.year) : practice;
}
const inChapter = list => list.filter(x => x.subject === nav.subject && (x.chapter || 'General') === nav.chapter);
const byOrder = (a, b) => (tab === 'PYQs' ? (b.year || 0) - (a.year || 0) : 0) || (a.seq || 0) - (b.seq || 0) || String(a.title || '').localeCompare(String(b.title || ''));

const subjectTabs = list => `<div class="stabs">${Object.entries(SUBJECTS).map(([s, v]) =>
  `<button class="stab ${s === nav.subject ? 'on' : ''}" data-act="subject" data-id="${s}">${v.icon} ${s} <span class="n">${list.filter(x => x.subject === s).length}</span></button>`).join('')}</div>`;

function chapterList(list) {
  const count = {};
  list.filter(x => x.subject === nav.subject).forEach(x => { const c = x.chapter || 'General'; count[c] = (count[c] || 0) + 1; });
  const groups = Object.entries(SYLLABUS[nav.subject]);
  const extra = Object.keys(count).filter(c => !groups.some(g => g[1].includes(c))).sort();
  if (extra.length) groups.push(['Other', extra]);
  return groups.map(([g, chapters]) => `<div class="group">${esc(g)}</div>` + chapters.map(c =>
    `<button class="chrow" data-act="chapter" data-id="${esc(c)}"><span>${esc(c)}</span><span class="cnt ${count[c] ? '' : 'zero'}">${count[c] || 0}</span></button>`).join('')).join('');
}

const qCard = (q, i) => `<div class="card"><div class="muted">#${i + 1}${q.year ? ' · NEET ' + esc(q.year) : ''}</div><b>${esc(q.q)}</b><div class="muted">Answer: ${'ABCD'[q.answer]}) ${esc(q.options?.[q.answer])}</div>${btn('Edit', 'edit', q.id)}${btn('Delete', 'delQ', q.id, 'del')}</div>`;
const tCard = (t, col, i) => `<div class="card"><div class="muted">#${i + 1}</div><b>${esc(t.title)}</b><p style="white-space:pre-wrap">${esc(t.body)}</p>${btn('Edit', 'editText', col + ':' + t.id)}${btn('Delete', 'delText', col + ':' + t.id, 'del')}</div>`;

function itemsHtml() {
  const s = nav.search.toLowerCase();
  const found = inChapter(scopeItems()).sort(byOrder).filter(x => !s || `${x.q || ''} ${x.title || ''} ${x.body || ''}`.toLowerCase().includes(s));
  const shown = found.slice(0, nav.limit), col = tab.toLowerCase();
  return `<p class="muted" style="margin:12px 0 4px">${plural(found.length, noun())}${s ? ' found' : ''}</p>`
    + (shown.map((x, i) => isQ() ? qCard(x, i) : tCard(x, col, i)).join('') || '<div class="card muted">Nothing here yet.</div>')
    + (found.length > shown.length ? btn(`Show ${Math.min(50, found.length - shown.length)} more`, 'more') : '');
}

function browser() {
  const list = scopeItems();
  if (nav.mode === 'bulk') return bulkForm({ subject: nav.subject, chapter: nav.chapter || '', testId: tab === 'Tests' ? nav.testId : '', year: tab === 'PYQs' ? 'required' : tab === 'Tests' ? false : 'optional', cancel: true });
  const add = `<div>${btn('+ Add ' + noun(), 'add', '', 'main')}${isQ() ? btn('Bulk add', 'bulkHere') : ''}</div>`;
  if (!nav.chapter) return add + subjectTabs(list) + chapterList(list);
  const n = inChapter(list).length;
  return `${btn('‹ All chapters', 'chapters')}<h2 style="margin:14px 0 2px">${esc(nav.chapter)}</h2><p class="muted">${SUBJECTS[nav.subject].icon} ${nav.subject} · ${plural(n, noun())}</p>${add}
    <input id="csearch" type="text" placeholder="Search in this chapter" value="${esc(nav.search)}" style="margin-top:14px"><div id="items">${itemsHtml()}</div>`;
}

/* ---------- tests ---------- */
const testOwn = id => Object.values(store.questions).filter(q => q.testId === id);
const testCount = t => new Set([...testOwn(t.id).map(q => q.id), ...(t.questionIds || []).filter(i => store.questions[i])]).size;
const isLive = t => t.published !== false;

function testsView() {
  const t = store.tests[nav.testId];
  if (t) return testDetail(t);
  nav.testId = null;
  const tests = Object.values(store.tests).sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
  return `<div class="card"><b>New test</b><div class="cols" style="margin-top:12px"><label>Name<input id="tname" placeholder="Test 3"></label><label>Minutes<input id="tmin" type="number" min="1"></label></div>
    <p class="muted">You add the questions for each test after creating it. They stay separate from Practice.</p>${btn('Create test', 'saveTest', '', 'main')}</div>`
    + (tests.map(t => `<div class="card"><span class="pill ${isLive(t) ? 'fixed' : ''}">${isLive(t) ? 'Published' : 'Draft'}</span><br><b>${esc(t.name)}</b>
      <div class="muted">${plural(testCount(t), 'question')} · ${esc(t.minutes)} min</div>${btn('Open', 'openTest', t.id, 'main')}${btn(isLive(t) ? 'Unpublish' : 'Publish', 'publish', t.id)}${btn('Delete', 'delTest', t.id, 'del')}</div>`).join('')
      || '<div class="card muted">No tests yet.</div>');
}
function testDetail(t) {
  const live = isLive(t), old = (t.questionIds || []).some(i => store.questions[i]);
  return `${btn('‹ All tests', 'tests')}<h2 style="margin:14px 0 2px">${esc(t.name)}</h2>
    <p class="muted"><span class="pill ${live ? 'fixed' : ''}" style="margin:0">${live ? 'Published' : 'Draft'}</span> &nbsp;${plural(testCount(t), 'question')} · ${esc(t.minutes)} min</p>
    ${old ? '<p class="muted">This test also includes older questions picked from Practice.</p>' : ''}
    ${nav.mode ? '' : btn(live ? 'Unpublish' : 'Publish', 'publish', t.id, live ? '' : 'main')}${browser()}`;
}

/* ---------- forms ---------- */
function questionForm(q) {
  const test = q.testId && store.tests[q.testId]?.name;
  return `<div class="card"><b>${q.id ? 'Edit' : 'Add'} question${test ? ' · ' + esc(test) : ''}</b>
    <div class="cols" style="margin-top:12px">${picker('f', q.subject, q.chapter)}
    ${q.testId ? '' : `<label>PYQ year ${tab === 'PYQs' ? '' : '(blank if not a PYQ)'}<input id="fyear" type="number" value="${esc(q.year)}"></label>`}</div>
    <label>Question<textarea id="fq" rows="3">${esc(q.q)}</textarea></label>
    <div class="cols">${[0, 1, 2, 3].map(i => `<label>Option ${'ABCD'[i]}<input id="fo${i}" value="${esc(q.options?.[i])}"></label>`).join('')}</div>
    <label>Correct answer<select id="fanswer">${opts([['', 'Select'], [0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']], q.answer ?? '')}</select></label>
    <label>Explanation (optional)<textarea id="fexp" rows="2">${esc(q.explanation)}</textarea></label>
    ${btn('Save', 'saveQ', q.id || '', 'main')}${btn('Cancel', 'cancel')}</div>`;
}
function textForm(col, label) {
  const x = editingText;
  return `<div class="card"><b>${x.id ? 'Edit' : 'Add'} ${label.toLowerCase()}</b><div class="cols" style="margin-top:12px">${picker('k', x.subject, x.chapter)}<label>Title<input id="ktitle" value="${esc(x.title)}"></label></div>
    <label>${label} (# heading, - point, **bold**)<textarea id="kbody" rows="10">${esc(x.body)}</textarea></label>${btn('Save', 'saveText', col, 'main')}${btn('Cancel', 'cancel')}</div>`;
}
// o.year: 'optional' | 'required' | false (test ke questions mein year nahi hota)
const bulkForm = o => `<div class="card"><b>Bulk add</b><div class="cols" style="margin-top:12px">${picker('b', o.subject, o.chapter)}${o.year === false ? '' : `<label>PYQ year ${o.year === 'required' ? '' : '(optional)'}<input id="byear" type="number"></label>`}</div>
    <label>Paste questions (leave one blank line between questions)<textarea id="btext" rows="14" placeholder="Q: How many chromosomes does a human gamete have?&#10;A) 46&#10;B) 23&#10;C) 92&#10;D) 22&#10;ANS: B&#10;EXP: Gametes are haploid."></textarea></label>${btn('Check and add', 'bulk', o.testId || '', 'main')}${o.cancel ? btn('Cancel', 'cancel') : ''}<div id="berr" style="color:var(--red);margin-top:12px;white-space:pre-wrap"></div></div>`;

const views = {
  Reports: () => reports.map(r => `<div class="card"><span class="pill ${r.status === 'fixed' ? 'fixed' : ''}">${r.status === 'fixed' ? 'Fixed' : 'Open'}</span><br><b>${esc(r.questionText)}</b>
    <div class="muted">${esc(r.reason)}${r.note ? ' · ' + esc(r.note) : ''}</div>${btn('Edit question', 'edit', r.questionId)}${r.status === 'fixed' ? '' : btn('Mark fixed', 'fix', r.id)}${btn('Delete', 'delReport', r.id, 'del')}</div>`).join('') || '<div class="card muted">No reports.</div>',
  Questions: browser,
  'Bulk add': () => bulkForm({ year: 'optional' }),
  Notes: browser,
  Tests: testsView,
  PYQs: browser,
  Tricks: browser
};

function render() {
  const open = reports.filter(r => r.status !== 'fixed').length;
  $('#tabs').innerHTML = Object.keys(views).map(t => `<button class="tab ${t === tab ? 'on' : ''}" data-act="tab" data-id="${t}">${t}${t === 'Reports' ? ` (${open})` : ''}</button>`).join('') + (DEMO ? '' : '<button class="tab" data-act="logout">Logout</button>');
  main.innerHTML = editing ? questionForm(editing) : editingText ? textForm(tab.toLowerCase(), tab === 'Notes' ? 'Note' : 'Trick') : views[tab]();
}

/* ---------- actions ---------- */
const actions = {
  tab: t => { tab = t; editing = editingText = null; resetNav(); render(); },
  cancel: () => { editing = editingText = null; nav.mode = null; render(); },
  subject: s => { nav.subject = s; nav.chapter = null; nav.search = ''; nav.limit = 50; render(); },
  chapter: c => { nav.chapter = c; nav.search = ''; nav.limit = 50; render(); scrollTo(0, 0); },
  chapters: () => { nav.chapter = null; nav.mode = null; render(); },
  more: () => { nav.limit += 50; $('#items').innerHTML = itemsHtml(); },
  bulkHere: () => { nav.mode = 'bulk'; render(); scrollTo(0, 0); },
  add: () => {
    const at = { subject: nav.subject, chapter: nav.chapter || '' };
    if (tab === 'Notes' || tab === 'Tricks') editingText = at;
    else editing = tab === 'Tests' ? { ...at, testId: nav.testId } : at;
    render(); scrollTo(0, 0);
  },
  editText: key => { const [col, id] = key.split(':'); editingText = store[col][id]; render(); scrollTo(0, 0); },
  edit: id => {
    if (id && !store.questions[id]) return toast('This question has been deleted');
    editing = id ? store.questions[id] : { subject: 'Biology' }; render(); scrollTo(0, 0);
  },
  async saveQ(id) {
    const base = editing || {}, year = $('#fyear');
    const q = { ...base, id: id || newId('questions'), subject: val('fsubject'), chapter: val('fchapter'), q: val('fq'), options: [0, 1, 2, 3].map(i => val('fo' + i)), answer: val('fanswer') === '' ? null : +val('fanswer'), explanation: val('fexp'), year: year ? +year.value || null : null, seq: base.seq ?? (id ? 0 : Date.now() * 1000) };
    if (!q.chapter || !q.q || q.options.some(o => !o) || q.answer === null) return toast('Chapter, question, 4 options and answer are required');
    if (tab === 'PYQs' && !q.testId && !q.year) return toast('Enter the PYQ year');
    await write('questions', [q]); editing = null;
    if (tab !== 'Reports') { nav.subject = q.subject; nav.chapter = q.chapter; nav.mode = null; nav.search = ''; }
    render(); toast('Saved');
  },
  async delQ(id) { if (await ask('Delete this question?')) { await write('questions', [{ id, deleted: true }]); render(); } },
  async bulk(testId) {
    const chapter = val('bchapter'), subject = val('bsubject'), items = [], errors = [];
    const yearEl = $('#byear'), year = yearEl ? +yearEl.value || null : null;
    if (!chapter) return toast('Select a chapter');
    if (tab === 'PYQs' && !year) return toast('Enter the PYQ year');
    const base = Date.now() * 1000;
    val('btext').replace(/\r/g, '').split(/\n\s*\n/).filter(b => b.trim()).forEach((block, n) => {
      const q = { q: '', options: [], explanation: '' }; let last = 'q', answer;
      for (const line of block.split('\n').map(l => l.trim()).filter(Boolean)) {
        let m;
        if ((m = line.match(/^Q\s*\d*\s*[:.)]\s*(.*)/i))) { q.q = m[1]; last = 'q'; }
        else if ((m = line.match(/^\(?([A-D])[).]\s*(.*)/i))) { last = 'ABCD'.indexOf(m[1].toUpperCase()); q.options[last] = m[2]; }
        else if ((m = line.match(/^ANS(?:WER)?\s*[:\-]\s*\(?([A-D])\)?\s*$/i))) answer = 'ABCD'.indexOf(m[1].toUpperCase());
        else if ((m = line.match(/^EXP(?:LANATION)?\s*[:\-]\s*(.*)/i))) { q.explanation = m[1]; last = 'explanation'; }
        else if (typeof last === 'number') q.options[last] += ' ' + line;
        else q[last] += (q[last] ? '\n' : '') + line;
      }
      if (!q.q || [0, 1, 2, 3].some(i => !q.options[i]) || answer === undefined) errors.push(`Question ${n + 1} has a format error: ${block.slice(0, 60)}`);
      else items.push({ id: newId('questions'), subject, chapter, year, answer, seq: base + items.length, ...(testId ? { testId } : {}), ...q });
    });
    if (errors.length || !items.length) return $('#berr').textContent = errors.join('\n') || 'Paste questions first';
    if (!await ask(`Add ${items.length} questions?`)) return;
    await write('questions', items);
    toast(items.length + ' questions added');
    if (tab === 'Bulk add') { $('#btext').value = ''; $('#berr').textContent = ''; }
    else { nav.mode = null; nav.subject = subject; nav.chapter = chapter; nav.search = ''; nav.limit = 50; render(); }
  },
  async saveTest() {
    const t = { id: newId('tests'), name: val('tname'), minutes: Math.round(+val('tmin')), published: false };
    if (!t.name || !(t.minutes > 0)) return toast('Name and minutes are required');
    await write('tests', [t]); resetNav(); nav.testId = t.id; render(); toast('Test created. Now add its questions.');
  },
  openTest: id => { resetNav(); nav.testId = id; render(); scrollTo(0, 0); },
  tests: () => { resetNav(); render(); },
  async publish(id) {
    const t = store.tests[id], live = isLive(t);
    if (!live && !testCount(t)) return toast('Add questions before publishing');
    await write('tests', [{ ...t, published: !live }]); render(); toast(live ? 'Test unpublished' : 'Test published');
  },
  async delTest(id) {
    const own = testOwn(id);
    if (!await ask(own.length ? `Delete this test and its ${own.length} questions?` : 'Delete this test?')) return;
    if (own.length) await write('questions', own.map(q => ({ id: q.id, deleted: true })));
    await write('tests', [{ id, deleted: true }]);
    if (nav.testId === id) resetNav();
    render();
  },
  async saveText(col) {
    const base = editingText;
    const t = { ...base, id: base.id || newId(col), subject: val('ksubject'), chapter: val('kchapter'), title: val('ktitle'), body: val('kbody'), seq: base.seq ?? (base.id ? 0 : Date.now() * 1000) };
    if (!t.chapter || !t.title || !t.body) return toast('Chapter, title and text are required');
    await write(col, [t]); editingText = null; nav.subject = t.subject; nav.chapter = t.chapter; nav.search = ''; render(); toast('Saved');
  },
  async delText(key) {
    const [col, id] = key.split(':');
    if (await ask('Delete this item?')) { await write(col, [{ id, deleted: true }]); if (editingText?.id === id) editingText = null; render(); }
  },
  async fix(id) {
    if (!DEMO) await fb.f.updateDoc(fb.f.doc(fb.db, 'reports', id), { status: 'fixed' });
    reports.find(r => r.id === id).status = 'fixed'; render();
  },
  async delReport(id) {
    if (!await ask('Delete this report?')) return;
    if (!DEMO) await fb.f.deleteDoc(fb.f.doc(fb.db, 'reports', id));
    reports = reports.filter(r => r.id !== id); render();
  },
  async logout() { await fb.a.signOut(fb.auth); location.reload(); }
};
const fail = e => { console.error(e); toast(e.code === 'permission-denied' ? 'Permission denied: check your UID in the Firestore rules' : 'Error: ' + (e.code || e.message)); };
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  el.disabled = true;
  try { await actions[el.dataset.act](el.dataset.id); } catch (err) { fail(err); }
  el.disabled = false;
});
document.addEventListener('change', e => {
  if (e.target.dataset.chapters) $('#' + e.target.dataset.chapters).innerHTML = chapterOpts(e.target.value);
});
document.addEventListener('input', e => {
  if (e.target.id === 'csearch') { nav.search = e.target.value; nav.limit = 50; $('#items').innerHTML = itemsHtml(); }
});

/* ---------- start & login ---------- */
async function open() {
  store = await sync(await cached());
  await loadReports();
  render();
}
function login() {
  $('#tabs').innerHTML = '';
  main.innerHTML = `<form class="card" id="login" style="max-width:380px;margin:auto"><b>Admin login</b><label style="margin-top:12px">Email<input id="email" type="email" required autocomplete="username"></label><label>Password<input id="pass" type="password" required autocomplete="current-password"></label><button class="btn">Login</button></form>`;
  $('#login').onsubmit = async e => {
    e.preventDefault();
    try { await fb.a.signInWithEmailAndPassword(fb.auth, val('email'), $('#pass').value); }
    catch (err) { console.error(err); toast('Login failed: ' + err.code); }
  };
}
try {
  if (DEMO) { $('#banner').textContent = 'Demo mode: nothing is saved. Add your Firebase config to go live.'; await open(); }
  else {
    const base = await firebase();
    const a = await import(SDK + 'firebase-auth.js');
    fb = { ...base, a, auth: a.getAuth(base.app) };
    a.onAuthStateChanged(fb.auth, async user => {
      if (!user) return login();
      main.innerHTML = '<p class="muted">Loading…</p>';
      try { await open(); }
      catch (e) { fail(e); main.innerHTML = `<div class="card">Could not load data. Your UID: <b>${esc(user.uid)}</b><br>Paste it into the Firestore rules and publish.<br>${btn('Logout', 'logout')}</div>`; }
    });
  }
} catch (e) { fail(e); main.innerHTML = '<div class="card">Could not load Firebase. Check your internet connection and firebase-config.js.</div>'; }
