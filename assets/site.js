/* Merchant's Dessert Studio: shared script for every page */
// Intro: once per visit, skippable, skipped for the owner's assistant links and reduced motion.
(function () {
  const intro = document.getElementById('intro');
  const root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seen = false; try { seen = sessionStorage.getItem('mds-intro') === '1'; } catch (e) {}
  let done = false;
  function go(fast) {
    if (done) return; done = true;
    try { sessionStorage.setItem('mds-intro', '1'); } catch (e) {}
    root.classList.add('ready');
    if (!intro) return;
    if (fast) { intro.remove(); return; }
    intro.classList.add('out');
    setTimeout(() => intro.remove(), 1500);
  }
  if (!intro || seen || quiet || q.has('owner') || q.has('start') || location.hash) return go(true);
  document.body.style.overflow = 'hidden';
  const release = () => { document.body.style.overflow = ''; };
  const t = setTimeout(() => { release(); go(); }, 4900);
  intro.addEventListener('click', () => { clearTimeout(t); release(); go(); });
  addEventListener('keydown', function k(e) { if (!done) { clearTimeout(t); release(); go(); } removeEventListener('keydown', k); });
})();
// Hero slide counter follows the 6-second photo change.
(function () { const n = document.getElementById('hnum'); if (!n) return; let i = 0; setInterval(() => { i = (i + 1) % 3; n.textContent = '0' + (i + 1); }, 6000); })();
// Prices and sold-out items come live from the Google Sheet (Menu tab).
fetch("https://script.google.com/macros/s/AKfycbz3vD1w_YX2H81mrHbyB4JIVJnHR-_KDv_r-1Fl0m4lUpcM9c_gNng3BSctw4u2pAywWQ/exec?menu=1").then((r) => r.json()).then((m) => {
  document.querySelectorAll('[data-item]').forEach((p) => {
    const it = m.items.find((x) => x.name.toLowerCase() === p.dataset.item.toLowerCase());
    if (!it) return;
    p.textContent = it.price ? m.currency + it.price.toLocaleString('en-US', { minimumFractionDigits: it.price % 1 ? 2 : 0, maximumFractionDigits: 2 }) : 'Price on request';
    const card = p.closest('.mi');
    const qty = card && card.querySelector('input[type=number]');
    if (it.soldOut && qty) { qty.value = 0; qty.disabled = true; card.classList.add('out'); p.textContent += ' · Sold out'; }
  });
  // Details the owner gave his assistant appear on the site by themselves (Settings tab of the Sheet).
  const info = m.info || {};
  const order = document.getElementById('order');
  if (/^off$/i.test(info['Online ordering'] || '') && order) {
    const form = order.querySelector('form');
    if (form) form.hidden = true;
    const head = order.querySelector('.head');
    head.querySelector('.badge')?.remove();
    head.querySelector('h2').innerHTML = 'Online ordering <em>opens in March</em>';
    head.querySelector('p').innerHTML = 'Until then, message us on WhatsApp to order. <a href="https://wa.me/' + String(m.whatsapp || '18765987831').replace(/\D/g, '') + '">Message us</a>';
  }
  const how = info['Pickup or delivery'] || '';
  const radio = (v) => order && order.querySelector('input[name=fulfilment][value=' + v + ']');
  if (/pickup only/i.test(how) && radio('delivery')) { radio('delivery').closest('label').hidden = true; order.querySelector('textarea[name=address]')?.closest('label')?.setAttribute('hidden', ''); }
  if (/delivery only/i.test(how) && radio('pickup')) { radio('pickup').closest('label').hidden = true; radio('delivery').checked = true; }
  const note = (text) => { if (!order || !text) return; const s = document.createElement('small'); s.textContent = text; order.querySelector('.ofields .btn')?.before(s); };
  if (info['Notice needed']) note('Please order at least ' + info['Notice needed'] + ' ahead.');
  if (info['Delivery areas and fee'] && !/pickup only/i.test(how)) note('Delivery: ' + info['Delivery areas and fee']);
  if (info['Payment note']) { const pn = [...(order?.querySelectorAll('.ofields small') || [])].find((x) => /reference and the payment/.test(x.textContent)); if (pn) pn.textContent = info['Payment note']; }
  const list = document.querySelector('#contact ul');
  const add = (label, value) => { if (!list || !value) return; const li = document.createElement('li'); const sp = document.createElement('span'); sp.textContent = label; const p = document.createElement('p'); p.textContent = value; li.append(sp, p); list.append(li); };
  if (info['Area']) { const a = list?.querySelector('a[href*="maps"]'); if (a) { a.textContent = info['Area']; a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(info['Area'] + ', Jamaica'); } }
  add('Hours', info['Opening hours']);
  if (info['Social']) { const h = info['Social'].replace(/^@/, ''); if (list) { const li = document.createElement('li'); li.innerHTML = '<span>Instagram</span>'; const a = document.createElement('a'); a.href = 'https://instagram.com/' + encodeURIComponent(h); a.textContent = '@' + h; li.append(a); list.append(li); } }
  if (info['Our story']) { const ps = document.querySelectorAll('#about p'); const p = ps[ps.length - 1]; if (p) p.textContent = info['Our story']; }
  mdsExtras(m);
}).catch(() => {});

// ---------- Products and photos added from the admin page (Menu and Gallery tabs of the Sheet) ----------
function mdsExtras(m) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => (n ? m.currency + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : 'Price on request');
  const slug = (s) => 'x' + Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16);
  const items = (m.items || []).filter((it) => it.name);
  const onPage = (name) => [...document.querySelectorAll('.pgrid h3')].some((h) => h.textContent.trim().toLowerCase() === name.toLowerCase());
  // A photo uploaded for an item already on the page replaces its drawing or stock photo.
  document.querySelectorAll('.pgrid .prod').forEach((card) => {
    const it = items.find((x) => x.photo && x.name.toLowerCase() === card.querySelector('h3')?.textContent.trim().toLowerCase());
    if (!it) return;
    const img = document.createElement('img'); img.src = it.photo; img.alt = it.name; img.loading = 'lazy';
    (card.querySelector('img, .art'))?.replaceWith(img);
  });
  // New items: on the menu page (all of them) and the home page teaser (only while it has room).
  const grid = document.querySelector('.pgrid');
  const fresh = items.filter((it) => it.added && !it.soldOut && !onPage(it.name));
  if (grid && fresh.length) {
    const room = document.body.classList.contains('page-home') ? 0 : fresh.length;
    fresh.slice(0, room).forEach((it) => {
      const a = document.createElement('article'); a.className = 'prod hov rv in';
      a.innerHTML = (it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}" loading="lazy">` : `<div class="art" role="img" aria-label="${esc(it.name)}">${esc(it.name)}</div>`) +
        '<span class="tag">New</span>' + `<div><h3>${esc(it.name)}</h3><p>${esc(it.desc || '')}${it.price ? ' · ' + money(it.price) : ''}</p></div>`;
      grid.append(a);
    });
  }
  // ...and in the order form, so customers can order them.
  const menu = document.querySelector('#order .menu'), form = document.querySelector('#order form');
  if (menu && form) {
    items.filter((it) => it.added && !it.soldOut && ![...menu.querySelectorAll('[data-item]')].some((p) => p.dataset.item.toLowerCase() === it.name.toLowerCase())).forEach((it) => {
      const id = slug(it.name);
      const h = document.createElement('input'); h.type = 'hidden'; h.name = 'n_' + id; h.value = it.name; form.prepend(h);
      const d = document.createElement('div'); d.className = 'mi';
      d.innerHTML = `<h3>${it.photo ? `<img class="mic" src="${esc(it.photo)}" alt="" style="object-fit:cover;padding:0">` : ''}${esc(it.name)}</h3><p class="price" data-item="${esc(it.name)}">${money(it.price)}</p><p>${esc(it.desc || '')}</p>` +
        `<label class="qty">How many<input type="number" name="q_${id}" min="0" max="10" value="0" inputmode="numeric" aria-label="How many ${esc(it.name)}"></label>`;
      menu.append(d);
    });
    mdsSteppers();
  }
  // Gallery photos uploaded from the admin page come first.
  const g = document.querySelector('#gallery .grid');
  if (g && (m.gallery || []).length) {
    m.gallery.slice().reverse().forEach((p) => {
      const f = document.createElement('figure'); f.className = 'rvimg in';
      f.innerHTML = `<img src="${esc(p.photo)}" alt="${esc(p.caption || 'From our kitchen')}" loading="lazy">` + (p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : '');
      g.prepend(f);
    });
  }
}

// ---------- Order: big +/− buttons for thumbs, and a running total that follows you down the page ----------
function mdsSteppers() {
  const order = document.getElementById('order');
  if (!order) return;
  order.querySelectorAll('.mi .qty input[type=number]').forEach((inp) => {
    if (inp.closest('.step')) return;
    const wrap = document.createElement('span'); wrap.className = 'step';
    const btn = (t, d, l) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', l + ' ' + (inp.getAttribute('aria-label') || '').replace(/^How many /, '')); b.onclick = () => { inp.value = Math.max(0, Math.min(Number(inp.max) || 10, (Number(inp.value) || 0) + d)); inp.dispatchEvent(new Event('input', { bubbles: true })); }; return b; };
    const minus = btn('−', -1, 'One fewer'), plus = btn('+', 1, 'One more');
    inp.replaceWith(wrap); wrap.append(minus, inp, plus);
    const sync = () => { const v = Number(inp.value) || 0; minus.disabled = inp.disabled || v <= 0; plus.disabled = inp.disabled || v >= (Number(inp.max) || 10); inp.closest('.mi').classList.toggle('has', v > 0); };
    inp.addEventListener('input', sync); sync();
  });
  let bar = document.querySelector('.osum');
  if (!bar) {
    bar = document.createElement('div'); bar.className = 'osum'; bar.setAttribute('aria-live', 'polite');
    bar.innerHTML = '<span></span><b></b><a href="#details">Your details</a>';
    document.body.append(bar);
    const f = order.querySelector('.ofields'); if (f) f.id = 'details';
    order.addEventListener('input', total);
    new IntersectionObserver(([e]) => { bar.dataset.near = e.isIntersecting ? '1' : ''; total(); }, { rootMargin: '0px 0px -30% 0px' }).observe(order.querySelector('.ofields') || order);
  }
  function total() {
    let n = 0, sum = 0, unknown = false;
    order.querySelectorAll('.mi').forEach((mi) => {
      const q = Number(mi.querySelector('input[type=number]')?.value) || 0;
      if (!q) return;
      n += q;
      const p = Number((mi.querySelector('.price')?.textContent.match(/[\d,]+(\.\d+)?/) || [''])[0].replace(/,/g, ''));
      if (p) sum += p * q; else unknown = true;
    });
    bar.querySelector('span').textContent = n + (n === 1 ? ' item' : ' items');
    bar.querySelector('b').textContent = sum ? 'J$' + sum.toLocaleString('en-US', { minimumFractionDigits: sum % 1 ? 2 : 0, maximumFractionDigits: 2 }) + (unknown ? ' +' : '') : 'To confirm';
    bar.classList.toggle('on', n > 0 && !bar.dataset.near);
  }
  total();
}
mdsSteppers();
