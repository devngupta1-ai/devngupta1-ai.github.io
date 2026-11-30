import { DEMO, SDK, SUBJECTS, cached, sync, firebase, esc, ask } from '../data.js';
import { SYLLABUS } from '../syllabus.js';

const $ = s => document.querySelector(s);
const main = $('#main');
let store, reports = [], tab = 'Reports', editing = null, filter = { subject: '', text: '' }, editingText = null, fb;

function toast(m) { $('#toast').textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').textContent = '', 4000); }
const val = id => $('#' + id).value.trim();
const opts = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const subjectOpts = sel => opts(Object.keys(SUBJECTS).map(s => [s, s]), sel);
const btn = (text, act, id = '', cls = '') => `<button class="act ${cls}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
const questions = () => Object.values(store.questions);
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

/* ---------- views ---------- */
function questionForm(q) {
  return `<div class="card"><b>${q.id ? 'Edit question' : 'Add question'}</b>
    <div class="cols" style="margin-top:12px">${picker('f', q.subject, q.chapter)}
    <label>PYQ year (blank if not a PYQ)<input id="fyear" type="number" value="${esc(q.year)}"></label></div>
    <label>Question<textarea id="fq" rows="3">${esc(q.q)}</textarea></label>
    <div class="cols">${[0, 1, 2, 3].map(i => `<label>Option ${'ABCD'[i]}<input id="fo${i}" value="${esc(q.options?.[i])}"></label>`).join('')}</div>
    <label>Correct answer<select id="fanswer">${opts([['', 'Select'], [0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']], q.answer ?? '')}</select></label>
    <label>Explanation (optional)<textarea id="fexp" rows="2">${esc(q.explanation)}</textarea></label>
    ${btn('Save', 'saveQ', q.id || '', 'main')}${btn('Cancel', 'cancel')}</div>`;
}

const views = {
  Reports: () => reports.map(r => `<div class="card"><span class="pill ${r.status === 'fixed' ? 'fixed' : ''}">${r.status === 'fixed' ? 'Fixed' : 'Open'}</span><br><b>${esc(r.questionText)}</b>
    <div class="muted">${esc(r.reason)}${r.note ? ' · ' + esc(r.note) : ''}</div>${btn('Edit question', 'edit', r.questionId)}${r.status === 'fixed' ? '' : btn('Mark fixed', 'fix', r.id)}${btn('Delete', 'delReport', r.id, 'del')}</div>`).join('') || '<div class="card muted">No reports.</div>',

  Questions: () => `${btn('+ Add question', 'edit', '', 'main')}<div class="cols" style="margin-top:14px"><label>Subject<select id="filterS">${opts([['', 'All'], ...Object.keys(SUBJECTS).map(s => [s, s])], filter.subject)}</select></label><label>Search<input id="filterT" value="${esc(filter.text)}" placeholder="Question or chapter"></label></div><div id="qlist">${qList()}</div>`,

  'Bulk add': () => `<div class="card"><div class="cols">${picker('b')}<label>PYQ year (optional)<input id="byear" type="number"></label></div>
    <label>Paste questions (leave one blank line between questions)<textarea id="btext" rows="14" placeholder="Q: How many chromosomes does a human gamete have?&#10;A) 46&#10;B) 23&#10;C) 92&#10;D) 22&#10;ANS: B&#10;EXP: Gametes are haploid."></textarea></label>${btn('Check and add', 'bulk', '', 'main')}<div id="berr" style="color:var(--red);margin-top:12px;white-space:pre-wrap"></div></div>`,

  Notes: () => textView('notes', 'Note'),

  Tests: () => `<div class="card"><b>New test</b><div class="cols" style="margin-top:12px"><label>Name<input id="tname" placeholder="Test 3"></label><label>Minutes<input id="tmin" type="number" min="1"></label></div>
    <label class="check"><input type="checkbox" id="tall">Select all visible questions</label><label>Chapter filter<input id="tfilter" placeholder="Search"></label>
    <div class="list">${questions().map(q => `<label class="check" data-text="${esc((q.subject + ' ' + q.chapter + ' ' + q.q).toLowerCase())}"><input type="checkbox" class="tq" value="${esc(q.id)}"><span>${esc(q.q)} <span class="muted">(${esc(q.chapter)})</span></span></label>`).join('')}</div>
    <div class="muted" id="tcount">0 selected</div>${btn('Create test', 'saveTest', '', 'main')}</div>
    ${Object.values(store.tests).map(t => `<div class="card"><b>${esc(t.name)}</b><div class="muted">${t.questionIds.filter(i => store.questions[i]).length} questions · ${esc(t.minutes)} min</div>${btn('Delete', 'delTest', t.id, 'del')}</div>`).join('')}`,

  PYQs: () => `<p class="muted" style="margin-bottom:12px">To add a PYQ, fill in the year on the question (or in Bulk add).</p>${btn('+ Add PYQ', 'edit', '', 'main')}<div style="margin-top:14px">${questions().filter(q => q.year).sort((a, b) => b.year - a.year).map(qCard).join('') || '<div class="card muted">No PYQs yet.</div>'}</div>`,

  Tricks: () => textView('tricks', 'Trick')
};
function textView(col, label) {
  const x = editingText || {};
  return `<div class="card"><b>${x.id ? 'Edit' : 'Add'} ${label.toLowerCase()}</b><div class="cols" style="margin-top:12px">${picker('k', x.subject, x.chapter)}<label>Title<input id="ktitle" value="${esc(x.title)}"></label></div>
    <label>${label} (# heading, - point, **bold**)<textarea id="kbody" rows="10">${esc(x.body)}</textarea></label>${btn('Save', 'saveText', col, 'main')}${x.id ? btn('Cancel', 'cancel') : ''}</div>
    ${Object.values(store[col]).sort((a, b) => (a.subject + a.chapter).localeCompare(b.subject + b.chapter)).map(t => `<div class="card"><div class="muted">${esc(t.subject)} · ${esc(t.chapter)}</div><b>${esc(t.title)}</b><p style="white-space:pre-wrap">${esc(t.body)}</p>${btn('Edit', 'editText', col + ':' + t.id)}${btn('Delete', 'delText', col + ':' + t.id, 'del')}</div>`).join('')}`;
}
const qCard = q => `<div class="card"><div class="muted">${esc(q.subject)} · ${esc(q.chapter)}${q.year ? ' · NEET ' + esc(q.year) : ''}</div><b>${esc(q.q)}</b><div class="muted">Answer: ${'ABCD'[q.answer]}) ${esc(q.options[q.answer])}</div>${btn('Edit', 'edit', q.id)}${btn('Delete', 'delQ', q.id, 'del')}</div>`;
function qList() {
  const t = filter.text.toLowerCase();
  const list = questions().filter(q => (!filter.subject || q.subject === filter.subject) && (q.q + ' ' + q.chapter).toLowerCase().includes(t));
  return `<p class="muted" style="margin-bottom:10px">${list.length} questions${list.length > 100 ? ' (showing the first 100, use search)' : ''}</p>` + list.slice(0, 100).map(qCard).join('');
}

function render() {
  const open = reports.filter(r => r.status !== 'fixed').length;
  $('#tabs').innerHTML = Object.keys(views).map(t => `<button class="tab ${t === tab ? 'on' : ''}" data-act="tab" data-id="${t}">${t}${t === 'Reports' ? ` (${open})` : ''}</button>`).join('') + (DEMO ? '' : '<button class="tab" data-act="logout">Logout</button>');
  main.innerHTML = editing ? questionForm(editing) : views[tab]();
}

/* ---------- actions ---------- */
const actions = {
  tab: t => { tab = t; editing = editingText = null; render(); },
  cancel: () => { editing = editingText = null; render(); },
  editText: key => { const [col, id] = key.split(':'); editingText = store[col][id]; render(); scrollTo(0, 0); },
  edit: id => {
    if (id && !store.questions[id]) return toast('This question has been deleted');
    editing = id ? store.questions[id] : { subject: 'Biology' }; render(); scrollTo(0, 0);
  },
  async saveQ(id) {
    const q = { id: id || newId('questions'), subject: val('fsubject'), chapter: val('fchapter'), q: val('fq'), options: [0, 1, 2, 3].map(i => val('fo' + i)), answer: val('fanswer') === '' ? null : +val('fanswer'), explanation: val('fexp'), year: +val('fyear') || null };
    if (!q.chapter || !q.q || q.options.some(o => !o) || q.answer === null) return toast('Chapter, question, 4 options and answer are required');
    await write('questions', [q]); editing = null; render(); toast('Saved');
  },
  async delQ(id) { if (await ask('Delete this question?')) { await write('questions', [{ id, deleted: true }]); render(); } },
  async bulk() {
    const chapter = val('bchapter'), items = [], errors = [];
    if (!chapter) return toast('Select a chapter');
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
      else items.push({ id: newId('questions'), subject: val('bsubject'), chapter, year: +val('byear') || null, answer, ...q });
    });
    if (errors.length || !items.length) return $('#berr').textContent = errors.join('\n') || 'Paste questions first';
    if (!await ask(`Add ${items.length} questions?`)) return;
    await write('questions', items); $('#btext').value = ''; $('#berr').textContent = ''; toast(items.length + ' questions added');
  },
  async saveTest() {
    const t = { id: newId('tests'), name: val('tname'), minutes: Math.round(+val('tmin')), questionIds: [...document.querySelectorAll('.tq:checked')].map(c => c.value) };
    if (!t.name || !(t.minutes > 0) || !t.questionIds.length) return toast('Name, minutes and questions are required');
    await write('tests', [t]); render(); toast('Test created');
  },
  async delTest(id) { if (await ask('Delete this test?')) { await write('tests', [{ id, deleted: true }]); render(); } },
  async saveText(col) {
    const t = { id: editingText?.id || newId(col), subject: val('ksubject'), chapter: val('kchapter'), title: val('ktitle'), body: val('kbody') };
    if (!t.chapter || !t.title || !t.body) return toast('Chapter, title and text are required');
    await write(col, [t]); editingText = null; render(); toast('Saved');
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
  if (e.target.id === 'filterS' || e.target.id === 'filterT') { filter = { subject: $('#filterS').value, text: $('#filterT').value }; $('#qlist').innerHTML = qList(); }
  if (e.target.id === 'tfilter') document.querySelectorAll('[data-text]').forEach(l => l.style.display = l.dataset.text.includes(e.target.value.toLowerCase()) ? '' : 'none');
  if (e.target.id === 'tall') document.querySelectorAll('[data-text]').forEach(l => { if (l.style.display !== 'none') l.querySelector('input').checked = e.target.checked; });
  if ($('#tcount')) $('#tcount').textContent = document.querySelectorAll('.tq:checked').length + ' selected';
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
