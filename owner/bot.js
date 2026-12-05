/*
 * The owner's assistant for Merchant's Dessert Studio.
 *
 * A floating button that only the owner sees (opened from assistant.html, or with ?owner=1). It gives a guided tour of
 * the website, then asks the questions Aaron needs, one at a time. Answers can be typed, tapped or spoken, and each one
 * is saved on the phone first and then sent to the Google Sheet (Apps Script). If the phone is offline or the Sheet is
 * not ready, answers wait and are sent again later. Customers never see any of this.
 */
(() => {
  const C = window.MDS_ASSISTANT;
  if (!C) return;
  const KEY = 'mds-owner-v1';
  const params = new URLSearchParams(location.search);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let S = load();
  if (params.get('owner') === '1') S.owner = true;
  if (params.get('owner') === '0') S.owner = false;
  if (!S.owner) { save(); return; }
  S.answers = S.answers || {};
  S.outbox = S.outbox || [];
  S.session = S.session || Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  save();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: works for this visit */ } }

  const Q = C.questions;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ICON = {
    whisk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 13v8"/><path d="M12 13c-3.5 0-5-3.5-5-6.5S9 2 12 2s5 1.5 5 4.5-1.5 6.5-5 6.5z"/><path d="M12 13c-1.6 0-2.4-3-2.4-6S10.6 2 12 2"/><path d="M12 13c1.6 0 2.4-3 2.4-6S13.4 2 12 2"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  };

  // ---------- sending answers to the Google Sheet, with a retry queue ----------
  let flushing = false;
  async function flush() {
    if (flushing || !S.outbox.length || !navigator.onLine) return;
    flushing = true;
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
    } catch {
      // Offline or the Sheet is not reachable: the answers are safe on this phone and go later.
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
  addEventListener('online', flush);
  setInterval(flush, 30000);

  // ---------- floating button ----------
  const fab = el('button', 'mdsb mdsb-fab', ICON.whisk);
  fab.type = 'button';
  fab.setAttribute('aria-label', 'Open your website assistant');
  fab.setAttribute('aria-expanded', 'false');
  const badge = el('span', 'mdsb-badge');
  fab.append(badge);
  document.body.append(fab);
  const answeredCount = () => Q.filter((q) => S.answers[q.id]?.value || S.answers[q.id]?.skipped).length;
  function renderBadge() {
    const left = Q.length - answeredCount();
    badge.textContent = left;
    badge.hidden = left === 0;
    if (prog) prog.style.width = `${Math.round((answeredCount() / Q.length) * 100)}%`;
  }

  // ---------- panel ----------
  const panel = el('section', 'mdsb mdsb-panel');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Website assistant');
  panel.innerHTML = `<div class="mdsb-head"><div class="mdsb-top"><div class="mdsb-av" aria-hidden="true">${ICON.whisk}</div>
    <div class="mdsb-title"><b class="mdsb-serif">Your website assistant</b><span>${esc(C.business)} · for ${esc(C.owner)} only</span></div>
    <button class="mdsb-icon" type="button" data-say aria-pressed="${S.speak ? 'true' : 'false'}" aria-label="Read questions out loud">${ICON.sound}</button>
    <button class="mdsb-icon" type="button" data-more aria-label="More options" aria-haspopup="true">${ICON.more}</button>
    <button class="mdsb-icon" type="button" data-close aria-label="Close">${ICON.close}</button></div>
    <div class="mdsb-prog" aria-hidden="true"><i></i></div></div>
    <div class="mdsb-log" aria-live="polite"></div><div class="mdsb-ctl"></div>`;
  document.body.append(panel);
  const log = panel.querySelector('.mdsb-log');
  const ctl = panel.querySelector('.mdsb-ctl');
  const prog = panel.querySelector('.mdsb-prog i');
  renderBadge();

  let busy = false; // one conversation step at a time, so double taps never skip a question
  function openPanel() {
    panel.hidden = false;
    fab.classList.add('open');
    fab.setAttribute('aria-expanded', 'true');
    hint?.remove();
    if (!log.childElementCount) greet();
  }
  function closePanel() {
    panel.hidden = true;
    fab.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    stopListening();
    window.speechSynthesis?.cancel();
    fab.focus();
  }
  fab.onclick = () => (panel.hidden ? openPanel() : closePanel());
  panel.querySelector('[data-close]').onclick = closePanel;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden && !tourOn) closePanel(); });
  const sayBtn = panel.querySelector('[data-say]');
  sayBtn.onclick = () => {
    S.speak = !S.speak;
    save();
    sayBtn.setAttribute('aria-pressed', String(!!S.speak));
    if (!S.speak) window.speechSynthesis?.cancel();
  };
  panel.querySelector('[data-more]').onclick = (e) => {
    e.stopPropagation();
    const old = panel.querySelector('.mdsb-menu');
    if (old) return old.remove();
    const m = el('div', 'mdsb-menu');
    m.setAttribute('role', 'menu');
    [['🧭', 'Take the tour again', () => startTour()], ['📝', 'See my answers', () => review()], ['❓', 'Go to the next question', () => next()],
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
  function speak(text) {
    if (!S.speak || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/<[^>]+>/g, ''));
    u.lang = 'en-GB';
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }
  // The assistant "types", then the words rise in one by one.
  async function say(text, small = '', pause = 700) {
    const b = bubble('mdsb-bot', '<span class="mdsb-typing" aria-label="typing"><i></i><i></i><i></i></span>');
    await wait(pause);
    const words = esc(text).split(' ').map((w, n) => (reduce ? w : `<span class="mdsb-word" style="animation-delay:${Math.min(n * 30, 900)}ms">${w}</span>`)).join(' ');
    b.innerHTML = words + (small ? `<small>${esc(small)}</small>` : '');
    scrollDown();
    speak(`${text}. ${small}`);
    return b;
  }
  function me(text, id, skipped = false) {
    const b = bubble('mdsb-me', `${skipped ? '<span class="mdsb-skip">Skipped for now</span>' : esc(text)}${id && !skipped ? `<span class="mdsb-st" data-st="${esc(id)}">${S.answers[id]?.sent ? 'Saved ✓' : navigator.onLine ? 'Saving…' : 'Saved on this phone, sends when online'}</span>` : ''}`);
    return b;
  }
  function markSent(id) { log.querySelectorAll(`[data-st="${CSS.escape(id)}"]`).forEach((s) => (s.textContent = 'Saved ✓')); }
  function chips(list) {
    ctl.innerHTML = '';
    const wrap = el('div', 'mdsb-chips');
    list.forEach(([label, fn], n) => {
      const b = el('button', 'mdsb-chip', esc(label));
      b.type = 'button';
      b.style.animationDelay = `${n * 70}ms`;
      b.onclick = () => { if (busy) return; fn(label); };
      wrap.append(b);
    });
    ctl.append(wrap);
    wrap.querySelector('button')?.focus({ preventScroll: true });
  }
  const firstOpen = () => answeredCount() === 0 && !S.toured;

  async function greet() {
    busy = true;
    if (firstOpen()) {
      await say(`Hi ${C.owner}! I’m your website assistant.`, '', 400);
      await say(`I help ${C.designer} finish your website the way you want it. I can show you around first, or we can go straight to the questions.`, 'It takes about 10 minutes. You can skip anything and stop any time. Your answers are saved as you go.');
      busy = false;
      chips([['Show me around (1 min)', () => { userSays('Show me around'); startTour(); }], ['Start the questions', () => { userSays('Start the questions'); next(); }], ['Later', () => { userSays('Later'); later(); }]]);
    } else {
      const done = answeredCount();
      await say(done >= Q.length ? `Welcome back, ${C.owner}! You’ve answered everything. Thank you!` : `Welcome back, ${C.owner}! ${done} of ${Q.length} done.`, done >= Q.length ? 'You can look over your answers or change any of them.' : 'Shall we carry on where you left off?', 400);
      busy = false;
      chips(done >= Q.length
        ? [['See my answers', () => review()], ['Take the tour', () => startTour()]]
        : [['Carry on', () => { userSays('Carry on'); next(); }], ['See my answers', () => review()], ['Take the tour', () => startTour()]]);
    }
  }
  function userSays(t) { me(t); ctl.innerHTML = ''; }
  async function later() {
    busy = true;
    await say('No problem. Tap the gold button any time and I’ll pick up where we stopped.', '', 500);
    busy = false;
    await wait(1400);
    closePanel();
  }

  // The next question nobody has answered or skipped yet; skipped ones come back at the end.
  function nextIndex() {
    const open = Q.findIndex((q) => !S.answers[q.id]?.value && !S.answers[q.id]?.skipped);
    if (open >= 0) return open;
    return Q.findIndex((q) => !S.answers[q.id]?.value && !q.optional && !S.answers[q.id]?.revisited);
  }
  async function next(index) {
    if (busy) return;
    busy = true;
    stopListening();
    const i = index ?? nextIndex();
    if (i < 0) { busy = false; return finish(); }
    const q = Q[i];
    const revisit = S.answers[q.id]?.skipped && index == null;
    if (revisit) { S.answers[q.id].revisited = true; save(); await say('One you skipped earlier:', '', 300); }
    await say(q.ask, q.context);
    busy = false;
    askFor(q, i);
  }

  function askFor(q, i) {
    ctl.innerHTML = '';
    const skip = el('button', 'mdsb-link', q.optional ? 'Skip' : 'Skip for now');
    skip.type = 'button';
    skip.onclick = () => answer(q, '', true);
    const back = el('button', 'mdsb-link', 'Change my last answer');
    back.type = 'button';
    const prev = Q.slice(0, i).reverse().find((x) => S.answers[x.id]?.value);
    back.hidden = !prev;
    back.onclick = () => { if (!busy) { userSays('I want to change my last answer'); next(Q.indexOf(prev)); } };
    const links = el('div', 'mdsb-links');
    links.append(back, skip);

    if (q.kind === 'choice') {
      chips(q.choices.map((c) => [c, () => answer(q, c)]));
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
    box.focus({ preventScroll: true });
  }

  async function answer(q, value, skipped = false) {
    if (busy) return;
    busy = true;
    stopListening();
    ctl.innerHTML = '';
    if (S.draft) delete S.draft[q.id];
    if (skipped) {
      S.answers[q.id] = { ...S.answers[q.id], skipped: true };
      save();
      me('', q.id, true);
    } else {
      S.answers[q.id] = { value, skipped: false, sent: false, at: Date.now() };
      save();
      me(value, q.id);
      queue(q, value);
    }
    renderBadge();
    const done = answeredCount();
    if (!skipped && [5, 10, 15].includes(done)) await say(['Great, that’s 5 done!', 'Halfway there, nice work!', 'Nearly finished!'][[5, 10, 15].indexOf(done)], '', 450);
    busy = false;
    next();
  }

  async function finish() {
    busy = true;
    ctl.innerHTML = '';
    const missing = Q.filter((q) => !S.answers[q.id]?.value && !q.optional).length;
    await say(missing ? `That’s everything for now, ${C.owner}. Thank you!` : `All done, ${C.owner}! Thank you!`, missing ? `${missing} question${missing === 1 ? ' is' : 's are'} still open. Tap the gold button any time to answer ${missing === 1 ? 'it' : 'them'}.` : `${C.designer} has your answers and will finish your website with them.`);
    if (!missing) celebrate();
    busy = false;
    chips([['See my answers', () => review()], ['Close', () => closePanel()]]);
    flush();
  }

  function review() {
    log.querySelector('.mdsb-review')?.closest('.mdsb-b')?.remove();
    const b = bubble('mdsb-bot', '<b>Your answers</b>');
    b.style.maxWidth = '100%';
    const list = el('ul', 'mdsb-review');
    Q.forEach((q, i) => {
      const a = S.answers[q.id];
      const li = el('li', '', `<b>${esc(q.ask)}</b>${a?.value ? esc(a.value) : '<i>Not answered yet</i>'}`);
      const edit = el('button', 'mdsb-link', a?.value ? 'Change' : 'Answer');
      edit.type = 'button';
      edit.onclick = () => { if (!busy) next(i); };
      li.prepend(edit);
      list.append(li);
    });
    b.append(list);
    scrollDown();
  }

  function hideForGood() {
    if (!confirm('Hide the assistant on this phone? Open your assistant link again to bring it back.')) return;
    S.owner = false;
    save();
    closePanel();
    fab.remove();
    panel.remove();
  }

  // ---------- voice answers (where the phone supports it) ----------
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function micButton(box) {
    if (!Rec) return null;
    const b = el('button', 'mdsb-mic', ICON.mic);
    b.type = 'button';
    b.setAttribute('aria-label', 'Speak your answer');
    b.onclick = () => {
      if (rec) return stopListening();
      rec = new Rec();
      rec.lang = 'en-JM';
      rec.interimResults = true;
      rec.continuous = false;
      const start = box.value ? `${box.value.trim()} ` : '';
      rec.onresult = (e) => {
        box.value = start + [...e.results].map((r) => r[0].transcript).join(' ');
        box.dispatchEvent(new Event('input'));
      };
      rec.onerror = (e) => {
        if (e.error === 'language-not-supported') { rec = null; b.classList.remove('on'); return; }
        if (e.error === 'not-allowed') bubble('mdsb-bot', 'To speak your answers, allow the microphone for this page in your phone’s settings. You can always type instead.');
      };
      rec.onend = () => { rec = null; b.classList.remove('on'); b.setAttribute('aria-label', 'Speak your answer'); };
      try {
        rec.start();
        b.classList.add('on');
        b.setAttribute('aria-label', 'Stop listening');
      } catch { rec = null; }
    };
    return b;
  }
  function stopListening() { try { rec?.stop(); } catch { /* already stopped */ } rec = null; }

  // ---------- guided tour of the website ----------
  const STEPS = [
    { sel: 'header, .nav, nav', k: 'Your website', t: 'Welcome to your website', p: 'This is what your customers see. Your logo and name sit at the top, with the menu to every part of the page.' },
    { sel: '.hero, #top, main section:first-of-type', k: 'First impression', t: 'Your welcome section', p: 'The first thing people see: your photo, what you make, and an “Order now” button that takes them straight to the order form.' },
    { sel: '#order', k: 'Orders', t: 'Customers order here', p: 'They pick the desserts and how many, choose pickup or delivery, and say when they need it. Each order lands in your Google Sheet with an order number.' },
    { sel: '#order .price', k: 'Prices', t: 'Prices come from your Sheet', p: 'Change a price in the Menu tab of your Google Sheet and it changes here. Tick “Sold out” and customers can’t order that item.' },
    { sel: '#services', k: 'What you’re known for', t: 'Your specialities', p: 'Cheesecake loaves, cream cakes and custom desserts. Tell me if you want to change any of these.' },
    { sel: '#gallery', k: 'Photos', t: 'Your photos', p: 'Good photos sell desserts. Send Aaron new pictures any time, in daylight on a plain background if you can.' },
    { sel: '#contact', k: 'Contact', t: 'How customers reach you', p: 'Call and WhatsApp buttons go straight to your phone.' },
    { sel: '.mdsb-fab', k: 'Me', t: 'I’m always here', p: 'Tap this gold button any time to answer questions or change an answer. Only you can see it; customers never do.' },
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
    tourOn = true;
    S.toured = true;
    save();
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
    if (log.childElementCount) {
      busy = true;
      await say(finished ? 'That’s your website! Now a few questions so Aaron can finish it.' : 'Okay! Shall we do the questions?', '', 400);
      busy = false;
      chips([['Start the questions', () => { userSays('Start the questions'); next(); }], ['Later', () => { userSays('Later'); later(); }]]);
    }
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

  // ---------- first visit: a gentle nudge, or straight in when coming from the welcome page ----------
  let hint = null;
  if (params.get('start') === '1') {
    history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(() => { openPanel(); }, 600);
  } else if (answeredCount() < Q.length) {
    hint = el('div', 'mdsb mdsb-hint', `Hi ${esc(C.owner)} 👋 ${answeredCount() ? 'Tap me to carry on.' : 'Tap me to finish your website.'}`);
    document.body.append(hint);
    setTimeout(() => hint?.remove(), 9000);
  }
  flush();
  window.MDS_ASSISTANT_DEBUG = { state: () => S, flush, startTour, next, answer: (id, v) => answer(Q.find((q) => q.id === id), v) };
})();
