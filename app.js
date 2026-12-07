import { DEMO, SUBJECTS, cached, sync, firebase, esc, ask } from './data.js';
import { SHOW_AD_PLACEHOLDER, SUPPORT_EMAIL } from './firebase-config.js';
import { SYLLABUS } from './syllabus.js';

const $ = s => document.querySelector(s);
const view = $('#view'), bar = $('#bar'), sheetBox = $('#sheet');
const save = (k, v) => { try { localStorage.setItem('nc_' + k, JSON.stringify(v)); } catch {} };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('nc_' + k)) ?? d; } catch { return d; } };

let store = { questions: {}, notes: {}, tests: {}, tricks: {} };
let saved = load('saved', []), history_ = load('history', []), name = load('name', 'NEET Aspirant');
let page = { name: 'home' }, quiz = null, tick, subject = 'Biology';
const SECTIONS = ['practice', 'notes', 'tricks', 'pyqs'];

// Test ke apne questions (testId) Practice, PYQs aur chapter counts mein nahi aate
const questions = () => Object.values(store.questions).filter(q => !q.testId);
const savedList = () => saved.map(id => store.questions[id]).filter(Boolean);
const groupBy = (list, key) => list.reduce((o, x) => ((o[x[key]] ||= []).push(x), o), {});
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const day = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function toast(msg) { $('#toast').textContent = msg; clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').textContent = '', 2500); }

function streak() {
  const days = new Set(history_.map(h => h.day));
  const d = new Date();
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(day(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- navigation (Android back button bhi chalega) ---------- */
function go(p, replace) {
  page = p;
  history[replace ? 'replaceState' : 'pushState'](p, '');
  render(); scrollTo(0, 0);
}
const email = () => SUPPORT_EMAIL.includes('@') ? `<b style="user-select:all">${esc(SUPPORT_EMAIL)}</b>` : '<b>Support email coming soon</b>';
addEventListener('popstate', e => {
  if (sheetBox.innerHTML) closeSheet();
  if (quiz && !quiz.done) {
    const target = e.state || { name: 'home' };
    history.pushState(page, '');
    if (!document.querySelector('.ask')) ask('Leave this quiz? Your progress will not be saved.').then(yes => {
      if (!yes || !quiz || quiz.done) return;
      stopQuiz(); go(target, true);
    });
    return;
  }
  page = e.state || { name: 'home' };
  if (page.name === 'quiz' || page.name === 'result') { quiz = null; page = { name: 'home' }; }
  render();
});

/* ---------- event handling ---------- */
const actions = {};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) actions[el.dataset.act](el.dataset.id, el);
  else if (e.target.classList.contains('shade')) closeSheet();
});
const openSheet = html => sheetBox.innerHTML = `<div class="shade"><div class="sheet">${html}</div></div>`;
const closeSheet = () => sheetBox.innerHTML = '';

actions.tab = id => go({ name: id, subject });
actions.subject = id => { subject = id; const inside = SECTIONS.includes(page.name); go({ name: inside ? page.name : 'practice', subject: id }, inside); };
actions.open = id => go({ name: id, subject });
actions.back = () => history.back();

/* ---------- screens ---------- */
const row = (n, title, sub, act, id, cls = '') =>
  `<button class="row ${cls}" data-act="${act}" data-id="${esc(id)}"><span class="num">${n}</span><div><b>${esc(title)}</b><span class="muted">${esc(sub)}</span></div><span class="muted">›</span></button>`;
const none = msg => `<div class="card muted">${msg}</div>`;
const head = title => `<button class="back" data-act="back">‹ Back</button><h1>${title}</h1>`;

const screens = {
  home: () => `
    <div class="brand"><img src="icon-192.png" alt=""><div><b><em>NEET</em> Cracker</b><span class="muted">Biology • Physics • Chemistry</span></div></div>
    <div class="muted">Welcome back,</div><b class="hello">${esc(name)}</b>
    <div class="streak"><span>🔥</span><div><b>${streak()} Day Streak!</b><span class="muted">Keep practising to maintain your streak</span></div></div>
    <h2>Choose Subject</h2>
    <div class="grid">${Object.entries(SUBJECTS).map(([s, v], i) => `<button class="tile ${v.cls} ${i ? '' : 'wide'}" data-act="subject" data-id="${s}"><i>${v.icon}</i><b>${s}</b></button>`).join('')}</div>
    <h2>Study Dashboard</h2>
    <div class="grid">${[['tests', '🧩', 'Mock Test'], ['pyqs', '📚', 'PYQs'], ['saved', '🔖', `Saved MCQs (${savedList().length})`], ['tricks', '💡', 'Tricks', 'pur']]
      .map(([id, i, t, c = '']) => `<button class="tile dash ${c}" data-act="open" data-id="${id}"><i>${i}</i><b>${t}</b></button>`).join('')}</div>`,

  practice: () => chapterScreen('<h1>Practice</h1>', 'MCQs'),
  notes: () => chapterScreen('<h1>Notes</h1>', 'notes'),
  tricks: () => chapterScreen(head('Tricks'), 'tricks'),
  pyqs: () => chapterScreen(head('PYQs'), 'PYQs'),
  note: () => reader('notes', 'No notes for this chapter yet.'),
  trick: () => reader('tricks', 'No tricks for this chapter yet.'),

  tests: () => head('Mock Tests') + (Object.values(store.tests).filter(t => t.published !== false && testQs(t).length).sort((a, b) => natural(a.name, b.name))
    .map((t, i) => row(i + 1, t.name, `${testQs(t).length} questions · ${t.minutes} min`, 'test', t.id, 'che')).join('') || none('No tests yet.')),

  saved: () => {
    const list = savedList();
    return head('Saved MCQs') + (list.length
      ? `<button class="btn" style="margin:0 0 14px" data-act="practiseSaved">⚡ Practise ${list.length} saved</button>` +
        list.map(q => `<div class="card"><div class="muted">${esc(q.subject)} · ${esc(q.chapter)}</div><div>${esc(q.q)}</div><button class="muted" data-act="unsave" data-id="${esc(q.id)}">✕ Remove</button></div>`).join('')
      : none('Tap 🏷️ during a quiz to save a question.'));
  },

  analytics: () => {
    const total = f => history_.reduce((s, h) => s + f(h), 0);
    const per = Object.keys(SUBJECTS).map(s => ({ s, c: total(h => h.subjects[s]?.[0] || 0), a: total(h => h.subjects[s]?.[1] || 0) }));
    const c = total(h => h.correct), a = total(h => h.correct + h.wrong);
    return `<h1>Analytics</h1><div class="stats"><div class="card"><b>${history_.length}</b>Quizzes</div><div class="card"><b>${a}</b>Attempted</div><div class="card"><b>${a ? Math.round(c * 100 / a) : 0}%</b>Accuracy</div></div>
      <h2>Subject wise</h2>${per.map(p => `<div class="card ${SUBJECTS[p.s].cls}"><b>${p.s}</b> <span class="muted">${p.c}/${p.a} correct</span><div class="progress"><div style="width:${p.a ? p.c * 100 / p.a : 0}%;background:var(--c)"></div></div></div>`).join('')}
      <h2>Recent</h2>${history_.slice(-10).reverse().map(h => `<div class="card"><b>${esc(h.title)}</b><div class="muted">${h.day} · ✅ ${h.correct} ❌ ${h.wrong} of ${h.total}</div></div>`).join('') || none('Complete your first quiz.')}`;
  },

  profile: () => {
    const done = history_.reduce((s, h) => s + h.correct + h.wrong, 0);
    return `<h1>Profile</h1><button class="who" data-act="editName"><span>🎓</span><div><b>${esc(name)} <small>✎</small></b><span class="muted">${done} questions attempted</span></div></button>
      ${[['privacy', '🔒', 'Privacy Policy'], ['help', '💬', 'Help & Support'], ['about', 'ℹ️', 'About']].map(([id, i, t]) => `<button class="menu" data-act="open" data-id="${id}"><i>${i}</i><b>${t}</b><span class="muted">›</span></button>`).join('')}`;
  },

  privacy: () => head('Privacy Policy') + `<div class="card doc">
    <p class="muted">Last updated: 29 November 2026</p>
    <h4>No account needed</h4><p>NEET Cracker does not ask students to sign up or log in.</p>
    <h4>Data on your device</h4><p>Your name, practice history, streak and saved questions are stored only on your device. The app also keeps a copy of study content on your device so it can work offline.</p>
    <h4>Data sent to us</h4><p>If you report a question, we receive the question, the reason you chose, your note and the time of the report. Please do not write personal information in the note.</p>
    <h4>Service providers</h4><p>Study content and reports are handled by Google Firebase, and the app is hosted on GitHub Pages. These services may process technical data such as your IP address to deliver the service.</p>
    <h4>Advertising</h4><p>This version does not show real ads. This policy will be updated before ads are added.</p>
    <h4>Your choices</h4><p>You can delete the data stored on your device at any time with the button below. To ask about a report you sent, contact us.</p>
    <h4>Changes and contact</h4><p>Changes to this policy will appear on this page. Contact: ${email()}</p></div>
    <button class="btn alt" data-act="reset">Reset my data</button>`,

  help: () => head('Help & Support') + [
    ['How do I practise?', 'Open Practice, choose a subject and chapter, set the number of questions and tap Start Quiz.'],
    ['How are mock tests marked?', 'Correct answer +4, wrong answer −1, skipped 0. The test is submitted automatically when time ends.'],
    ['How do I save a question?', 'Tap 🏷️ at the top of the quiz. Find it under Saved MCQs on Home.'],
    ['How does the streak grow?', 'Submit at least one quiz every day.'],
    ['What if a question is wrong?', 'Tap Report Question below the question.'],
    ['Not seeing new questions or notes?', 'Turn on the internet and tap Update content below.']
  ].map(([q, a]) => `<div class="card"><b>${q}</b><p class="muted">${a}</p></div>`).join('') + `<button class="btn" data-act="refresh">🔄 Update content</button><div class="card" style="margin-top:10px">Contact: ${email()}</div>`,

  about: () => head('About') + `<div class="card doc" style="text-align:center"><img src="icon-192.png" alt="" width="64" height="64"><h4>NEET Cracker</h4><p class="muted">Version 1.0${DEMO ? ' · Demo' : ''}</p></div>
    <div class="card doc"><p>NEET Cracker helps NEET aspirants practise Biology, Physics and Chemistry with chapter-wise MCQs, previous year questions, mock tests, notes and tricks.</p>
    <h4>Disclaimer</h4><p>This is an independent study app. It is not affiliated with or endorsed by NTA, NCERT or any government body. Chapter names follow NCERT textbooks. Please check important information with official sources.</p></div>`,

  quiz: () => {
    const x = quiz.list[quiz.i], s = SUBJECTS[x.subject], picked = quiz.ans[quiz.i];
    const reveal = !quiz.test && picked != null;
    return `<div class="qhead"><button data-act="back">✕</button><div><b>${quiz.i + 1}/${quiz.list.length}</b><br><span class="timer" id="timer"></span></div><button data-act="bookmark" aria-label="Save">${saved.includes(x.id) ? '🔖' : '🏷️'}</button></div>
      <div class="progress"><div style="width:${(quiz.i + 1) * 100 / quiz.list.length}%"></div></div>
      <span class="tag ${s.cls}">${esc(x.subject)}</span>
      <div class="card"><div class="muted">${esc(x.chapter)}${x.year ? ' · NEET ' + esc(x.year) : ''}</div><div class="qtext">${esc(x.q)}</div></div>
      ${x.options.map((o, k) => option(o, k, reveal ? (k === x.answer ? 'ok' : k === picked ? 'no' : '') : k === picked ? 'sel' : '')).join('')}
      ${reveal && x.explanation ? `<div class="card">💡 ${esc(x.explanation)}</div>` : ''}
      <button class="report" data-act="report">⚠️ Report Question</button>`;
  },

  result: () => {
    const r = quiz.result;
    return `<h1>Result</h1><div class="card" style="text-align:center"><div class="big">${quiz.test ? r.score + ' / ' + r.total * 4 : r.correct + ' / ' + r.total}</div><div class="muted">${esc(quiz.title)} · ${clock(r.seconds)}</div></div>
      <div class="stats"><div class="card"><b>${r.correct}</b>Correct</div><div class="card"><b>${r.wrong}</b>Wrong</div><div class="card"><b>${r.total - r.correct - r.wrong}</b>Skipped</div></div>
      <button class="btn" data-act="home">Go Home</button><h2>Solutions</h2>
      ${quiz.list.map((x, i) => `<div class="card"><b>Q${i + 1}. ${esc(x.q)}</b></div>${x.options.map((o, k) => option(o, k, k === x.answer ? 'ok' : k === quiz.ans[i] ? 'no' : '', true)).join('')}${x.explanation ? `<p class="muted" style="margin-bottom:18px">💡 ${esc(x.explanation)}</p>` : ''}`).join('')}`;
  }
};
/* ---------- subject > chapter (Practice, Notes, Tricks, PYQs sab same) ---------- */
function itemsFor(kind, sub, chapter) {
  const list = kind === 'notes' ? Object.values(store.notes) : kind === 'tricks' ? Object.values(store.tricks) : questions().filter(q => kind !== 'PYQs' || q.year);
  return list.filter(x => x.subject === sub && (chapter === undefined || (x.chapter || 'General') === chapter));
}
function chapterScreen(title, kind) {
  const sub = page.subject || subject, s = SUBJECTS[sub];
  const count = groupBy(itemsFor(kind, sub).map(x => ({ c: x.chapter || 'General' })), 'c');
  const listed = Object.values(SYLLABUS[sub]).flat();
  const groups = Object.entries(SYLLABUS[sub]);
  const extra = Object.keys(count).filter(c => !listed.includes(c)).sort(natural);
  if (extra.length) groups.push(['Other', extra]);
  let n = 0;
  return `${title}
    <div class="tabs">${Object.entries(SUBJECTS).map(([k, v]) => `<button class="tab ${v.cls} ${k === sub ? 'on' : ''}" data-act="subject" data-id="${k}">${v.icon} ${k}</button>`).join('')}</div>
    <h2>${s.icon} ${sub} Chapters</h2>
    ${groups.map(([g, chapters]) => `<div class="group">${g}</div>` + chapters.map(c => {
      const total = count[c]?.length || 0;
      return row(++n, c, total ? `${total} ${total === 1 ? kind.replace(/s$/, '') : kind}` : 'Coming soon', 'chapter', c, s.cls + (total ? '' : ' empty'));
    }).join('')).join('')}`;
}
function reader(kind, msg) {
  const list = itemsFor(kind, page.subject, page.chapter);
  return `<button class="back" data-act="back">‹ Back</button><span class="tag ${SUBJECTS[page.subject].cls}">${page.subject}</span><h1>${esc(page.chapter)}</h1>
    ${list.map(x => `<article class="card doc"><h4>${esc(x.title)}</h4>${format(x.body)}</article>`).join('') || none(msg)}`;
}
// "# " heading, "- " bullet, **bold**
const format = text => String(text ?? '').split('\n').map(line => {
  const h = esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  if (h.startsWith('# ')) return `<h5>${h.slice(2)}</h5>`;
  if (h.startsWith('- ')) return `<p class="li">${h.slice(2)}</p>`;
  return h.trim() ? `<p>${h}</p>` : '<br>';
}).join('');

const option = (text, k, cls, fixed) => `<${fixed ? 'div' : 'button data-act="pick" data-id="' + k + '"'} class="opt ${cls}"><b>${'ABCD'[k]}</b><span>${esc(text)}</span></${fixed ? 'div' : 'button'}>`;

function render() {
  if (page.subject) subject = page.subject;
  view.innerHTML = screens[page.name]();
  background(page.name === 'home');
  const ad = SHOW_AD_PLACEHOLDER ? '<div class="ad">Ad banner · 320×50</div>' : '';
  if (page.name === 'quiz') {
    const last = quiz.i === quiz.list.length - 1;
    bar.innerHTML = `${ad}<div class="qnav"><button data-act="move" data-id="-1" ${quiz.i ? '' : 'disabled'}>‹</button><button class="pal" data-act="palette">▦ Palette</button><button class="next ${last ? 'finish' : ''}" data-act="${last ? 'submit' : 'move'}" data-id="1">${last ? 'Submit' : '›'}</button></div>`;
    drawTimer();
  } else if (page.name === 'result') bar.innerHTML = '';
  else {
    const tab = { practice: 'practice', notes: 'notes', note: 'notes', analytics: 'analytics', profile: 'profile', privacy: 'profile', help: 'profile', about: 'profile' }[page.name] || 'home';
    bar.innerHTML = ad + '<nav>' + [['home', '🏠', 'Home'], ['practice', '📖', 'Practice'], ['notes', '📝', 'Notes'], ['analytics', '📊', 'Analytics'], ['profile', '👤', 'Profile']]
      .map(([id, i, t]) => `<button class="${id === tab ? 'on' : ''}" data-act="tab" data-id="${id}"><i>${i}</i>${t}</button>`).join('') + '</nav>';
  }
}

/* ---------- quiz ---------- */
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const testQs = t => {
  const order = Object.keys(SUBJECTS);
  const own = Object.values(store.questions).filter(q => q.testId === t.id)
    .sort((a, b) => order.indexOf(a.subject) - order.indexOf(b.subject) || (a.seq || 0) - (b.seq || 0));
  const old = (t.questionIds || []).map(id => store.questions[id]).filter(q => q && q.testId !== t.id);
  return [...old, ...own];
};

function start(title, list, minutes) {
  if (!list.length) return toast('No questions here yet');
  closeSheet();
  quiz = { title, list, i: 0, ans: [], test: !!minutes, limit: minutes * 60 || 0, began: Date.now() };
  go({ name: 'quiz' });
  clearInterval(tick); tick = setInterval(drawTimer, 500);
}
const elapsed = () => Math.floor((Date.now() - quiz.began) / 1000);
function drawTimer() {
  if (!quiz || quiz.done) return;
  const left = quiz.limit - elapsed();
  if (quiz.test && left <= 0) return finish();
  const t = $('#timer');
  if (t) { t.textContent = clock(quiz.test ? left : elapsed()); t.classList.toggle('low', quiz.test && left <= 60); }
}
function stopQuiz() { clearInterval(tick); quiz = null; }
function finish() {
  clearInterval(tick); closeSheet(); document.querySelector('.ask')?.remove(); quiz.done = true;
  const r = { correct: 0, wrong: 0, total: quiz.list.length, seconds: quiz.test ? Math.min(elapsed(), quiz.limit) : elapsed() }, subjects = {};
  quiz.list.forEach((x, i) => {
    if (quiz.ans[i] == null) return;
    const s = subjects[x.subject] ||= [0, 0], ok = quiz.ans[i] === x.answer;
    s[1]++; if (ok) { s[0]++; r.correct++; } else r.wrong++;
  });
  r.score = r.correct * 4 - r.wrong;
  quiz.result = r;
  if (r.correct + r.wrong) { history_ = [...history_, { day: day(), title: quiz.title, ...r, subjects }].slice(-500); save('history', history_); }
  go({ name: 'result' }, true);
}

actions.chapter = id => {
  const sec = page.name, sub = page.subject || subject;
  const kind = { practice: 'MCQs', pyqs: 'PYQs', notes: 'notes', tricks: 'tricks' }[sec];
  const list = itemsFor(kind, sub, id);
  if (!list.length) return toast('Content for this chapter is coming soon');
  if (sec === 'notes' || sec === 'tricks') return go({ name: sec.slice(0, -1), subject: sub, chapter: id });
  openSheet(`<div class="muted">CHAPTER</div><h3>${esc(id)}</h3><div class="muted">${list.length} questions available</div>
    <p style="margin-top:10px">Questions: <span class="big" id="count">${list.length}</span> <span class="muted">/ ${list.length}</span></p>
    <input type="range" id="range" min="1" max="${list.length}" value="${list.length}"><button class="btn" data-act="startChapter" data-id="${esc(id)}">⚡ Start Quiz · <span id="count2">${list.length}</span> Questions</button>`);
  $('#range').oninput = e => $('#count').textContent = $('#count2').textContent = e.target.value;
};
actions.startChapter = id => {
  const pyq = page.name === 'pyqs';
  const list = itemsFor(pyq ? 'PYQs' : 'MCQs', page.subject || subject, id);
  start(id, (pyq ? [...list].sort((a, b) => b.year - a.year) : shuffle(list)).slice(0, +$('#range').value));
};
actions.test = id => {
  const t = store.tests[id];
  openSheet(`<div class="muted">MOCK TEST</div><h3>${esc(t.name)}</h3><div class="card" style="margin-top:14px">⏱️ &nbsp;${esc(t.minutes)} minutes</div><div class="card">📝 &nbsp;${testQs(t).length} questions · +4 correct, −1 wrong</div><div class="muted">Answers are shown after you submit.</div><button class="btn" data-act="startTest" data-id="${esc(id)}">Start Test</button>`);
};
actions.startTest = id => start(store.tests[id].name, testQs(store.tests[id]), store.tests[id].minutes);
actions.practiseSaved = () => start('Saved MCQs', shuffle(savedList()));
actions.pick = k => {
  if (!quiz.test && quiz.ans[quiz.i] != null) return;
  quiz.ans[quiz.i] = quiz.test && quiz.ans[quiz.i] === +k ? null : +k;
  render();
};
actions.move = d => { quiz.i += +d; render(); scrollTo(0, 0); };
actions.palette = () => openSheet(`<h3>Question Palette</h3><div class="palette">${quiz.list.map((_, i) => `<button class="${quiz.ans[i] != null ? 'done' : ''} ${i === quiz.i ? 'cur' : ''}" data-act="jump" data-id="${i}">${i + 1}</button>`).join('')}</div><button class="btn" data-act="submit">Submit</button>`);
actions.jump = i => { quiz.i = +i; closeSheet(); render(); };
actions.submit = async () => {
  const left = quiz.list.filter((_, i) => quiz.ans[i] == null).length;
  if (!left || await ask(`${left} ${left === 1 ? 'question is' : 'questions are'} unanswered. Submit anyway?`) && quiz && !quiz.done) finish();
};
actions.home = () => { quiz = null; go({ name: 'home' }); };
function toggleSaved(id) { saved = saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id]; save('saved', saved); }
actions.bookmark = () => { toggleSaved(quiz.list[quiz.i].id); render(); };
actions.unsave = id => { toggleSaved(id); render(); };

actions.report = () => openSheet(`<h3>Report Question</h3><input type="text" id="rnote" maxlength="500" placeholder="What is wrong? (optional)">
  ${['Wrong answer', 'Typo', 'Unclear question', 'Other'].map(r => `<button class="btn alt" data-act="sendReport" data-id="${r}">${r}</button>`).join('')}`);
actions.sendReport = async reason => {
  const x = quiz.list[quiz.i], note = $('#rnote').value.trim();
  closeSheet();
  if (DEMO) return toast('Demo mode: report not saved');
  if (!navigator.onLine) return toast('Turn on the internet and send again');
  try {
    const { f, db } = await firebase();
    await f.addDoc(f.collection(db, 'reports'), { questionId: x.id, questionText: x.q.slice(0, 1000), reason, note, status: 'open', createdAt: f.serverTimestamp() });
    toast('Report sent, thank you!');
  } catch (e) { console.error(e); toast('Could not send the report'); }
};

/* ---------- profile ---------- */
actions.editName = () => openSheet(`<h3>Your name</h3><input type="text" id="pname" maxlength="30" value="${esc(name)}"><button class="btn" data-act="saveName">Save</button>`);
actions.saveName = () => { name = $('#pname').value.trim() || 'NEET Aspirant'; save('name', name); closeSheet(); render(); };
actions.reset = async () => {
  if (!await ask('Delete your streak, history, saved questions and name?')) return;
  try { ['saved', 'history', 'notes', 'name'].forEach(k => localStorage.removeItem('nc_' + k)); } catch {}
  saved = []; history_ = []; name = 'NEET Aspirant';
  go({ name: 'home' });
};

/* ---------- home ka halka background animation ---------- */
const sky = document.createElement('canvas');
sky.id = 'sky'; sky.setAttribute('aria-hidden', 'true'); document.body.prepend(sky);
const dots = Array.from({ length: 28 }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00025, vy: (Math.random() - .5) * .00025 }));
let frame = 0, active = false;
function draw(time) {
  const w = innerWidth, h = innerHeight, c = sky.getContext('2d');
  if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; }
  c.clearRect(0, 0, w, h);
  dots.forEach((d, i) => {
    d.x = (d.x + d.vx + 1) % 1; d.y = (d.y + d.vy + 1) % 1;
    for (const e of dots.slice(i + 1)) {
      const dist = Math.hypot((d.x - e.x) * w, (d.y - e.y) * h);
      if (dist < 110) { c.strokeStyle = `rgba(28,196,240,${.16 * (1 - dist / 110)})`; c.beginPath(); c.moveTo(d.x * w, d.y * h); c.lineTo(e.x * w, e.y * h); c.stroke(); }
    }
    c.fillStyle = `rgba(${i % 3 ? '28,196,240' : '255,106,34'},${.28 + .15 * Math.sin(time / 1400 + i)})`;
    c.beginPath(); c.arc(d.x * w, d.y * h, 1.4, 0, 7); c.fill();
  });
  if (active && !matchMedia('(prefers-reduced-motion: reduce)').matches) frame = requestAnimationFrame(draw);
}
function background(on) {
  sky.hidden = !on;
  if (on === active) return;
  active = on; cancelAnimationFrame(frame);
  if (on) frame = requestAnimationFrame(draw);
}

async function refresh(manual) {
  try {
    store = await sync(store);
    if (!['quiz', 'result'].includes(page.name) && !sheetBox.innerHTML) render();
    if (manual) toast(navigator.onLine ? 'Content updated' : 'No internet connection');
  } catch (e) { console.error(e); toast('Could not update. Check your internet connection.'); }
}
actions.refresh = () => refresh(true);

store = await cached();
history.replaceState(page, '');
render();
refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
