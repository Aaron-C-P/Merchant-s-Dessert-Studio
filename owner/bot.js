/*
 * Ava, the owner's assistant for Merchant's Dessert Studio. Its rules are written out in owner/DIRECTIVES.md.
 *
 * Only the owner sees it (switched on with ?owner=1, remembered on his phone). It welcomes him on the landing page, shows
 * him around, asks the questions Aaron needs, agrees the website payment plan, and can hold a spoken conversation:
 * it reads each question aloud, listens, understands choices, prices and commands ("skip", "go back", "repeat",
 * "pause", "stop"), and shows everything said on screen.
 *
 * Everything is saved on the phone first, then sent to the Google Sheet (Apps Script): answers to the Answers tab, every
 * message to the Conversation tab. The Apps Script puts prices and details straight onto the website.
 */
(() => {
  const C = window.MDS_ASSISTANT;
  if (!C) return;
  const KEY = 'mds-owner-v1';
  const params = new URLSearchParams(location.search);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let S = load();
  const arriving = params.get('owner') === '1';
  if (arriving) S.owner = true;
  if (params.get('owner') === '0') S.owner = false;
  if (params.has('owner') || params.has('start')) {
    params.delete('owner');
    const startNow = params.get('start') === '1';
    params.delete('start');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
    if (startNow) S.startNow = true;
  }
  if (!S.owner) { save(); return; }
  S.answers = S.answers || {};
  S.outbox = S.outbox || [];
  S.logbox = S.logbox || [];
  S.history = S.history || [];
  S.session = S.session || Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  save();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: works for this visit */ } }

  const Q = C.questions;
  const NAME = C.name || 'Ava';
  const LIVE = new Set(C.live || []);
  const PAY = C.payment;
  const TALK_TO_AARON = 'I want to talk to Aaron first';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const money = (n) => `${PAY?.currency || 'J$'}${Number(n).toLocaleString('en-US')}`;
  const ICON = {
    whisk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 13v8"/><path d="M12 13c-3.5 0-5-3.5-5-6.5S9 2 12 2s5 1.5 5 4.5-1.5 6.5-5 6.5z"/><path d="M12 13c-1.6 0-2.4-3-2.4-6S10.6 2 12 2"/><path d="M12 13c1.6 0 2.4-3 2.4-6S13.4 2 12 2"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    talk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  };

  // ---------- recording: answers and the whole conversation go to the Google Sheet, with a retry queue ----------
  let flushing = false;
  // Sends are "no-cors", so the phone can't read Google's reply. Before sending, make sure the Apps Script really is the
  // current version (its menu address answers with JSON). If it isn't (not deployed, an old version, wrong address),
  // everything stays on this phone instead of being thrown away, and goes once the Sheet answers.
  let healthy = false;
  async function serverOk() {
    if (healthy) return true;
    try { const j = await (await fetch(`${C.inbox}?menu=1&t=${Date.now()}`)).json(); healthy = Array.isArray(j.items); } catch { healthy = false; }
    if (healthy && !S.resynced) {
      // One time: anything "sent" while the Sheet wasn't working is sent again (answers replace themselves in the Sheet).
      Object.entries(S.answers).forEach(([id, a]) => { if (a?.value && !S.outbox.some((x) => x.id === id)) S.outbox.push({ id, ask: Q.find((q) => q.id === id)?.ask || id, answer: a.value }); });
      const queued = new Set(S.logbox.map((l) => l.at + l.text));
      S.logbox = S.history.filter((l) => !queued.has(l.at + l.text)).concat(S.logbox);
      S.resynced = true;
      save();
    }
    return healthy;
  }
  async function flush() {
    if (flushing || !navigator.onLine || (!S.outbox.length && !S.logbox.length && S.resynced)) return;
    flushing = true;
    if (!(await serverOk())) {
      flushing = false;
      S.outbox.forEach((x) => log?.querySelectorAll(`[data-st="${CSS.escape(x.id)}"]`).forEach((st) => (st.textContent = 'Saved on this phone · sends when the Sheet is ready')));
      return;
    }
    try {
      while (S.outbox.length) {
        const item = S.outbox[0];
        const body = new URLSearchParams({ form: 'assistant', session: S.session, [`a_${item.id}`]: item.answer, [`ask_${item.id}`]: item.ask });
        // Apps Script lives on another site, so the reply cannot be read; a network failure still throws and keeps it queued.
        await fetch(C.inbox, { method: 'POST', mode: 'no-cors', body });
        S.outbox.shift();
        S.answers[item.id] = { ...S.answers[item.id], sent: true };
        save();
        markSent(item.id);
      }
      while (S.logbox.length) {
        const batch = S.logbox.slice(0, 40);
        await fetch(C.inbox, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ form: 'log', session: S.session, lines: JSON.stringify(batch) }) });
        S.logbox.splice(0, batch.length);
        save();
      }
    } catch {
      // Offline or the Sheet is not reachable: everything is safe on this phone and goes later.
      S.outbox.forEach((x) => log?.querySelectorAll(`[data-st="${CSS.escape(x.id)}"]`).forEach((st) => (st.textContent = 'Saved on this phone · sends when online')));
    }
    flushing = false;
    renderBadge();
  }
  function queue(q, answer) {
    S.outbox = S.outbox.filter((x) => x.id !== q.id).concat({ id: q.id, ask: q.ask, answer });
    save();
    flush();
  }
  let logTimer = 0;
  function record(who, text) {
    const line = { who, text: String(text).slice(0, 1500), at: new Date().toISOString() };
    S.history.push(line);
    if (S.history.length > 300) S.history.splice(0, S.history.length - 300);
    S.logbox.push(line);
    save();
    clearTimeout(logTimer);
    logTimer = setTimeout(flush, 4000); // a few messages go together
  }
  addEventListener('online', flush);
  addEventListener('pagehide', () => { if (healthy && S.logbox.length && navigator.sendBeacon) { const b = new URLSearchParams({ form: 'log', session: S.session, lines: JSON.stringify(S.logbox) }); if (navigator.sendBeacon(C.inbox, b)) { S.logbox = []; save(); } } });
  setInterval(flush, 30000);

  // ---------- which questions apply, and progress ----------
  const off = (q) => q.needs && (!S.answers[q.needs]?.value || S.answers[q.needs].value === TALK_TO_AARON);
  const active = () => Q.filter((q) => !off(q));
  const answeredCount = () => active().filter((q) => S.answers[q.id]?.value || S.answers[q.id]?.skipped).length;

  const FACE = C.avatar ? `<img class="mdsb-face" src="${esc(C.avatar)}" alt="" width="64" height="64">` : ICON.whisk;

  // ---------- floating button ----------
  const fab = el('button', 'mdsb mdsb-fab', FACE);
  fab.type = 'button';
  fab.setAttribute('aria-label', `Open ${NAME}, your website assistant`);
  fab.setAttribute('aria-expanded', 'false');
  const badge = el('span', 'mdsb-badge');
  fab.append(badge);
  document.body.append(fab);
  function renderBadge() {
    const total = active().length;
    const left = total - answeredCount();
    badge.textContent = left;
    badge.hidden = left <= 0;
    if (prog) prog.style.width = `${Math.round((answeredCount() / total) * 100)}%`;
  }

  // ---------- panel ----------
  const panel = el('section', 'mdsb mdsb-panel');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Website assistant');
  panel.innerHTML = `<div class="mdsb-head"><div class="mdsb-top"><div class="mdsb-av" aria-hidden="true">${FACE}<i class="mdsb-onl"></i></div>
    <div class="mdsb-title"><b class="mdsb-serif">${esc(NAME)}</b><span>Your website · for ${esc(C.owner)} only</span></div>
    <button class="mdsb-icon mdsb-talkbtn" type="button" data-talk aria-pressed="false" aria-label="Talk to ${esc(NAME)}">${ICON.talk}</button>
    <button class="mdsb-icon" type="button" data-more aria-label="More options" aria-haspopup="true">${ICON.more}</button>
    <button class="mdsb-icon" type="button" data-close aria-label="Close">${ICON.close}</button></div>
    <div class="mdsb-prog" aria-hidden="true"><i></i></div></div>
    <div class="mdsb-voice" hidden data-state="idle">
      <button class="mdsb-orb" type="button" aria-label="Tap to talk"><i></i><i></i><i></i><span>${C.avatar ? `<img src="${esc(C.avatar)}" alt="">` : ''}</span></button>
      <div class="mdsb-vtext"><b class="mdsb-vstate" aria-live="polite">Ready</b><span class="mdsb-cap"></span></div>
      <button class="mdsb-vend" type="button">End voice</button>
    </div>
    <div class="mdsb-log" aria-live="polite"></div><div class="mdsb-ctl"></div>`;
  document.body.append(panel);
  const log = panel.querySelector('.mdsb-log');
  const ctl = panel.querySelector('.mdsb-ctl');
  const prog = panel.querySelector('.mdsb-prog i');
  const voiceUI = panel.querySelector('.mdsb-voice');
  const vstate = panel.querySelector('.mdsb-vstate');
  const vcap = panel.querySelector('.mdsb-cap');
  const talkBtn = panel.querySelector('[data-talk]');
  renderBadge();

  let busy = false; // one conversation step at a time, so double taps never skip a question
  let started = false;
  function openPanel() {
    panel.hidden = false;
    fab.classList.add('open');
    fab.setAttribute('aria-expanded', 'true');
    hint?.remove();
    if (!started) { started = true; showHistory(); greet(); }
  }
  function closePanel() {
    panel.hidden = true;
    fab.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    if (talk) endTalk(true);
    stopDictation();
    window.speechSynthesis?.cancel();
    fab.focus();
  }
  fab.onclick = () => (panel.hidden ? openPanel() : closePanel());
  panel.querySelector('[data-close]').onclick = closePanel;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden && !tourOn && !welcomeOn) closePanel(); });
  talkBtn.onclick = () => (talk ? endTalk() : startTalk());
  panel.querySelector('[data-more]').onclick = (e) => {
    e.stopPropagation();
    const old = panel.querySelector('.mdsb-menu');
    if (old) return old.remove();
    const m = el('div', 'mdsb-menu');
    m.setAttribute('role', 'menu');
    [['🎙️', talk ? 'Stop the voice conversation' : 'Talk instead of typing', () => (talk ? endTalk() : startTalk())],
      ['🔊', S.speak ? 'Stop reading questions out loud' : 'Read questions out loud', () => { S.speak = !S.speak; save(); if (!S.speak && !talk) speechSynthesis?.cancel(); }],
      ['🗣️', 'Choose a voice', () => chooseVoice()],
      ['🛠️', `What is ${C.designer} doing?`, () => showWork()],
      ['🧭', 'Take the tour again', () => startTour()], ['📝', 'See my answers', () => review()], ['💳', 'My payment plan', () => planAgain()], ['📄', 'My website agreement', () => agreementCard()],
      ['📞', `Call or WhatsApp ${C.designer}`, () => contactCard()],
      ['❓', 'What can you do?', () => abilities()], ['✨', 'Watch the welcome again', () => welcome()],
      ['👋', 'Hide the assistant on this phone', () => hideForGood()]].forEach(([i, label, fn]) => {
      const b = el('button', '', `<span aria-hidden="true">${i}</span>${label}`);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.onclick = () => { m.remove(); fn(); };
      m.append(b);
    });
    panel.append(m);
    m.querySelector('button').focus();
    setTimeout(() => addEventListener('click', () => m.remove(), { once: true }));
  };

  // ---------- chat ----------
  function scrollDown() { log.scrollTop = log.scrollHeight; }
  function bubble(cls, html) { const b = el('div', `mdsb-b ${cls}`, html); log.append(b); scrollDown(); return b; }
  // The conversation so far stays on screen after a reload.
  function showHistory() {
    const old = S.history.filter((m) => !/^\(.*\)$/.test(m.text)).slice(-30); // "(voice conversation started)" etc. are for the record only
    if (!old.length) return;
    log.append(el('div', 'mdsb-sep', '<span>Earlier</span>'));
    old.forEach((m) => log.append(el('div', `mdsb-b mdsb-old ${m.who === 'me' ? 'mdsb-me' : 'mdsb-bot'}`, esc(m.text))));
    log.append(el('div', 'mdsb-sep', '<span>Now</span>'));
    scrollDown();
  }
  // The assistant "types", then the words rise in one by one. In a voice conversation it waits until it has finished speaking.
  async function say(text, small = '', pause = 700) {
    const b = bubble('mdsb-bot', '<span class="mdsb-typing" aria-label="typing"><i></i><i></i><i></i></span>');
    if (talk) setState('thinking');
    await wait(talk ? Math.min(pause, 350) : pause);
    const words = esc(text).split(' ').map((w, n) => (reduce ? w : `<span class="mdsb-word" style="animation-delay:${Math.min(n * 30, 900)}ms">${w}</span>`)).join(' ');
    b.innerHTML = words + (small ? `<small>${esc(small)}</small>` : '');
    scrollDown();
    record(NAME, small ? `${text} (${small})` : text);
    const spoken = speak(small ? `${text} ${small}` : text);
    if (talk) await spoken;
    return b;
  }
  function me(text, id, skipped = false) {
    record('me', skipped ? '(skipped)' : text);
    const st = id && !skipped ? `<span class="mdsb-st" data-st="${esc(id)}">${S.answers[id]?.sent ? 'Saved ✓' : navigator.onLine ? 'Saving…' : 'Saved on this phone, sends when online'}${LIVE.has(id) ? ' · goes on your website' : ''}</span>` : '';
    return bubble('mdsb-me', `${skipped ? '<span class="mdsb-skip">Skipped for now</span>' : esc(text)}${st}`);
  }
  function markSent(id) { log.querySelectorAll(`[data-st="${CSS.escape(id)}"]`).forEach((s) => (s.textContent = `Saved ✓${LIVE.has(id) ? ' · on your website' : ''}`)); }
  let chipSet = [];
  function chips(list) {
    ctl.innerHTML = '';
    chipSet = list;
    const wrap = el('div', 'mdsb-chips');
    list.forEach(([label, fn], n) => {
      const b = el('button', 'mdsb-chip', esc(label));
      b.type = 'button';
      b.style.animationDelay = `${n * 70}ms`;
      b.onclick = () => { if (busy) return; fn(label); };
      wrap.append(b);
    });
    ctl.append(wrap);
    if (!talk) wrap.querySelector('button')?.focus({ preventScroll: true });
    ready();
  }
  function userSays(t) { me(t); ctl.innerHTML = ''; chipSet = []; }
  const firstOpen = () => answeredCount() === 0 && !S.toured;
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

  async function greet() {
    busy = true;
    if (firstOpen()) {
      await say(`${greeting()}, ${C.owner}! I’m ${NAME}.`, '', 400);
      await say(`I help ${C.designer} finish your website the way you want it. I can show you around first, or we can go straight to the questions.`, `It takes about 10 minutes. You can type, tap, or talk to me. Skip anything, stop any time. Everything is saved as you go.`);
      busy = false;
      chips([['Show me around (1 min)', () => { userSays('Show me around'); startTour(); }], ['Start the questions', () => { userSays('Start the questions'); next(); }], ['Later', () => { userSays('Later'); later(); }]]);
    } else {
      const done = answeredCount();
      const total = active().length;
      await say(done >= total ? `${greeting()}, ${C.owner}! You’ve answered everything. Thank you!` : `${greeting()}, ${C.owner}! ${done} of ${total} done.`, done >= total ? 'You can look over your answers or change any of them.' : 'Shall we carry on where you left off?', 400);
      busy = false;
      chips(done >= total
        ? [['See my answers', () => review()], ['Take the tour', () => startTour()]]
        : [['Carry on', () => { userSays('Carry on'); next(); }], ['See my answers', () => review()], [`What is ${C.designer} doing?`, () => showWork()]]);
    }
  }

  // ---------- what Aaron is doing (so the owner can follow the work) ----------
  function workSteps() {
    const total = active().length, done = answeredCount();
    const liveDone = [...LIVE].filter((id) => S.answers[id]?.value).length;
    return (C.work || []).map((w) => {
      let status = w.status, note = w.d;
      if (w.auto === 'answers') { status = done >= total ? 'done' : done ? 'now' : 'next'; note = `${done} of ${total} answered`; }
      if (w.auto === 'live') { status = liveDone >= LIVE.size ? 'done' : liveDone ? 'now' : 'next'; note = liveDone ? `${liveDone} of ${LIVE.size} details are on your website` : w.d; }
      if (w.auto === 'contract') { const sg = signed(); status = sg ? 'done' : S.answers.agree?.value ? 'now' : 'next'; if (sg) note = `Signed by ${sg.name}, ${new Date(sg.at).toLocaleDateString('en-JM', { day: 'numeric', month: 'short' })}. Next: the J$15,000 invoice`; }
      if (w.auto === 'plan') { status = S.answers.agree?.value ? 'done' : S.answers.plan?.value === TALK_TO_AARON ? 'now' : S.answers.plan?.value ? 'now' : 'next'; if (S.answers.agree?.value) note = plan()?.label || w.d; }
      return { ...w, status, note };
    });
  }
  async function showWork() {
    openPanel();
    const steps = workSteps();
    const now = steps.find((s) => s.status === 'now') || steps.find((s) => s.status === 'next');
    const b = bubble('mdsb-bot mdsb-wide', `<div class="mdsb-work"><div class="mdsb-workhd">${FACE}<div><b>What ${esc(C.designer)} is doing</b><span>${steps.filter((s) => s.status === 'done').length} of ${steps.length} steps done</span></div></div>
      ${now ? `<div class="mdsb-says"><span class="mdsb-dotlive"></span>Now: ${esc(now.t.toLowerCase())}</div>` : ''}
      <ol>${steps.map((s, n) => `<li class="is-${s.status}" style="animation-delay:${n * 70}ms"><span class="mdsb-wn">${s.status === 'done' ? '✓' : n + 1}</span><div><b>${esc(s.t)}</b><small>${esc(s.note)}</small></div></li>`).join('')}</ol></div>`);
    record(NAME, `What ${C.designer} is doing: ` + steps.map((s) => `${s.t} (${s.status})`).join('; '));
    scrollDown();
    if (talk) { await speak(`${C.designer} has finished ${steps.filter((s) => s.status === 'done').length} of ${steps.length} steps. ${now ? `Right now: ${now.t}.` : ''}`); ready(); }
    return b;
  }

  // ---------- reaching Aaron about the quote and payment ----------
  async function contactCard(why) {
    openPanel();
    const k = C.contact || {};
    const wa = `https://wa.me/${k.whatsapp}?text=${encodeURIComponent(k.message || '')}`;
    bubble('mdsb-bot mdsb-wide', `<div class="mdsb-contact">${FACE}<div><b>${esc(C.designer)}</b><span>${esc(why || 'For the quote, the payment or anything else')}</span></div></div>
      <div class="mdsb-cbtns"><a class="mdsb-cbtn wa" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp ${esc(C.designer)}</a><a class="mdsb-cbtn" href="tel:${esc(String(k.phone).replace(/[^\d+]/g, ''))}">Call ${esc(k.phone)}</a></div>`);
    record(NAME, `Contact ${C.designer}: WhatsApp or call ${k.phone}`);
    scrollDown();
    if (talk) { await speak(`You can WhatsApp or call ${C.designer} on ${String(k.phone).split('').join(' ')}. The buttons are on the screen.`); ready(); }
  }

  // ---------- choosing a voice ----------
  const isNatural = (v) => /natural|neural|online|enhanced|premium|google/i.test(v.name);
  async function chooseVoice() {
    openPanel();
    loadVoices();
    const list = voices.filter((v) => /^en/i.test(v.lang)).sort((a, b) => isNatural(b) - isNatural(a) || a.lang.localeCompare(b.lang));
    if (!list.length) { await say('This phone has no voices I can use. You can still read and type.', '', 200); return; }
    const cur = pickVoice();
    const b = bubble('mdsb-bot mdsb-wide', `<b>Choose a voice</b><small>The ones marked Natural sound most like a real person. Tap ▶ to hear one.</small><ul class="mdsb-voices"></ul>`);
    const ul = b.querySelector('ul');
    list.forEach((v) => {
      const li = el('li', v === cur ? 'on' : '', `<span><b>${esc(v.name.replace(/^(Microsoft|Google)\s+/, '').replace(/\s*Online \(Natural\)/, '').replace(/\s+-\s+.*$/, ''))}</b><small>${esc(v.lang)}${isNatural(v) ? ' · Natural' : ''}</small></span>`);
      const play = el('button', 'mdsb-vplay', '▶');
      play.type = 'button';
      play.setAttribute('aria-label', `Hear ${v.name}`);
      play.onclick = () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(`Hi ${C.owner}, I’m ${NAME}. This is how I sound.`); u.voice = v; u.lang = v.lang; speechSynthesis.speak(u); };
      const use = el('button', 'mdsb-link', v === cur ? 'In use' : 'Use');
      use.type = 'button';
      use.onclick = () => { S.voice = v.name; save(); ul.querySelectorAll('li').forEach((x) => x.classList.remove('on')); li.classList.add('on'); ul.querySelectorAll('.mdsb-link').forEach((x) => (x.textContent = 'Use')); use.textContent = 'In use'; record('me', `(chose the voice ${v.name})`); };
      li.append(play, use);
      ul.append(li);
    });
    scrollDown();
  }
  async function later() {
    busy = true;
    if (talk) endTalk(true);
    await say('No problem. Tap the gold button any time and I’ll pick up where we stopped.', '', 500);
    busy = false;
    await wait(1400);
    closePanel();
  }

  // ---------- questions ----------
  // The next open question; skipped ones come back once at the end.
  function nextIndex() {
    const open = Q.findIndex((q) => !off(q) && !S.answers[q.id]?.value && !S.answers[q.id]?.skipped);
    if (open >= 0) return open;
    return Q.findIndex((q) => !off(q) && !S.answers[q.id]?.value && !q.optional && !S.answers[q.id]?.revisited);
  }
  let current = null;
  async function next(index) {
    if (busy) return;
    busy = true;
    stopDictation();
    stopListening();
    current = null;
    const i = index ?? nextIndex();
    if (i < 0) { busy = false; return finish(); }
    const q = Q[i];
    const revisit = S.answers[q.id]?.skipped && index == null;
    if (revisit) { S.answers[q.id].revisited = true; save(); await say('One you skipped earlier:', '', 300); }
    if (q.kind === 'plan') await planCards();
    else if (q.kind === 'agree') await planSummary();
    else if (q.kind === 'contract') await agreementCard(q);
    else await say(q.ask, q.context);
    busy = false;
    askFor(q, i);
  }
  const SIGN_CHOICES = ['I’ve signed it', 'I’ll sign it later', 'I have a question for Aaron'];
  const choicesOf = (q) => (q.kind === 'plan' ? PAY.plans.map((p) => p.label).concat(TALK_TO_AARON) : q.kind === 'agree' ? ['Yes, that’s agreed', 'Change the plan'] : q.kind === 'contract' ? SIGN_CHOICES : q.choices);

  function askFor(q, i) {
    ctl.innerHTML = '';
    const prev = Q.slice(0, i).reverse().find((x) => !off(x) && S.answers[x.id]?.value);
    current = { q, i, prev };
    const skip = el('button', 'mdsb-link', q.optional ? 'Skip' : 'Skip for now');
    skip.type = 'button';
    skip.onclick = () => answer(q, '', true);
    const back = el('button', 'mdsb-link', 'Change my last answer');
    back.type = 'button';
    back.hidden = !prev;
    back.onclick = () => { if (!busy) { userSays('I want to change my last answer'); next(Q.indexOf(prev)); } };
    const links = el('div', 'mdsb-links');
    links.append(back, skip);

    if (['choice', 'plan', 'agree', 'contract'].includes(q.kind)) {
      chips(choicesOf(q).map((c) => [c, () => answer(q, c)]));
      ctl.append(links);
      return;
    }
    const row = el('div', 'mdsb-row');
    const box = el(q.kind === 'long' ? 'textarea' : 'input', 'mdsb-in');
    if (q.kind === 'long') box.rows = 2;
    else box.type = 'text';
    if (q.kind === 'price') box.inputMode = 'decimal';
    box.maxLength = q.kind === 'long' ? 1500 : 300; // the same limits the Google Sheet keeps
    box.placeholder = q.placeholder || (q.kind === 'price' ? 'e.g. 3500' : 'Type, or tap the mic and speak');
    box.setAttribute('aria-label', q.ask);
    box.value = S.answers[q.id]?.value || S.draft?.[q.id] || '';
    box.oninput = () => {
      send.disabled = !box.value.trim();
      S.draft = { ...(S.draft || {}), [q.id]: box.value };
      save();
      if (q.kind === 'long') { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 140)}px`; }
    };
    const send = el('button', 'mdsb-send', ICON.send);
    send.type = 'button';
    send.setAttribute('aria-label', 'Send answer');
    send.disabled = !box.value.trim();
    const go = () => {
      const v = box.value.trim();
      if (!v || busy) return;
      if (q.kind === 'price' && !/\d/.test(v)) { box.setCustomValidity('Please type the price as a number, e.g. 3500'); box.reportValidity(); return; }
      answer(q, v);
    };
    send.onclick = go;
    box.onkeydown = (e) => { box.setCustomValidity(''); if (e.key === 'Enter' && (q.kind !== 'long' || !e.shiftKey)) { e.preventDefault(); go(); } };
    row.append(box);
    const mic = micButton(box);
    if (mic) row.append(mic);
    row.append(send);
    ctl.append(row, links);
    if (!mic) ctl.append(el('p', 'mdsb-note', 'Tip: your phone keyboard’s microphone key lets you speak your answer.'));
    if (!talk) box.focus({ preventScroll: true });
    chipSet = [];
    ready();
  }

  async function answer(q, value, skipped = false) {
    if (busy) return;
    busy = true;
    stopDictation();
    stopListening();
    ctl.innerHTML = '';
    chipSet = [];
    current = null;
    if (S.draft) delete S.draft[q.id];
    if (q.kind === 'agree' && /change/i.test(value)) {
      me(value);
      ['plan', 'pay_day', 'agree'].forEach((id) => delete S.answers[id]);
      save();
      busy = false;
      return next(Q.findIndex((x) => x.id === 'plan'));
    }
    if (q.kind === 'contract' && !skipped) {
      if (value === SIGN_CHOICES[2]) { me(value); busy = false; await contactCard('Questions about the agreement or the commitment fee'); return askFor(q, Q.indexOf(q)); }
      if (value === SIGN_CHOICES[1]) { busy = false; return answer(q, '', true); }
      const sg = signed();
      if (!sg) { me(value); await say('I don’t see your signature yet.', 'Tap “Read and sign the agreement”, sign at the bottom of the page, then come back here.', 300); busy = false; return askFor(q, Q.indexOf(q)); }
      value = `Signed by ${sg.name} on ${new Date(sg.at).toLocaleString('en-JM', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })} (${sg.plan || 'plan'})`;
    }
    if (q.kind === 'agree' && !skipped) value = `Agreed: ${planText()}`;
    if (skipped) {
      S.answers[q.id] = { ...S.answers[q.id], skipped: true };
      save();
      me('', q.id, true);
    } else {
      S.answers[q.id] = { value, skipped: false, sent: false, at: Date.now() };
      save();
      me(q.kind === 'agree' ? 'Yes, that’s agreed' : q.kind === 'contract' ? 'I’ve signed it' : value, q.id);
      queue(q, value);
    }
    renderBadge();
    const done = answeredCount();
    if (q.kind === 'agree' && !skipped) {
      celebrate();
      await say('Wonderful. Aaron has your plan now.', `It’s tentative until the final price is set. ${PAY.how}`, 450);
    } else if (q.kind === 'contract' && !skipped) {
      celebrate();
      await say('Thank you for signing! Aaron has your agreement.', 'Next he’ll send you the invoice for the J$15,000 commitment fee, due within 7 days. Please wait for the invoice before paying.', 450);
    } else if (q.id === 'plan' && value === TALK_TO_AARON) {
      await say(`No problem. I’ve let ${C.designer} know you’d like to talk about the payment first.`, 'Here is how to reach him:', 400);
      await contactCard('About the quote and the payment plan');
    } else if (talk && !skipped) {
      await say(q.kind === 'price' && /\d/.test(value) ? `${money(Number(value.replace(/[^\d.]/g, '')))}. Got it.` : ['Got it.', 'Thank you.', 'Noted.', 'Perfect.'][done % 4], '', 200);
    } else if (!skipped && [5, 10, 15].includes(done)) {
      await say(['Great, that’s 5 done!', 'Halfway there, nice work!', 'Nearly finished!'][[5, 10, 15].indexOf(done)], '', 450);
    }
    busy = false;
    next();
  }

  async function finish() {
    busy = true;
    ctl.innerHTML = '';
    const missing = active().filter((q) => !S.answers[q.id]?.value && !q.optional).length;
    await say(missing ? `That’s everything for now, ${C.owner}. Thank you!` : `All done, ${C.owner}! Thank you!`, missing ? `${missing} question${missing === 1 ? ' is' : 's are'} still open. Tap the gold button any time to answer ${missing === 1 ? 'it' : 'them'}.` : `${C.designer} has your answers. Your prices and details are already going onto your website.`);
    if (!missing) celebrate();
    busy = false;
    chips([['See my answers', () => review()], ['Close', () => closePanel()]]);
    flush();
  }

  async function review() {
    log.querySelector('.mdsb-review')?.closest('.mdsb-b')?.remove();
    const b = bubble('mdsb-bot', '<b>Your answers</b>');
    b.style.maxWidth = '100%';
    const list = el('ul', 'mdsb-review');
    Q.forEach((q, i) => {
      if (off(q)) return;
      const a = S.answers[q.id];
      const li = el('li', '', `<b>${esc(q.ask)}</b>${a?.value ? esc(a.value) : '<i>Not answered yet</i>'}${LIVE.has(q.id) && a?.value ? ' <span class="mdsb-live">on your website</span>' : ''}`);
      const edit = el('button', 'mdsb-link', a?.value ? 'Change' : 'Answer');
      edit.type = 'button';
      edit.onclick = () => { if (!busy) next(i); };
      li.prepend(edit);
      list.append(li);
    });
    b.append(list);
    scrollDown();
    if (talk) { await speak('Here are your answers. Tap Change next to any of them, or say carry on.'); ready(); }
  }

  // ---------- the website payment plan ----------
  const plan = () => PAY.plans.find((p) => p.label === S.answers.plan?.value);
  const planText = () => {
    const p = plan();
    if (!p) return '';
    const day = S.answers.pay_day?.value;
    return `${p.label} (${p.parts.map((x) => `${x[0]} ${money(x[1])}`).join(', ')}), estimated total ${money(PAY.total)}${day ? `, paid on ${day.replace(/^The /, 'the ')}` : ''}.`;
  };
  function planTable(p, day) {
    return `<div class="mdsb-plan"><b>${esc(p.label)}</b><ul>${p.parts.map((x) => `<li><span>${esc(x[0])}${day ? ` · ${esc(day.replace(/^The /, ''))}` : ''}<small>${esc(x[2])}</small></span><em>${money(x[1])}</em></li>`).join('')}</ul><div class="mdsb-plantotal"><span>${PAY.estimate ? 'Estimated total' : 'Total'}</span><em>${money(PAY.total)}</em></div></div>`;
  }
  async function planCards() {
    const pq = Q.find((q) => q.kind === 'plan');
    await say(pq.ask, `${pq.context} The estimate is ${money(PAY.total)}.`);
    const b = bubble('mdsb-bot mdsb-wide', PAY.plans.map((p) => planTable(p)).join(''));
    record(NAME, PAY.plans.map((p) => `${p.label}: ${p.parts.map((x) => `${x[0]} ${money(x[1])}`).join(', ')}`).join(' | '));
    b.querySelectorAll('.mdsb-plan').forEach((c, n) => { c.style.animationDelay = `${n * 120}ms`; });
    if (talk) await speak(PAY.plans.map((p, n) => `Option ${n + 1}: ${p.label}.`).join(' ') + ' Or say: talk to Aaron first.');
  }
  async function planSummary() {
    const p = plan();
    bubble('mdsb-bot mdsb-wide', planTable(p, S.answers.pay_day?.value) + `<p class="mdsb-planhow">${esc(PAY.how)}</p>`);
    await say(Q.find((q) => q.kind === 'agree').ask, '', 300);
  }
  async function planAgain() {
    openPanel();
    if (S.answers.agree?.value && plan()) {
      bubble('mdsb-bot mdsb-wide', planTable(plan(), S.answers.pay_day?.value) + `<p class="mdsb-planhow">${esc(PAY.how)}</p>`);
      await say('This is your agreed plan.', 'To change it, tap “Change the plan”.', 300);
      chips([['Change the plan', () => { userSays('Change the plan'); ['plan', 'pay_day', 'agree'].forEach((id) => delete S.answers[id]); save(); renderBadge(); next(Q.findIndex((x) => x.id === 'plan')); }], ['Carry on', () => { userSays('Carry on'); next(); }]]);
    } else if (!busy) next(Q.findIndex((x) => x.id === 'plan'));
  }

  // ---------- the website agreement (owner/agreement.html), signed on the phone ----------
  const AGREE_URL = (document.querySelector('script[src*="owner/config.js"]')?.getAttribute('src') || 'owner/config.js').replace('config.js', 'agreement.html');
  const signed = () => { try { const r = JSON.parse(localStorage.getItem('mds-agreement-v1')); return r?.sig ? r : null; } catch { return null; } };
  async function agreementCard(q) {
    openPanel();
    const sg = signed();
    const K = C.knowledge || {};
    if (q) await say(q.ask, q.context);
    else await say(sg ? 'Here is your signed agreement.' : 'Here is your website agreement.', sg ? '' : K.contract || '', 300);
    bubble('mdsb-bot mdsb-wide', `<div class="mdsb-doc"><div class="mdsb-docic" aria-hidden="true">📄</div><div><b>Website services agreement</b><span>Aaron Prince · Technology &amp; Digital Solutions</span><small>${sg ? `✓ Signed by ${esc(sg.name)}` : 'Estimate J$60,000 · J$15,000 to commit · about 5 minutes'}</small></div></div>
      <div class="mdsb-cbtns"><a class="mdsb-cbtn wa" href="${esc(AGREE_URL)}${sg ? '' : '?tour=1'}" target="_blank" rel="noopener">${sg ? 'Open my signed copy' : 'Read and sign the agreement'}</a><a class="mdsb-cbtn" href="${esc(AGREE_URL.replace('.html', '.pdf'))}" target="_blank" rel="noopener">Download the PDF</a></div>`);
    record(NAME, sg ? `Agreement signed by ${sg.name}` : 'Shared the website agreement to read and sign');
    scrollDown();
    if (talk && !q) { await speak(sg ? 'Your agreement is signed. The buttons open your copy.' : 'Tap Read and sign the agreement. It takes about five minutes, and it shows you around first.'); ready(); }
  }
  // When the agreement is signed in another tab, carry on here by itself.
  const onSigned = () => { if (signed() && current?.q.kind === 'contract' && !busy) answer(current.q, SIGN_CHOICES[0]); };
  addEventListener('storage', (e) => { if (e.key === 'mds-agreement-v1') onSigned(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) onSigned(); });

  // ---------- what it can do (its directives, in plain words) ----------
  async function abilities() {
    openPanel();
    const b = bubble('mdsb-bot mdsb-wide', `<b>What I can do</b><ul class="mdsb-can">${[
      ['❓', 'Ask the questions Aaron needs, one at a time'],
      ['🎙️', 'Talk with you: tap the sound-wave button, then just speak. Say “skip”, “go back”, “repeat”, “pause” or “stop” any time'],
      ['🧭', 'Show you around your website'],
      ['💳', 'Agree your website payment plan with you (tentative until the final price)'],
      ['📄', 'Give you your website agreement to read, sign on your phone, and save as a PDF'],
      ['📝', 'Show your answers and let you change any of them'],
      ['🍰', 'Put your prices and details on your website for you'],
      ['🛠️', `Show what ${C.designer} is working on`],
      ['📞', `Connect you to ${C.designer} on WhatsApp or by phone (${C.contact?.phone || ''})`],
      ['💬', 'Answer “how much is the website?”, “when does it launch?” and “what do I get?”'],
      ['🔒', 'Keep it private: only you see me, and every word is saved for Aaron'],
    ].map(([i, t]) => `<li><span aria-hidden="true">${i}</span>${esc(t)}</li>`).join('')}</ul>`);
    record(NAME, 'What I can do: ask the questions, talk by voice, show you around, agree your payment plan, show and change answers, put details on your website.');
    scrollDown();
    if (talk) { await speak('I can ask Aaron’s questions, talk with you, show you around, agree your payment plan, and put your prices on your website. Say carry on when you’re ready.'); ready(); }
    return b;
  }

  function hideForGood() {
    if (!confirm('Hide the assistant on this phone? Open your assistant link again to bring it back.')) return;
    S.owner = false;
    save();
    closePanel();
    fab.remove();
    panel.remove();
  }

  // ---------- speaking ----------
  let voices = [];
  const loadVoices = () => { voices = window.speechSynthesis?.getVoices() || []; };
  loadVoices();
  window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
  function pickVoice() {
    if (S.voice) { const v = voices.find((x) => x.name === S.voice); if (v) return v; }
    // Natural-sounding voices first (Edge and Windows "Online (Natural)", Google, Apple enhanced), a man's voice to match Aaron's photo.
    const want = ['Microsoft Ryan Online', 'Microsoft Andrew Online', 'Microsoft Guy Online', 'Microsoft Brian Online', 'Microsoft Christopher Online', 'Google UK English Male', 'Daniel (Enhanced)', 'Daniel', 'Microsoft Sonia Online', 'Google UK English Female', 'Google US English', 'Arthur', 'Microsoft George', 'Microsoft David'];
    for (const w of want) { const v = voices.find((x) => x.name.includes(w)); if (v) return v; }
    return voices.find((v) => /^en[-_]GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || null;
  }
  // Speaks sentence by sentence (long single utterances can stop early on some phones). Resolves when finished.
  function speak(text) {
    if (!('speechSynthesis' in window) || !(S.speak || talk)) return Promise.resolve();
    speechSynthesis.cancel();
    const clean = String(text).replace(/<[^>]+>/g, '').replace(/J\$/g, 'J$ ').replace(/\s+/g, ' ').trim();
    const parts = clean.match(/[^.!?]+[.!?]*/g) || [];
    if (!parts.length) return Promise.resolve();
    if (talk) setState('speaking');
    return new Promise((res) => {
      let left = parts.length;
      const end = () => { clearTimeout(t); res(); };
      const t = setTimeout(end, clean.length * 90 + 4000); // some browsers never say they finished
      const voice = pickVoice();
      parts.forEach((p) => {
        const u = new SpeechSynthesisUtterance(p.trim());
        if (voice) u.voice = voice;
        u.lang = voice?.lang || 'en-GB';
        u.rate = 1;
        u.pitch = 1.03;
        u.onend = u.onerror = () => { if (--left <= 0) end(); };
        speechSynthesis.speak(u);
      });
    });
  }

  // ---------- voice conversation ----------
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let talk = false, rec = null, retries = 0;
  const LABEL = { idle: 'Ready', listening: 'Listening…', thinking: 'Thinking…', speaking: `${NAME} is speaking · tap to interrupt`, paused: 'Paused · tap the circle to talk' };
  function setState(s, cap) {
    voiceUI.dataset.state = s;
    vstate.textContent = LABEL[s] || s;
    if (cap != null) vcap.textContent = cap;
  }
  async function startTalk() {
    openPanel();
    if (!Rec) { await say('Talking needs Chrome on Android, or Safari on iPhone. You can still type or tap your answers.', '', 300); return; }
    talk = true;
    talkBtn.setAttribute('aria-pressed', 'true');
    voiceUI.hidden = false;
    setState('idle', 'Say your answer, or “help”.');
    record(NAME, '(voice conversation started)');
    if (busy) return; // whatever is happening will listen when it is ready
    if (current) return reAsk();
    if (chipSet.length) { await speak('I’m listening. You can say ' + chipSet.map((c) => c[0]).join(', or ') + '.'); return ready(); }
    listen();
  }
  function endTalk(quiet) {
    talk = false;
    talkBtn.setAttribute('aria-pressed', 'false');
    stopListening();
    window.speechSynthesis?.cancel();
    voiceUI.hidden = true;
    if (!quiet) record(NAME, '(voice conversation ended)');
  }
  async function reAsk() {
    if (!current) return listen();
    const { q } = current;
    if (q.kind === 'plan') await speak(`${q.ask} ` + PAY.plans.map((p, n) => `Option ${n + 1}: ${p.label}.`).join(' '));
    else await speak(`${q.ask} ${q.kind === 'choice' || q.kind === 'agree' ? `You can say: ${choicesOf(q).join(', or ')}.` : ''}`);
    listen();
  }
  function ready() { if (talk && !tourOn && !busy) setTimeout(() => { if (talk && !busy && !rec) listen(); }, 250); }
  panel.querySelector('.mdsb-orb').onclick = () => {
    if (voiceUI.dataset.state === 'speaking') { speechSynthesis.cancel(); listen(); } // interrupt, like talking over someone
    else if (rec) { stopListening(); setState('paused', ''); }
    else listen();
  };
  panel.querySelector('.mdsb-vend').onclick = () => endTalk();

  function listen() {
    if (!talk || !Rec) return;
    stopListening();
    const r = new Rec();
    rec = r;
    r.lang = S.lang || 'en-JM';
    r.interimResults = true;
    r.continuous = false;
    let heardText = '';
    r.onresult = (e) => {
      const all = [...e.results];
      heardText = all.filter((x) => x.isFinal).map((x) => x[0].transcript).join(' ');
      setState('listening', all.map((x) => x[0].transcript).join(' '));
    };
    r.onerror = (e) => {
      r.err = e.error;
      if (e.error === 'language-not-supported' && r.lang !== 'en-US') { S.lang = 'en-US'; save(); }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        endTalk(true);
        say('I can’t hear you: the microphone is blocked. Allow the microphone for this page in your phone’s settings, or type instead.', '', 200);
      }
    };
    r.onend = () => {
      if (rec !== r) return; // stopped on purpose
      rec = null;
      const t = heardText.trim();
      if (t) { retries = 0; heard(t); return; }
      if (!talk) return;
      if (r.err === 'language-not-supported') return listen();
      if (++retries <= 2) setTimeout(listen, 250);
      else { retries = 0; setState('paused', 'I didn’t hear anything.'); }
    };
    try { r.start(); setState('listening', ''); } catch { rec = null; setState('paused', ''); }
  }
  function stopListening() { const r = rec; rec = null; try { r?.abort(); } catch { /* already stopped */ } }

  const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9$ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = new Set(['the', 'an', 'it', 'to', 'for', 'of', 'and', 'my', 'me', 'do', 'is', 'in', 'on', 'with', 'you', 'your', 'we', 'that', 'this', 'now', 'only', 'please', 'want', 'like', 'id', 'would', 'ill', 'tell']);
  // Ordinals ("the second one") win over counting words, so "one" in "the second one" doesn't mean the first.
  const ORD = [['first', '1st'], ['second', '2nd'], ['third', '3rd'], ['fourth', '4th']];
  const CARD = [['one', '1'], ['two', '2'], ['three', '3'], ['four', '4']];
  const SPOKEN = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifteenth: '15th', fifteen: '15', thirtieth: '30th' };
  const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))); // deliver ~ delivery
  function matchChoice(said, labels) {
    const s = norm(said).split(' ').map((w) => SPOKEN[w] || w).join(' ');
    const L = labels.map(norm);
    let i = L.findIndex((l) => s === l || s.includes(l));
    if (i >= 0) return labels[i];
    if (/^(yes|yeah|yah|yep|sure|ok|okay|of course|definitely|agreed|right)\b/.test(s)) { i = L.findIndex((l) => /^(yes|ok|carry|start)/.test(l)); if (i >= 0) return labels[i]; }
    if (/^(no|nah|nope|not yet|dont)\b/.test(s)) { i = L.findIndex((l) => /^no\b/.test(l)); if (i >= 0) return labels[i]; }
    const words = s.split(' ');
    if (/\b(option|number|the)\b/.test(s) || words.length <= 2) {
      if (/\bthe last (one|option)\b|^last( one)?$/.test(s)) return labels[labels.length - 1];
      for (const set of [ORD, CARD]) {
        for (let k = 0; k < Math.min(labels.length, set.length); k++) if (set[k].some((w) => words.includes(w))) return labels[k];
      }
    }
    const said2 = words.filter((w) => w.length > 1 && !STOP.has(w));
    let best = -1, score = 0, tie = false;
    L.forEach((l, k) => {
      const n = l.split(' ').filter((w) => !STOP.has(w) && said2.some((x) => same(x, w))).length;
      if (n > score) { score = n; best = k; tie = false; } else if (n && n === score) tie = true;
    });
    return score && !tie ? labels[best] : null;
  }
  const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  // "3500", "$3,500", "three thousand five hundred", "fifteen hundred", "3.5k" → a number.
  function toNumber(said) {
    const s = String(said).toLowerCase().replace(/,/g, '').replace(/(\d)\s*k\b/g, '$1 thousand').replace(/[^a-z0-9. ]+/g, ' ');
    let total = 0, cur = 0, hit = false;
    for (const w of s.split(/\s+/)) {
      if (w in UNITS) { cur += UNITS[w]; hit = true; } else if (w === 'hundred') { cur = (cur || 1) * 100; hit = true; } else if (w === 'thousand') { total += (cur || 1) * 1000; cur = 0; hit = true; } else if (/^\d+(\.\d+)?$/.test(w)) { cur += parseFloat(w); hit = true; }
    }
    const n = Math.round(total + cur);
    return hit && n > 0 ? n : null;
  }
  async function heard(t) {
    setState('thinking', `“${t}”`);
    if (busy) return;
    const s = norm(t);
    const cmd = (re) => re.test(s);
    if (cmd(/^(stop|end|goodbye|bye|stop talking|thats all|thats it)\b/)) { me(t); endTalk(); return say('Okay. Tap the sound-wave button any time to talk again.', '', 200); }
    if (cmd(/^(pause|wait|hold on|one moment|give me a (minute|moment|second))\b/)) { me(t); setState('paused', 'Tap the circle when you’re ready.'); return speak('Okay, I’ll wait.'); }
    if (cmd(/\b(repeat|say (that|it) again|come again|pardon|what did you say)\b/)) return reAsk();
    if (cmd(/\b(what can you do|help me|^help$|what do i say)\b/)) { me(t); return abilities(); }
    if (cmd(/\b(my answers|review|read (them|my answers) back)\b/)) { me(t); return review(); }
    if (cmd(/\b(show me around|tour)\b/)) { me(t); ctl.innerHTML = ''; return startTour(); }
    if (cmd(/\b(payment plan|my plan)\b/) && !current) { me(t); return planAgain(); }
    if (cmd(/\b(contract|agreement)\b/) && current?.q.kind !== 'contract') { me(t); return agreementCard(); }
    // Questions the owner might ask, answered from what Aaron knows.
    const K = C.knowledge || {};
    const knows = async (text) => { me(t); await say(text, '', 300); return current ? reAsk() : ready(); };
    if (current?.q.kind !== 'plan' && cmd(/\b(call|phone|whatsapp|reach|contact|speak to|talk to) (aaron|him)\b|\baarons (number|phone)\b/)) { me(t); return contactCard(); }
    if (cmd(/\b(how much|cost|price|quote)\b.*\b(website|site|it all|you|aaron)\b|\bthe quote\b/)) return knows(K.quote || '');
    if (cmd(/\bwhen\b.*\b(launch|ready|finished|done|live)\b/)) return knows(K.launch || '');
    if (cmd(/\b(commitment|deposit|fifteen thousand|15000|15 000|15k)\b/)) return knows(K.commitment || '');
    if (cmd(/\bwhat (do i get|is included|am i getting)\b/)) return knows(K.included || '');
    if (cmd(/\bwhat (is|s) aaron doing\b|\bprogress\b|\bhow far\b/)) { me(t); return showWork(); }
    if (cmd(/\b(change|different|another) voice\b/)) { me(t); return chooseVoice(); }
    if (cmd(/\bwho are you\b/)) return knows(`I’m ${NAME}. I help ${C.designer} finish your website: I ask his questions, record your answers, and put your details on your website. Only you can see me.`);
    if (current) {
      const { q } = current;
      if (cmd(/\b(skip|pass|next question|dont know|not sure|later)\b/)) return answer(q, '', true);
      if (cmd(/\b(go back|change (my )?last|previous|undo)\b/) && current.prev) { userSays(t); return next(Q.indexOf(current.prev)); }
      let v = null;
      if (q.kind === 'agree') v = /^(yes|yeah|yep|yah|agreed|i agree|ok|okay|sure|thats right|correct|send it)\b/.test(s) ? choicesOf(q)[0] : /\b(change|different|no|not)\b/.test(s) ? choicesOf(q)[1] : null; // agreeing to pay needs a clear yes
      else if (q.kind === 'contract') v = /\b(signed|done|finished|i did)\b/.test(s) ? SIGN_CHOICES[0] : /\b(later|not now|tomorrow)\b/.test(s) ? SIGN_CHOICES[1] : /\b(question|ask|talk|call)\b/.test(s) ? SIGN_CHOICES[2] : null;
      else if (['choice', 'plan'].includes(q.kind)) v = matchChoice(t, choicesOf(q));
      else if (q.kind === 'price') { const n = toNumber(t); v = n ? String(n) : null; }
      else v = q.kind === 'long' ? t.charAt(0).toUpperCase() + t.slice(1) : t; // keep emails and @names exactly as heard
      if (v == null) {
        me(t);
        await say(q.kind === 'price' ? 'Sorry, I need the price as a number. For example: three thousand five hundred.' : `Sorry, which one? You can say ${choicesOf(q).map((c, n) => `${['one', 'two', 'three', 'four', 'five'][n]}: ${c}`).join('; ')}.`, '', 250);
        return listen();
      }
      return answer(q, v);
    }
    if (chipSet.length) {
      const pick = matchChoice(t, chipSet.map((c) => c[0])) || (/\b(yes|carry on|continue|start|go on|ready|lets go|ok|okay)\b/.test(s) && chipSet.find((c) => /carry on|start the questions/i.test(c[0]))?.[0]);
      const c = pick && chipSet.find((x) => x[0] === pick);
      if (c) return c[1](c[0]);
    }
    if (cmd(/\b(carry on|continue|next|start|ready|yes|lets go)\b/)) { userSays(t); return next(); }
    me(t);
    await say('Sorry, I didn’t catch that. Say “carry on” for the next question, or “help”.', '', 250);
    listen();
  }

  // ---------- speaking one answer into the text box (outside the voice conversation) ----------
  let dict = null;
  function micButton(box) {
    if (!Rec) return null;
    const b = el('button', 'mdsb-mic', ICON.mic);
    b.type = 'button';
    b.setAttribute('aria-label', 'Speak your answer');
    b.onclick = () => {
      if (dict) return stopDictation();
      if (talk) endTalk(true);
      const r = new Rec();
      dict = r;
      r.lang = S.lang || 'en-JM';
      r.interimResults = true;
      r.continuous = false;
      const start = box.value ? `${box.value.trim()} ` : '';
      r.onresult = (e) => {
        box.value = start + [...e.results].map((x) => x[0].transcript).join(' ');
        box.dispatchEvent(new Event('input'));
      };
      r.onerror = (e) => {
        if (e.error === 'language-not-supported') { S.lang = 'en-US'; save(); }
        if (e.error === 'not-allowed') bubble('mdsb-bot', 'To speak your answers, allow the microphone for this page in your phone’s settings. You can always type instead.');
      };
      r.onend = () => { if (dict === r) dict = null; b.classList.remove('on'); b.setAttribute('aria-label', 'Speak your answer'); };
      try {
        r.start();
        b.classList.add('on');
        b.setAttribute('aria-label', 'Stop listening');
      } catch { dict = null; }
    };
    return b;
  }
  function stopDictation() { const r = dict; dict = null; try { r?.stop(); } catch { /* already stopped */ } }

  // ---------- welcome, shown on the landing page the first time he arrives ----------
  let welcomeOn = false;
  function welcome() {
    if (welcomeOn) return;
    welcomeOn = true;
    panel.hidden = true;
    fab.hidden = true;
    const steps = (list, mark) => `<ol class="mdsb-wsteps">${list.map((s, n) => `<li class="mdsb-wfade" style="animation-delay:${0.5 + n * 0.3}s"><span>${mark === 'n' ? n + 1 : '✓'}</span><div><b>${s[0]}</b>${s[1]}</div></li>`).join('')}</ol>`;
    const SCENES = [
      { k: 'Hello', t: `Hi ${C.owner}`, html: `<div class="mdsb-whi mdsb-wfade" style="animation-delay:.4s">${FACE}<span><b>${esc(C.designer)}</b>Your web designer · ${esc(C.contact?.phone || '')}</span></div><p class="mdsb-wlead mdsb-wfade" style="animation-delay:.6s">I’m <b>${esc(NAME)}</b>. I help ${esc(C.designer)} finish your website the way you want it, and show you what he is working on.</p><p class="mdsb-wlead mdsb-wfade" style="animation-delay:1s">Take your time. Tap the arrow when you’re ready.</p>` },
      { k: 'How it works', t: 'Three easy steps', html: steps([['Look around', 'A one-minute tour of your website.'], ['Answer a few questions', 'Prices, flavours, delivery, your story, and how you’d like to pay for the website.'], ['It goes on your website', 'Your prices and details appear on your website by themselves.']], 'n') },
      { k: 'Talk or type', t: 'Just talk to me', html: steps([['Tap the sound-wave button', 'I read each question out loud and listen for your answer.'], ['Say it your way', '“Three thousand five hundred”, “both”, “the second one” — I understand.'], ['Say “skip”, “go back”, “repeat” or “stop”', 'Any time. Or type and tap instead, whatever is easier.']]) },
      { k: 'Good to know', t: 'No pressure', html: steps([['About 10 minutes', 'All at once, or a few questions at a time.'], ['Everything is saved', 'Every word is kept for Aaron, even if the signal drops.'], ['Only you see me', 'Customers see your normal website. The gold button is only on your phone.']]) },
      { k: 'Ready', t: 'Let’s finish your website', html: `<p class="mdsb-wlead mdsb-wfade" style="animation-delay:.5s">How would you like to start?</p><div class="mdsb-wctas mdsb-wfade" style="animation-delay:.8s">${Rec ? `<button class="mdsb-wcta" type="button" data-voice>${ICON.talk} Talk with ${esc(NAME)}</button>` : ''}<button class="mdsb-wcta ${Rec ? 'ghost' : ''}" type="button" data-type>Type and tap</button></div>` },
    ];
    const o = el('div', 'mdsb mdsb-wel');
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-label', `Welcome from ${NAME}`);
    o.innerHTML = `<div class="mdsb-wbg" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="mdsb-wtop"><span class="mdsb-serif">${esc(C.business)}</span><span class="mdsb-wcount"></span></div>
      <div class="mdsb-wstage"><div class="mdsb-wscene" aria-live="polite"></div></div>
      <div class="mdsb-wctl"><button class="mdsb-wround" type="button" data-b aria-label="Back">${ICON.back}</button><div class="mdsb-wbars"></div>
      <button class="mdsb-wround solid" type="button" data-n aria-label="Next">${ICON.send}</button><button class="mdsb-wskip" type="button" data-s>Skip</button></div>`;
    document.body.append(o);
    document.documentElement.classList.add('mdsb-lock');
    const scene = o.querySelector('.mdsb-wscene'), bars = o.querySelector('.mdsb-wbars'), count = o.querySelector('.mdsb-wcount');
    bars.innerHTML = SCENES.map((s) => `<button type="button" aria-label="Go to: ${esc(s.k)}"><i></i></button>`).join('');
    [...bars.children].forEach((b, n) => (b.onclick = () => show(n)));
    const words = (t) => esc(t).split(' ').map((w, n) => `<span class="mdsb-ww"><span style="animation-delay:${0.15 + n * 0.09}s">${w}</span></span>`).join(' ');
    let i = 0;
    function show(n) {
      i = Math.max(0, Math.min(SCENES.length - 1, n));
      const s = SCENES[i];
      scene.innerHTML = `<div class="mdsb-wkick mdsb-wfade">${esc(s.k)}</div><h2 class="mdsb-serif">${words(s.t)}</h2>${s.html}`;
      count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(SCENES.length).padStart(2, '0')}`;
      [...bars.children].forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('done', k < i); });
      o.querySelector('[data-b]').disabled = i === 0;
      o.querySelector('[data-n]').style.visibility = o.querySelector('[data-s]').style.visibility = i === SCENES.length - 1 ? 'hidden' : 'visible';
      scene.querySelector('[data-voice]')?.addEventListener('click', () => done(true));
      scene.querySelector('[data-type]')?.addEventListener('click', () => done(false));
      (scene.querySelector('.mdsb-wcta') || o.querySelector('[data-n]')).focus({ preventScroll: true });
    }
    o.querySelector('[data-b]').onclick = () => show(i - 1);
    o.querySelector('[data-n]').onclick = () => show(i + 1);
    o.querySelector('[data-s]').onclick = () => show(SCENES.length - 1);
    const keys = (e) => { if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); };
    addEventListener('keydown', keys);
    let x0 = null;
    o.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
    o.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 60) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
    function done(voice) {
      S.welcomed = true;
      save();
      removeEventListener('keydown', keys);
      o.classList.add('out');
      document.documentElement.classList.remove('mdsb-lock');
      setTimeout(() => o.remove(), reduce ? 0 : 700);
      welcomeOn = false;
      fab.hidden = false;
      record('me', voice ? '(chose to talk)' : '(chose to type and tap)');
      if (voice) startTalk(); // the tap allows the microphone and speech straight away
      else openPanel();
    }
    show(0);
  }

  // ---------- guided tour of the website ----------
  const STEPS = [
    { sel: 'header, .nav, nav', k: 'Your website', t: 'Welcome to your website', p: 'This is what your customers see. Your logo and name sit at the top, with the menu to every part of the page.' },
    { sel: '.tabbar, .links', k: 'Pages', t: 'Each part has its own page', p: 'Home, Menu, Order, Gallery, About and Contact each have their own page. On a phone, the bar at the bottom takes customers to any of them with one tap, and the gold button in the middle is Order.' },
    { sel: '.hero, #top, main section:first-of-type', k: 'First impression', t: 'Your welcome section', p: 'The first thing people see: your photos, what you make, and a button that takes them straight to the order form.' },
    { sel: '#order', k: 'Orders', t: 'Customers order here', p: 'They pick the desserts and how many, choose pickup or delivery, and say when they need it. Each order lands in your Google Sheet with an order number.' },
    { sel: '#order .price', k: 'Prices', t: 'Your prices go here by themselves', p: 'When you tell me a price, it appears here. You can also change it in the Menu tab of your Google Sheet, or tick “Sold out”.' },
    { sel: '#services', k: 'What you’re known for', t: 'Your specialities', p: 'Cheesecake loaves, cream cakes and custom desserts. Tell me if you want to change any of these.' },
    { sel: '#gallery', k: 'Photos', t: 'Your photos', p: 'Good photos sell desserts. Send Aaron new pictures any time, in daylight on a plain background if you can.' },
    { sel: '#contact', k: 'Contact', t: 'How customers reach you', p: 'Call and WhatsApp buttons go straight to your phone. Your area and hours show here once you tell me.' },
    { sel: '.mdsb-fab', k: 'Me', t: 'I’m always here', p: 'Tap this gold button any time to talk, answer questions or change an answer. Only you can see it; customers never do.' },
  ];
  let tourOn = false;
  let spot, tip, idx, steps;
  function target(s) {
    for (const sel of s.sel.split(',')) {
      const e = document.querySelector(sel.trim());
      if (e && e.getBoundingClientRect().height > 0) return e;
    }
    return null;
  }
  function startTour() {
    if (tourOn) return;
    steps = STEPS.filter((s) => target(s));
    if (!steps.length) return;
    stopListening();
    tourOn = true;
    S.toured = true;
    save();
    record(NAME, '(tour of the website)');
    panel.hidden = true;
    fab.classList.remove('open');
    spot = el('div', 'mdsb-spot');
    tip = el('div', 'mdsb mdsb-tip');
    tip.setAttribute('role', 'dialog');
    tip.setAttribute('aria-live', 'polite');
    document.body.append(spot, tip);
    idx = 0;
    showStep();
    addEventListener('resize', place);
    addEventListener('scroll', place, { passive: true });
    addEventListener('keydown', tourKeys);
  }
  function tourKeys(e) {
    if (e.key === 'Escape') endTour();
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  }
  function go(d) {
    const n = idx + d;
    if (n < 0) return;
    if (n >= steps.length) return endTour(true);
    idx = n;
    showStep();
  }
  async function showStep() {
    const s = steps[idx];
    const t = target(s);
    if (!t) return go(1);
    // Far jumps snap (a long smooth scroll would leave the highlight behind); short ones glide.
    const far = Math.abs(t.getBoundingClientRect().top) > innerHeight * 1.5;
    t.scrollIntoView({ behavior: reduce || far ? 'auto' : 'smooth', block: t.offsetHeight > innerHeight * 0.7 ? 'start' : 'center' });
    tip.innerHTML = `<div class="mdsb-tipin"><div class="mdsb-k">${esc(s.k)} · ${idx + 1} of ${steps.length}</div><h3 class="mdsb-serif">${esc(s.t)}</h3><p>${esc(s.p)}</p>
      <div class="mdsb-tipnav"><div class="mdsb-dots" aria-hidden="true">${steps.map((_, n) => `<i class="${n === idx ? 'on' : ''}"></i>`).join('')}</div>
      ${idx ? '<button class="mdsb-btn ghost" type="button" data-b>Back</button>' : '<button class="mdsb-btn ghost" type="button" data-x>Skip tour</button>'}
      <button class="mdsb-btn" type="button" data-n>${idx === steps.length - 1 ? 'Done' : 'Next'}</button></div></div>`;
    tip.querySelector('[data-n]').onclick = () => go(1);
    tip.querySelector('[data-b]')?.addEventListener('click', () => go(-1));
    tip.querySelector('[data-x]')?.addEventListener('click', () => endTour());
    tip.querySelector('[data-n]').focus({ preventScroll: true });
    speak(`${s.t}. ${s.p}`);
    await wait(450);
    place();
    setTimeout(place, 600); // after smooth scrolling settles
  }
  function place() {
    if (!tourOn) return;
    const t = target(steps[idx]);
    if (!t) return;
    const r = t.getBoundingClientRect();
    const pad = 8;
    const top = Math.max(6, r.top - pad), left = Math.max(6, r.left - pad);
    const h = Math.min(r.height + pad * 2, innerHeight - 12), w = Math.min(r.width + pad * 2, innerWidth - 12);
    Object.assign(spot.style, { top: `${top}px`, left: `${left}px`, width: `${w}px`, height: `${h}px` });
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let ty = top + h + 14;
    if (ty + th > innerHeight - 10) ty = top - th - 14;
    if (ty < 10) ty = innerHeight - th - 16; // tall sections: card sits at the bottom of the screen
    const tx = Math.min(Math.max(12, left + w / 2 - tw / 2), innerWidth - tw - 12);
    Object.assign(tip.style, { top: `${ty}px`, left: `${tx}px` });
  }
  async function endTour(finished = false) {
    tourOn = false;
    spot?.remove();
    tip?.remove();
    removeEventListener('resize', place);
    removeEventListener('scroll', place);
    removeEventListener('keydown', tourKeys);
    window.speechSynthesis?.cancel();
    openPanel();
    busy = true;
    await say(finished ? `That’s your website! Now a few questions so ${C.designer} can finish it.` : 'Okay! Shall we do the questions?', '', 400);
    busy = false;
    chips([['Start the questions', () => { userSays('Start the questions'); next(); }], ['Later', () => { userSays('Later'); later(); }]]);
  }

  // ---------- a little celebration ----------
  function celebrate() {
    if (reduce) return;
    const r = panel.getBoundingClientRect();
    for (let n = 0; n < 36; n++) {
      const s = el('i', 'mdsb-spark');
      s.style.left = `${r.left + r.width / 2}px`;
      s.style.top = `${r.top + 80}px`;
      s.style.background = ['#b8892f', '#e9c46a', '#f4d9d4', '#8fb8de', '#fff'][n % 5];
      s.style.setProperty('--dx', `${(Math.random() - 0.5) * 360}px`);
      s.style.setProperty('--dy', `${120 + Math.random() * 260}px`);
      s.style.setProperty('--r', `${Math.random() * 720}deg`);
      document.body.append(s);
      setTimeout(() => s.remove(), 1700);
    }
  }

  // ---------- arriving: the welcome first time, otherwise a gentle nudge ----------
  let hint = null;
  if (arriving && !S.welcomed) welcome();
  else if (S.startNow) setTimeout(openPanel, 600);
  else if (answeredCount() < active().length) {
    hint = el('div', 'mdsb mdsb-hint', `${greeting()}, ${esc(C.owner)} 👋 ${answeredCount() ? 'Tap me to carry on.' : 'Tap me to finish your website.'}`);
    document.body.append(hint);
    setTimeout(() => hint?.remove(), 9000);
  }
  delete S.startNow;
  save();
  flush();
  window.MDS_ASSISTANT_DEBUG = { state: () => S, flush, startTour, next, welcome, heard, toNumber, matchChoice, startTalk, endTalk, answer: (id, v) => answer(Q.find((q) => q.id === id), v) };
})();
