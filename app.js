import { DEMO, SUBJECTS, cached, sync, firebase, esc, ask } from './data.js';
import { SHOW_AD_PLACEHOLDER, SUPPORT_EMAIL } from './firebase-config.js';
import { SYLLABUS } from './syllabus.js';

const $ = s => document.querySelector(s);
const view = $('#view'), bar = $('#bar'), sheetBox = $('#sheet');
const save = (k, v) => { try { localStorage.setItem('nc_' + k, JSON.stringify(v)); } catch {} };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('nc_' + k)) ?? d; } catch { return d; } };

let store = { questions: {}, notes: {}, tests: {}, tricks: {} };
let saved = load('saved', []), history_ = load('history', []), name = load('name', 'NEET Aspirant'), setProg = load('sets', {});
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
      .map(([id, i, t, c = '']) => `<button class="tile dash ${c}" data-act="open" data-id="${id}"><i>${i}</i><b>${t}</b></button>`).join('')}</div>
    <div class="grid" style="margin-top:8px"><button class="tile onel wide phy" data-act="open" data-id="notes"><i>⚡</i><div><b>One-liner Notes</b><span class="muted">Crisp NCERT lines, formulas and exceptions.<br>Quick chapter-wise revision, anytime.</span></div></button></div>`,

  practice: () => chapterScreen('<h1>Practice</h1>', 'MCQs'),
  notes: () => chapterScreen(head('One-liner Notes'), 'notes'),
  sets: () => {
    const sub = page.subject || subject, ch = page.chapter, cls = SUBJECTS[sub].cls, sets = setsOf(sub, ch);
    return `${head(esc(ch))}<div class="muted" style="margin:-4px 0 10px">${sets.reduce((n, x) => n + x.length, 0)} questions · ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}</div>`
      + (sets.map((qs, i) => {
        const p = setProg[setKey(sub, ch, i + 1)], pct = p ? Math.round(p.correct / p.total * 100) : 0;
        return `<button class="set ${cls}" data-act="set" data-id="${i + 1}"><div class="sinfo"><span class="spill">${qs.length} Questions</span><b>Set ${i + 1}</b><div class="sfoot"><span class="muted">${p ? `${p.correct}/${p.total} correct` : 'Not Attempted'}</span><span class="go">${p ? 'Practice Again' : 'Practice Now'} ›</span></div></div><div class="ring ${p ? 'done' : ''}" style="--p:${pct}"><b>${pct}%</b><em>${p ? 'DONE' : 'NEW'}</em></div></button>`;
      }).join('') || none('Content for this chapter is coming soon'));
  },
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
      <button class="menu" data-act="sound"><i>${soundOn ? '🔊' : '🔇'}</i><b>Sound effects</b><span class="muted">${soundOn ? 'On' : 'Off'}</span></button>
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
    const reveal = !quiz.test && picked != null, dir = quiz.dir || 0;
    quiz.dir = 0;
    return `<div class="qhead"><button data-act="back">✕</button><div><b>${quiz.i + 1}/${quiz.list.length}</b><br><span class="timer" id="timer"></span></div><button data-act="bookmark" aria-label="Save">${saved.includes(x.id) ? '🔖' : '🏷️'}</button></div>
      <div class="progress"><div style="width:${(quiz.i + 1) * 100 / quiz.list.length}%"></div></div>
      <div class="slide ${dir > 0 ? 'fromR' : dir < 0 ? 'fromL' : ''}" id="slide"><span class="tag ${s.cls}">${esc(x.subject)}</span>
      <div class="card"><div class="muted">${esc(x.chapter || 'Mock test')}${x.year ? ' · NEET ' + esc(x.year) : ''}</div><div class="qtext">${esc(x.q)}</div></div>
      ${x.options.map((o, k) => option(o, k, reveal ? (k === x.answer ? 'ok' : k === picked ? 'no' : '') : k === picked ? 'sel' : '')).join('')}
      ${reveal && x.explanation ? `<div class="card">💡 ${esc(x.explanation)}</div>` : ''}
      <button class="report" data-act="report">⚠️ Report Question</button></div>`;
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
  background(sceneFor());
  view.style.touchAction = page.name === 'quiz' ? 'pan-y' : '';
  const ad = SHOW_AD_PLACEHOLDER ? '<div class="ad">Ad banner · 320×50</div>' : '';
  if (page.name === 'quiz') {
    const last = quiz.i === quiz.list.length - 1;
    bar.innerHTML = `${ad}<div class="qnav"><button data-act="move" data-id="-1" ${quiz.i ? '' : 'disabled'}>‹</button><button class="pal" data-act="palette">▦ Palette</button><button class="next ${last ? 'finish' : ''}" data-act="${last ? 'submit' : 'move'}" data-id="1">${last ? 'Submit' : '›'}</button></div>`;
    drawTimer();
  } else if (page.name === 'result') bar.innerHTML = '';
  else {
    const tab = { practice: 'practice', sets: 'practice', analytics: 'analytics', profile: 'profile', privacy: 'profile', help: 'profile', about: 'profile' }[page.name] || 'home';
    bar.innerHTML = ad + '<nav>' + [['home', '🏠', 'Home'], ['practice', '📖', 'Practice'], ['analytics', '📊', 'Analytics'], ['profile', '👤', 'Profile']]
      .map(([id, i, t]) => `<button class="${id === tab ? 'on' : ''}" data-act="tab" data-id="${id}"><i>${i}</i>${t}</button>`).join('') + '</nav>';
  }
}

/* ---------- sound effects (Web Audio, koi file nahi chahiye) ---------- */
let soundOn = load('sound', true), audio;
function beep(kind) {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t0 = audio.currentTime;
    const tone = (f, at, dur, type, vol) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + .015);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
      o.connect(g).connect(audio.destination); o.start(t0 + at); o.stop(t0 + at + dur + .03);
    };
    if (kind === 'ok') { tone(880, 0, .16, 'sine', .22); tone(1319, .08, .34, 'sine', .2); }
    else if (kind === 'no') { tone(220, 0, .15, 'square', .06); tone(165, .12, .3, 'square', .06); }
    else tone(640, 0, .05, 'sine', .05);
  } catch {}
}
actions.sound = () => { soundOn = !soundOn; save('sound', soundOn); if (soundOn) beep('ok'); render(); };

/* ---------- quiz: left/right swipe se next / previous ---------- */
let drag = null;
const canSwipe = () => page.name === 'quiz' && quiz && !quiz.done && !sheetBox.innerHTML && !document.querySelector('.ask');
const settle = el => { if (el) { el.style.transition = 'transform .2s, opacity .2s'; el.style.transform = ''; el.style.opacity = ''; } };
view.addEventListener('touchstart', e => {
  drag = canSwipe() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false } : null;
}, { passive: true });
view.addEventListener('touchmove', e => {
  if (!drag) return;
  const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
  if (!drag.on) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) drag.on = true; else return; }
  const el = $('#slide');
  if (el) { el.style.transition = 'none'; el.style.transform = `translateX(${dx * .45}px)`; el.style.opacity = 1 - Math.min(Math.abs(dx) / 450, .4); }
}, { passive: true });
view.addEventListener('touchend', e => {
  const d = drag; drag = null;
  if (!d || !d.on || !quiz) return;
  const dx = e.changedTouches[0].clientX - d.x, dir = dx < -70 ? 1 : dx > 70 ? -1 : 0, to = quiz.i + dir;
  if (dir && to >= 0 && to < quiz.list.length) actions.move(dir); else settle($('#slide'));
}, { passive: true });
view.addEventListener('touchcancel', () => { if (drag?.on) settle($('#slide')); drag = null; }, { passive: true });
document.addEventListener('keydown', e => { if (canSwipe() && !/INPUT|TEXTAREA/.test(e.target.tagName) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) actions.move(e.key === 'ArrowRight' ? 1 : -1); });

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
  if (r.correct + r.wrong) {
    history_ = [...history_, { day: day(), title: quiz.title, ...r, subjects }].slice(-500); save('history', history_);
    if (quiz.setKey) { setProg[quiz.setKey] = { correct: r.correct, total: quiz.list.length }; save('sets', setProg); }
  }
  go({ name: 'result' }, true);
}

actions.chapter = id => {
  const sec = page.name, sub = page.subject || subject;
  const kind = { practice: 'MCQs', pyqs: 'PYQs', notes: 'notes', tricks: 'tricks' }[sec];
  const list = itemsFor(kind, sub, id);
  if (!list.length) return toast('Content for this chapter is coming soon');
  if (sec === 'notes' || sec === 'tricks') return go({ name: sec.slice(0, -1), subject: sub, chapter: id });
  if (sec === 'practice') return go({ name: 'sets', subject: sub, chapter: id });
  openSheet(`<div class="muted">CHAPTER</div><h3>${esc(id)}</h3><div class="muted">${list.length} questions available</div>
    <p style="margin-top:10px">Questions: <span class="big" id="count">${list.length}</span> <span class="muted">/ ${list.length}</span></p>
    <input type="range" id="range" min="1" max="${list.length}" value="${list.length}"><button class="btn" data-act="startChapter" data-id="${esc(id)}">⚡ Start Quiz · <span id="count2">${list.length}</span> Questions</button>`);
  $('#range').oninput = e => $('#count').textContent = $('#count2').textContent = e.target.value;
};
/* ---------- Practice sets: har chapter ke questions automatic 20-20 ke sets mein ---------- */
const SET_SIZE = 20;
const setKey = (sub, ch, n) => `${sub}|${ch}|${n}`;
function setsOf(sub, ch) {
  const list = itemsFor('MCQs', sub, ch).sort((a, b) => (a.seq || 0) - (b.seq || 0) || String(a.id).localeCompare(String(b.id)));
  return Array.from({ length: Math.ceil(list.length / SET_SIZE) }, (_, i) => list.slice(i * SET_SIZE, (i + 1) * SET_SIZE));
}
actions.set = n => {
  const sub = page.subject || subject, ch = page.chapter, qs = setsOf(sub, ch)[n - 1];
  if (!qs) return;
  start(`${ch} · Set ${n}`, qs);
  quiz.setKey = setKey(sub, ch, n);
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
  // Practice mein sahi/galat ki awaaz. Test mein answer nahi batate, sirf halka tick.
  beep(quiz.test ? 'tap' : +k === quiz.list[quiz.i].answer ? 'ok' : 'no');
  render();
};
actions.move = d => {
  const to = quiz.i + +d;
  if (to < 0 || to >= quiz.list.length) return;
  quiz.dir = +d; quiz.i = to; render(); scrollTo(0, 0);
};
actions.palette = () => openSheet(`<h3>Question Palette</h3><div class="palette">${quiz.list.map((_, i) => `<button class="${quiz.ans[i] != null ? 'done' : ''} ${i === quiz.i ? 'cur' : ''}" data-act="jump" data-id="${i}">${i + 1}</button>`).join('')}</div><button class="btn" data-act="submit">Submit</button>`);
actions.jump = i => { quiz.dir = Math.sign(+i - quiz.i); quiz.i = +i; closeSheet(); render(); };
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
  try { ['saved', 'history', 'notes', 'name', 'sets'].forEach(k => localStorage.removeItem('nc_' + k)); } catch {}
  saved = []; history_ = []; setProg = {}; name = 'NEET Aspirant';
  go({ name: 'home' });
};

/* ---------- halka background animation (har section ka apna scene) ---------- */
// Sab bahut low-intensity: bas ehsaas ho ki peeche kuch chal raha hai
const sky = document.createElement('canvas');
sky.id = 'sky'; sky.setAttribute('aria-hidden', 'true'); document.body.prepend(sky);
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const PAL = [[31, 220, 152], [28, 196, 240], [139, 108, 255], [245, 200, 80]];
const dots = Array.from({ length: 28 }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00025, vy: (Math.random() - .5) * .00025 }));
const motes = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), s: .00003 + Math.random() * .00004, r: 1 + Math.random() * 1.6, p: Math.random() * 6 }));
const GOLD = [[.16, .12, .21, 'burst', 1], [.84, .17, .17, 'rose', -1], [.5, .34, .2, 'ring', 1], [.12, .54, .16, 'rose', 1], [.86, .52, .2, 'burst', -1], [.45, .74, .22, 'ring', -1], [.88, .88, .17, 'burst', 1], [.12, .9, .18, 'rose', -1]];

const scenes = {
  // Home: jude hue dots
  home(c, w, h, t) {
    dots.forEach((d, i) => {
      d.x = (d.x + d.vx + 1) % 1; d.y = (d.y + d.vy + 1) % 1;
      for (const e of dots.slice(i + 1)) {
        const dist = Math.hypot((d.x - e.x) * w, (d.y - e.y) * h);
        if (dist < 110) { c.strokeStyle = `rgba(28,196,240,${.16 * (1 - dist / 110)})`; c.beginPath(); c.moveTo(d.x * w, d.y * h); c.lineTo(e.x * w, e.y * h); c.stroke(); }
      }
      c.fillStyle = `rgba(${i % 3 ? '28,196,240' : '255,106,34'},${.28 + .15 * Math.sin(t / 1400 + i)})`;
      c.beginPath(); c.arc(d.x * w, d.y * h, 1.4, 0, 7); c.fill();
    });
  },
  // Biology: DNA helix
  dna(c, w, h, t) {
    const rows = Math.ceil(h / (26 * S)), cx = w / 2, A = w * .42, r = Math.max(1.6, 2.6 * S);
    c.lineWidth = 1;
    for (let i = 0; i < rows; i++) {
      const y = (i + .5) * h / rows, s = Math.sin(t / 2800 + i * .32), x1 = cx + A * s, x2 = cx - A * s;
      c.strokeStyle = rgba(PAL[2], .17); c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
      c.fillStyle = rgba(PAL[0], .38); c.beginPath(); c.arc(x1, y, r, 0, 7); c.fill();
      c.fillStyle = rgba([255, 77, 94], .34); c.beginPath(); c.arc(x2, y, r, 0, 7); c.fill();
    }
  },
  // Physics: behti hui wave lines
  wave(c, w, h, t) {
    c.lineWidth = 1;
    for (let j = 0; j < 22; j++) {
      const u = j / 21;
      c.strokeStyle = rgba(PAL[j % 4], .22); c.beginPath();
      for (let x = 0; x <= w + 14; x += 14) {
        const y = h * (.12 + .76 * u) + 34 * S * Math.sin(x / (95 * S) + t / 2400 + u * 2.4) + 22 * S * Math.sin(x / (170 * S) - t / 3100 + u * 1.3) * (1 - u * .5);
        x ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
    }
  },
  // Chemistry: ghoomte hue dotted rings (orbits)
  rings(c, w, h, t) {
    const cx = w / 2, cy = h * .42;
    for (let k = 0; k < 13; k++) {
      const r = (24 + k * 30) * S, n = Math.round(r / (3.2 * S)), rot = t / 9000 * (k % 2 ? -1 : 1) * (1 - k * .04);
      c.fillStyle = rgba(PAL[k % 4], .33);
      for (let i = 0; i < n; i++) {
        if (k % 3 === 1 && i % 7 > 4) continue;
        const a = rot + i * 6.2832 / n;
        c.fillRect(cx + r * Math.cos(a), cy + r * Math.sin(a), Math.max(1.5, 2 * S), Math.max(1.5, 2 * S));
      }
    }
  },
  // Tricks / Mock Tests: golden dot patterns
  gold(c, w, h, t) {
    const m = Math.min(w, h * .9);
    c.fillStyle = 'rgba(214,176,92,.3)';
    for (const [fx, fy, rf, type, dir] of GOLD) {
      const cx = fx * w, cy = fy * h, R = rf * m * 1.5, rot = t / 14000 * dir;
      if (type === 'burst') for (let ray = 0; ray < 26; ray++) for (let j = 0; j < 7; j++) {
        const a = rot + ray * 6.2832 / 26, r = R * (.25 + .75 * j / 6);
        c.fillRect(cx + r * Math.cos(a), cy + r * Math.sin(a), 1.2 + j * .25, 1.2 + j * .25);
      } else if (type === 'ring') for (const [rr, n] of [[.4, 16], [.7, 30], [1, 44]]) for (let i = 0; i < n; i++) {
        const a = rot * (rr + .3) + i * 6.2832 / n;
        c.fillRect(cx + R * rr * Math.cos(a), cy + R * rr * Math.sin(a), 1.6, 1.6);
      } else for (let i = 0; i < 150; i++) {
        const th = i * 6.2832 / 150, r = R * Math.cos(3 * th), a = th + rot;
        c.fillRect(cx + r * Math.cos(a), cy + r * Math.sin(a), 1.3, 1.3);
      }
    }
  },
  // Quiz: bahut halka cosy glow, taaki dhyan sawal par rahe
  quiz(c, w, h, t) {
    [[.2, .25, PAL[1], .07, 0], [.82, .55, [255, 106, 34], .055, 2], [.4, .92, PAL[2], .055, 4]].forEach(([x, y, col, a, ph]) => {
      const px = (x + .06 * Math.sin(t / 7000 + ph)) * w, py = (y + .05 * Math.cos(t / 8000 + ph)) * h;
      const g = c.createRadialGradient(px, py, 0, px, py, Math.max(w, h) * .5);
      g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    motes.forEach(m => {
      m.y = (m.y - m.s * 16 + 1) % 1;
      c.fillStyle = `rgba(255,255,255,${.07 + .05 * Math.sin(t / 1800 + m.p)})`;
      c.beginPath(); c.arc((m.x + .02 * Math.sin(t / 5000 + m.p)) * w, m.y * h, m.r, 0, 7); c.fill();
    });
  }
};
const sceneFor = () => {
  const n = page.name;
  if (n === 'home' || n === 'quiz') return n;
  if (n === 'tricks' || n === 'trick' || n === 'tests') return 'gold';
  if (['practice', 'sets', 'notes', 'note', 'pyqs'].includes(n)) return { Biology: 'dna', Physics: 'wave', Chemistry: 'rings' }[page.subject || subject] || '';
  return '';
};
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame = 0, scene = '', lastDraw = 0;
let S = 1; // screen ke hisaab se size: phone ~0.5, desktop ~1.2
function draw(time) {
  const w = innerWidth, h = innerHeight, c = sky.getContext('2d');
  S = Math.max(.5, Math.min(1.2, Math.min(w, h) / 800));
  if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; }
  c.clearRect(0, 0, w, h);
  scenes[scene](c, w, h, time);
}
function loop(time) {
  frame = requestAnimationFrame(loop);
  if (time - lastDraw > 32) { lastDraw = time; draw(time); }
}
function background(name) {
  if (name === scene) return;
  scene = name; cancelAnimationFrame(frame); sky.style.opacity = 0;
  sky.hidden = !name;
  if (!name) return;
  if (still()) draw(0); else frame = requestAnimationFrame(loop);
  requestAnimationFrame(() => requestAnimationFrame(() => sky.style.opacity = 1));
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
