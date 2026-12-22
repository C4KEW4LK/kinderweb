// kinderweb shared page script: session, top bar, permissions, heartbeat,
// gentle wind-down, satchel star, Pinboard badge, pocket critters and treasures.
// Pages include catalog.js then this file, and set on <body>:
//   data-page="<catalog id>"   which page this is
//   data-public="1"            no login needed (login, parent)
//   data-bar="none"            no top bar (full-screen pages)
(function () {
  const C = window.KN_CATALOG;
  const body = document.body;
  const pageId = body.dataset.page || '';
  const isPublic = body.dataset.public === '1';
  const site = C.sites.find((s) => s.id === pageId);
  const listeners = [];
  const closingHooks = [];
  let me = null;
  let readyResolve;
  const ready = new Promise((r) => (readyResolve = r));

  // Tell the dongle this device has arrived, so its "am I online?" check passes and it stays on the
  // Wi-Fi. Not inside Android's sign-in window ("; wv)"), which closes itself the moment that
  // check passes and would take kinderweb away; Chrome does it as soon as it opens a page.
  if (!/; wv\)/.test(navigator.userAgent)) fetch('/api/accept', { method: 'POST' }).catch(() => {});

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  async function api(path, data, opts = {}) {
    const init = { credentials: 'same-origin', headers: {} };
    if (data instanceof Blob || typeof data === 'string') {
      init.method = 'POST';
      init.body = data;
      init.headers['Content-Type'] = opts.type || 'application/octet-stream';
    } else if (data) {
      init.method = 'POST';
      init.body = new URLSearchParams(data);
    }
    const res = await fetch(path, init);
    let json = null;
    try { json = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const err = new Error((json && json.error) || res.statusText);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  function toast(msg, ms = 2200) {
    const t = el(`<div class="kn-toast">${msg}</div>`);
    body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  // Simple modal. buttons: [{t, cls, v}] ; resolves with the clicked v.
  function dialog(html, buttons = [{ t: 'OK', v: true }]) {
    return new Promise((resolve) => {
      const o = el(`<div class="kn-overlay"><div class="kn-dialog">${html}<div class="row" style="justify-content:center;margin-top:16px"></div></div></div>`);
      const row = o.querySelector('.row');
      buttons.forEach((b) => {
        const btn = el(`<button class="btn ${b.cls || ''}">${b.t}</button>`);
        btn.onclick = () => {
          const input = o.querySelector('input,textarea');
          o.remove();
          resolve(b.v === 'input' ? (input ? input.value : '') : b.v);
        };
        row.appendChild(btn);
      });
      o.addEventListener('keydown', (e) => {
        const btns = row.querySelectorAll('button');
        if (e.key === 'Enter') { e.preventDefault(); btns[btns.length - 1].click(); }
        if (e.key === 'Escape' && btns.length > 1) btns[0].click();
      });
      body.appendChild(o);
      const input = o.querySelector('input');
      if (input) input.focus(); else o.querySelector('.row button:last-child').focus();
    });
  }

  // Seeded random, so everyone sees the same "daily" things.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function today() {
    return Math.floor((Date.now() / 60000 - new Date().getTimezoneOffset()) / 1440);
  }
  function shuffle(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function allowed(s) {
    if (!me || !s) return true;
    if (s.w && !(me.wings & C.wings[s.w].bit)) return false;
    if (s.perm && !(me.wings & s.perm)) return false;
    return true;
  }

  // The Wishing Well: three corners of kinderweb, the same for everyone each day.
  function well(day = today()) {
    const pool = C.sites.filter((s) => s.w && s.id !== 'games' && allowed(s));
    return shuffle(pool, rng(day * 7919 + 17)).slice(0, 3);
  }

  // Pet mood: hunger falls to 0 over a day, fun over 12 hours.
  function petMood(p, nowSec) {
    const now = nowSec || Math.floor(Date.now() / 1000);
    const food = Math.max(0, Math.round(100 - ((now - p.fed) / 86400) * 100));
    const fun = Math.max(0, Math.round(100 - ((now - p.played) / 43200) * 100));
    const avg = (food + fun) / 2;
    const face = avg > 70 ? 'happy' : avg > 35 ? 'okay' : 'sad';
    return { food, fun, face };
  }

  function minutesText(sec) {
    const m = Math.ceil(sec / 60);
    return m <= 1 ? '1 minute' : `${m} minutes`;
  }

  // ---------- top bar ----------
  function buildBar() {
    if (body.dataset.bar === 'none') return;
    const logo = 'kinderweb'.split('').map((c) => `<span>${c}</span>`).join('');
    const bar = el(`<header class="kn-bar">
      <a class="home" href="/" title="Home"><span style="font-size:24px">🏠</span><span class="kn-logo">${logo}</span></a>
      ${pageId === 'home' ? '' : '<button class="kn-back" title="Go back">⬅ Back</button>'}
      <div class="where">${site ? esc(site.i + ' ' + site.t) : pageId === 'home' ? '' : esc(document.title)}</div>
      <span class="kn-timepill" hidden></span>
      <button class="kn-btn-round kn-star" title="Save to my satchel" hidden>☆</button>
      <a class="kn-btn-round kn-notes" href="pinboard.html" title="The Pinboard" hidden>📌<span class="kn-badge" hidden></span></a>
      <button class="kn-avatar kn-me" title="Me" hidden></button>
      <div class="kn-menu">
        <a href="satchel.html">👜 My Satchel</a>
        <a href="pets.html" class="m-pets">🐾 My Pets</a>
        <a href="passport.html">🛂 My Passport</a>
        <a href="gallery.html" class="m-gal">🖼️ Gallery</a>
        <a href="album.html">📸 Family Album</a>
        <button class="kn-logout">👋 Change user</button>
      </div>
    </header>`);
    body.prepend(bar);
    const menu = $('.kn-menu', bar);
    $('.kn-me', bar).onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
    document.addEventListener('click', () => menu.classList.remove('open'));
    $('.kn-logout', bar).onclick = async () => { await api('/api/logout', {}); location.href = '/'; };
    $('.kn-star', bar).onclick = toggleStar;
    const back = $('.kn-back', bar);
    // Back to the kinderweb page before this one; home if there wasn't one (a new tab, or arrived from elsewhere).
    const cameFromHere = document.referrer.startsWith(location.origin + '/');
    // A page with views of its own (a museum exhibit) can handle Back first, by setting KN.onBack to return true.
    if (back) back.onclick = () => (window.KN.onBack && window.KN.onBack()) || (cameFromHere ? history.back() : (location.href = '/'));
  }

  function updateBar() {
    if (!me) return;
    const bar = $('.kn-bar');
    if (!bar) return;
    const av = $('.kn-me', bar);
    av.hidden = false;
    av.textContent = me.avatar || '🙂';
    av.style.background = me.color;
    const pinBtn = $('.kn-notes', bar);
    pinBtn.hidden = !(me.wings & 16);
    const badge = $('.kn-badge', bar);
    badge.hidden = !me.unread;
    badge.textContent = me.unread > 9 ? '9+' : me.unread;
    $('.m-pets', bar).hidden = !(me.wings & 64);
    $('.m-gal', bar).hidden = !(me.wings & 32);
    const star = $('.kn-star', bar);
    star.hidden = !pageId || pageId === 'home' || pageId === 'satchel';
    const saved = me.satchel.some((b) => b.url === here());
    star.textContent = saved ? '★' : '☆';
    star.classList.toggle('on', saved);
    const pill = $('.kn-timepill', bar);
    if (me.mode === 'warn') {
      pill.hidden = false;
      pill.textContent = `⏳ ${Math.ceil(me.left / 60)} min`;
    } else pill.hidden = true;
  }

  function here() {
    return location.pathname.replace(/^\//, '') + location.search + (body.dataset.hashInUrl ? location.hash : '');
  }

  async function toggleStar() {
    const url = here();
    const saved = me.satchel.some((b) => b.url === url);
    const title = (site ? site.t : document.title).slice(0, 38);
    const icon = site ? site.i : '⭐';
    try {
      await api('/api/satchel', { op: saved ? 'del' : 'add', url, title, icon });
      if (saved) me.satchel = me.satchel.filter((b) => b.url !== url);
      else me.satchel.push({ url, title, icon });
      updateBar();
      toast(saved ? 'Taken out of your satchel' : '👜 Saved to your satchel!');
    } catch (e) {
      toast(e.status === 409 ? 'Your satchel is full! Take something out first.' : 'Could not save that');
    }
  }

  // ---------- permissions ----------
  function gate() {
    if (!site || allowed(site)) return false;
    const o = el(`<div class="kn-overlay" style="background:var(--bg)"><div class="kn-dialog">
      <div class="big">🚧</div><h2>This part is closed</h2>
      <p class="muted">A grown-up has switched this off for now.</p>
      <a class="btn" href="/" style="display:inline-block;text-decoration:none">Go home</a></div></div>`);
    body.appendChild(o);
    return true;
  }

  // ---------- time limits ----------
  let bannerShown = false;
  let lastMinuteShown = false;
  let restTimer = null;
  function handleTime() {
    if (me.mode === 'warn' && !bannerShown) {
      bannerShown = true;
      const pet = me.pets[0] ? C.pets[me.pets[0].kind] : null;
      const who = pet ? `${pet.e} ${esc(me.pets[0].name || pet.n)} says: ` : '⏳ ';
      showBanner(`${who}kinderweb closes in ${minutesText(me.left)}. Time to find a good stopping place!`);
    }
    if (me.mode === 'warn' && me.left <= 60 && !lastMinuteShown) {
      lastMinuteShown = true;
      closingHooks.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
      showBanner('🌙 One minute left: save anything you are making!');
    }
    if (me.mode !== 'closed' && (restTimer || $('.kn-rest'))) {  // a grown-up gave more time or changed the hours
      clearTimeout(restTimer); restTimer = null;
      $('.kn-rest')?.remove();
      $('.kn-banner')?.remove();
      bannerShown = lastMinuteShown = false;
    }
    if (me.mode === 'closed' && !restTimer && !$('.kn-rest')) {
      closingHooks.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
      // A little grace so nobody loses a half-finished drawing.
      const grace = body.dataset.grace === '0' ? 0 : 60;
      if (grace) showBanner(`🌙 kinderweb is going to sleep. You have ${grace} seconds to save your work.`);
      restTimer = setTimeout(rest, grace * 1000);
    }
  }

  function showBanner(text) {
    const old = $('.kn-banner');
    if (old) old.remove();
    const b = el(`<div class="kn-banner"><span>${text}</span><button class="btn alt" style="padding:6px 12px">OK</button></div>`);
    $('button', b).onclick = () => b.remove();
    body.appendChild(b);
  }

  function rest() {
    const why = me.why === 'limit' ? "You've used all your kinderweb time for today." : "kinderweb's open hours are over for now.";
    const pet = me.pets[0] ? C.pets[me.pets[0].kind] : null;
    const r = el(`<div class="kn-rest"><div>
      <div class="moon">🌙</div>
      <h1>kinderweb is resting</h1>
      <p style="font-size:19px;opacity:.85">${why}</p>
      ${pet ? `<p style="font-size:44px;margin:10px 0 0">${pet.e}💤</p><p style="opacity:.8">${esc(me.pets[0].name || pet.n)} is sleeping too. See you next time!</p>` : '<p style="opacity:.8">See you next time!</p>'}
      <p style="margin-top:28px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn alt kn-switch">Change user</button><a class="btn alt" href="/parent.html" target="_blank" style="text-decoration:none">Grown-ups</a></p>
    </div></div>`);
    $('.kn-switch', r).onclick = async () => { await api('/api/logout', {}); location.href = '/'; };
    body.appendChild(r);
  }

  // ---------- heartbeat ----------
  // A pop-up when a new note arrives for this kid. The Pinboard shows notes anyway, so not there.
  // Checks only when the unread count changes, and remembers the newest note it showed.
  let lastUnread = -1;
  async function noteAlert() {
    if (!me || !(me.wings & 16) || me.unread === lastUnread) return;
    lastUnread = me.unread;
    if (!me.unread) return;
    const d = await api('/api/notes?peek=1').catch(() => null);
    const m = d && d.msgs.filter((n) => n.from !== me.id).pop();
    if (!m) return;
    const key = 'kn-noteSeen-' + me.id;
    const seen = +localStorage.getItem(key) || 0;
    localStorage.setItem(key, m.id);
    if (m.id <= seen || pageId === 'pinboard') return;
    const k = (me.kids || []).find((x) => x.id === m.from);
    const name = k ? esc(k.avatar + ' ' + k.name) : 'Someone';
    const parent = m.re && d.msgs.find((n) => n.id === m.re);
    const what = parent && parent.from === me.id ? `${name} replied to your note` : m.to ? `A secret note from ${name}` : `New note from ${name}`;
    const text = m.text.length > 70 ? m.text.slice(0, 68) + '…' : m.text;
    $('.kn-notealert') && $('.kn-notealert').remove();
    const a = el(`<a class="kn-notealert" href="pinboard.html"><b>📌 ${what}</b><span>${m.sticker ? esc(m.sticker) + ' ' : ''}${esc(text)}${m.link ? ' 🔗' : ''}</span></a>`);
    body.appendChild(a);
    setTimeout(() => a.remove(), 9000);
  }

  async function beat() {
    try {
      const tz = new Date().getTimezoneOffset();
      me = await api(`/api/me?t=${Date.now()}&tz=${tz}`);
      updateBar();
      noteAlert();
      if (pageId !== 'parent') handleTime();
      listeners.forEach((f) => f(me));
      return me;
    } catch (e) {
      if (e.status === 401 && !isPublic) {
        location.href = '/?next=' + encodeURIComponent(here());
      }
      return null;
    }
  }

  // ---------- treasures ----------
  function wireEggs(root = document) {
    root.querySelectorAll('.egg:not([data-wired])').forEach((egg) => {
      egg.dataset.wired = '1';
      egg.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!me) return;
        const n = +egg.dataset.egg;
        const t = C.treasures[n];
        try {
          const r = await api('/api/egg', { n });
          if (r.fresh) {
            dialog(`<div class="big">${t.e}</div><h2>You found a treasure!</h2><p>The <b>${t.n}</b> is in your satchel's treasure chest.</p>
              <p class="muted">${countBits(r.eggs)} of ${C.treasures.length} treasures found</p>`, [{ t: 'Yay!', v: 1 }]);
            me.eggs = r.eggs;
          } else toast(`${t.e} You already found the ${t.n}!`);
        } catch (err) { /* offline */ }
      });
    });
  }
  function countBits(n) { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; }

  // ---------- pocket critters ----------
  function petPeek() {
    if (!me || !(me.wings & 64)) return;
    const kind = C.pets.findIndex((p) => p.home === pageId);
    if (kind < 0 || me.pets.some((p) => p.kind === kind)) return;
    const pet = C.pets[kind];
    const side = ['bottom', 'left', 'right'][Math.floor(Math.random() * 3)];
    const b = el(`<button class="kn-peek ${side}" title="Who's that?">${pet.e}</button>`);
    if (side === 'bottom') b.style.left = 10 + Math.random() * 75 + '%';
    else b.style.top = 25 + Math.random() * 50 + '%';
    body.appendChild(b);
    const show = () => b.classList.add('show');
    const hide = () => b.classList.remove('show');
    let cycle;
    const loop = () => {
      show();
      setTimeout(hide, 6000);
      cycle = setTimeout(loop, 16000 + Math.random() * 14000);
    };
    cycle = setTimeout(loop, 3000 + Math.random() * 7000);
    b.onclick = async () => {
      clearTimeout(cycle);
      hide();
      const name = await dialog(`<div class="big">${pet.e}</div><h2>A wild ${pet.n} appeared!</h2>
        <p>It wants to come with you. What will you call it?</p>
        <input type="text" maxlength="16" value="${pet.n}" style="width:100%;text-align:center;font-size:20px">`,
        [{ t: 'Not now', cls: 'alt', v: null }, { t: 'Adopt!', cls: 'mint', v: 'input' }]);
      if (name === null) { cycle = setTimeout(loop, 20000); return; }
      try {
        await api('/api/pet', { op: 'adopt', kind, name: (name || pet.n).trim().slice(0, 16) });
        b.remove();
        await beat();
        dialog(`<div class="big">${pet.e}💕</div><h2>${esc(name || pet.n)} is yours!</h2><p>Visit <a href="pets.html">My Pets</a> to feed it and play.</p>`);
      } catch (e) {
        toast(e.status === 409 ? 'You have lots of pets already!' : 'Could not adopt right now');
      }
    };
  }

  // ---------- passport: the first visit to each place stamps it ----------
  const hasStamp = (stamps, n) => ((BigInt('0x' + (stamps || '0')) >> BigInt(n)) & 1n) === 1n;
  function stampHTML(s, seed = s.st) {
    const r = rng(seed * 131 + 7), tilt = Math.round((r() - 0.5) * 24), round = r() < 0.5;
    const col = { explore: '#1f8fd6', learn: '#d98a00', play: '#e04a86', create: '#7a52d6' }[s.w] || '#3a7d44';
    return `<div class="kn-stamp ${round ? 'round' : ''}" style="--ink:${col};transform:rotate(${tilt}deg)"><b>${s.i}</b><span>${esc(s.t)}</span><small>KINDERWEB</small></div>`;
  }
  async function stampVisit() {
    if (!site || site.st === undefined || !me || hasStamp(me.stamps, site.st)) return;
    try {
      const d = await api('/api/stamp', { n: site.st });
      me.stamps = d.stamps;
      if (!d.fresh) return;
      const got = C.sites.filter((s) => s.st !== undefined && hasStamp(d.stamps, s.st)).length;
      const total = C.sites.filter((s) => s.st !== undefined).length;
      const o = el(`<div class="kn-stamped">${stampHTML(site)}<p>New passport stamp! ${got} of ${total}</p></div>`);
      body.appendChild(o);
      setTimeout(() => o.classList.add('bye'), 2200);
      setTimeout(() => o.remove(), 2800);
    } catch (e) { /* try next visit */ }
  }

  // ---------- boot ----------
  buildBar();
  wireEggs();
  (async () => {
    if (isPublic) {
      // Public pages still learn who is logged in (if anyone), quietly.
      await beat();
      readyResolve(me);
      return;
    }
    const m = await beat();
    if (!m) return;
    if (gate()) return;
    readyResolve(me);
    petPeek();
    setTimeout(stampVisit, 600);
    setInterval(beat, 20000);
    window.addEventListener('focus', () => { if ($('.kn-rest')) beat(); });  // back from the caregiver page
  })();

  // How much height el could have so the whole page fits on the screen without scrolling.
  function roomFor(el) {
    const b = document.body, old = b.style.minHeight;
    b.style.minHeight = '0';
    const extra = b.getBoundingClientRect().height - el.getBoundingClientRect().height;
    b.style.minHeight = old;
    return Math.floor(innerHeight - extra - 16);   // a little breathing room at the bottom
  }

  window.KN = {
    roomFor, hasStamp, stampHTML,
    api, toast, dialog, esc, el, rng, today, shuffle, well, petMood, allowed, countBits, minutesText,
    ready,
    get me() { return me; },
    onMe(f) { listeners.push(f); },
    onClosing(f) { closingHooks.push(f); },
    refresh: beat,
    showBar() {
      if (!$('.kn-bar')) { body.removeAttribute('data-bar'); buildBar(); }
      updateBar();
    },
    wireEggs,
    site,
    // Upload a creation to the gallery. data: Blob (png) or string (json).
    async saveCreation(kind, title, data, ext) {
      const q = new URLSearchParams({ kind, title: (title || 'Untitled').slice(0, 32), ext });
      return api('/api/gallery?' + q, data, { type: ext === 'png' ? 'image/png' : 'application/octet-stream' });
    },
    kidById(id) { return me && me.kids.find((k) => k.id === id); },
  };
})();
