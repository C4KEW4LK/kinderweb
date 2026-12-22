// Photo viewer for the Explore pages, built like the microscope: a real photo you can drag and zoom,
// with numbered labels underneath. Tapping a label rings that spot on the photo, says what it is,
// and glides over to it if it is out of view.
// KN_PHOTO.mount(el, { src, caption, spots: [[label, x, y, text], ...], onerror, fill })   x, y: 0..1 across the photo
// fill: when the page's CSS makes the canvas position: absolute, the photo takes the whole of its .pv-frame.
(function () {
  const TAU = Math.PI * 2;
  const ZOOMS = [[1, 'Whole photo'], [2, 'Closer'], [3, 'Really close']];

  function mount(el, opt) {
    const spots = opt.spots || [];
    el.innerHTML = `<div class="pv"><div class="pv-frame"><canvas></canvas></div>
      <div class="pv-ctrl"><label>Zoom <select>${ZOOMS.map(([z, t]) => `<option value="${z}">${t}</option>`).join('')}</select></label>
      <span class="pv-tip">Drag to look around.</span></div>
      ${spots.length ? `<div class="pv-desc"><p class="pv-say"></p><div class="pv-feats">${spots.map(([label], i) =>
        `<button type="button" class="pv-feat" data-i="${i}"><b>${i + 1}</b>${label}</button>`).join('')}</div></div>` : ''}
      ${opt.caption ? `<div class="pv-cap"></div>` : ''}</div>`;
    const cv = el.querySelector('canvas'), c = cv.getContext('2d'), sel = el.querySelector('select');
    const say = el.querySelector('.pv-say'), feats = el.querySelector('.pv-feats');
    if (opt.caption) el.querySelector('.pv-cap').textContent = opt.caption;
    const img = new Image();
    let W = 0, H = 0, dpr = 1, zoom = 1, cx = 0.5, cy = 0.5, active = -1, glide = null, alive = true, ok = false;

    // How the photo sits in the frame: all of it fits in the frame at zoom 1 (with bars at the sides or top if its shape differs), and (cx, cy) is the middle of the view.
    const scale = () => Math.min(W / img.naturalWidth, H / img.naturalHeight) * zoom;
    function clamp() {
      const s = scale(), hw = W / 2 / (s * img.naturalWidth), hh = H / 2 / (s * img.naturalHeight);
      cx = hw >= 0.5 ? 0.5 : Math.max(hw, Math.min(1 - hw, cx));
      cy = hh >= 0.5 ? 0.5 : Math.max(hh, Math.min(1 - hh, cy));
    }
    const toScreen = (x, y) => { const s = scale(); return [W / 2 + (x - cx) * img.naturalWidth * s, H / 2 + (y - cy) * img.naturalHeight * s]; };
    const inView = (x, y) => { const [sx, sy] = toScreen(x, y); return sx > 24 && sx < W - 24 && sy > 24 && sy < H - 24; };

    function fit() {
      const fr = el.querySelector('.pv-frame');
      if (opt.fill && getComputedStyle(cv).position === 'absolute') {
        W = Math.max(60, fr.clientWidth); H = Math.max(40, fr.clientHeight);
      } else {
        const w = Math.max(240, Math.min(el.clientWidth || 600, 760));
        W = w; H = Math.round(Math.max(180, Math.min(w * 0.66, innerHeight * 0.46)));
      }
      dpr = Math.min(devicePixelRatio || 1, 2);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      if (ok) clamp();
    }
    function pick(i) {
      active = i;
      if (say) say.textContent = spots[i] ? spots[i][3] || '' : '';
      if (feats) feats.querySelectorAll('.pv-feat').forEach((b, k) => b.classList.toggle('on', k === i));
      const s = spots[i];
      if (s && !inView(s[1], s[2])) glide = { from: [cx, cy], to: [s[1], s[2]], t0: performance.now() };
    }
    if (feats) feats.onclick = (e) => { const b = e.target.closest('.pv-feat'); if (b) pick(+b.dataset.i); };
    sel.onchange = () => {
      const was = zoom; zoom = +sel.value;
      if (zoom > was && spots[active]) { cx = spots[active][1]; cy = spots[active][2]; }  // zooming in: towards the chosen spot
      glide = null; clamp();
    };
    let drag = null;
    cv.onpointerdown = (e) => { glide = null; drag = [e.clientX, e.clientY, cx, cy, false]; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); };
    cv.onpointermove = (e) => {
      if (!drag) return;
      const s = scale(), dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (Math.abs(dx) + Math.abs(dy) > 5) drag[4] = true;
      cx = drag[2] - dx / (s * img.naturalWidth); cy = drag[3] - dy / (s * img.naturalHeight); clamp();
    };
    cv.onpointerup = cv.onpointercancel = (e) => {
      const tap = drag && !drag[4] && e.type === 'pointerup';
      drag = null; cv.classList.remove('drag');
      if (!tap || !spots.length) return;
      const b = cv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;   // tapping a numbered dot picks it
      let best = -1, bd = 26;
      spots.forEach(([, x, y], i) => { const [sx, sy] = toScreen(x, y), d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) pick(best);
    };

    function mark(i, t) {
      const [label, x, y] = spots[i], [sx, sy] = toScreen(x, y);
      if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) return;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (i === active) {
        const rr = 18 + Math.sin(t * 5) * 3;
        c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(sx, sy, rr, 0, TAU); c.stroke();
        c.lineWidth = 3; c.strokeStyle = '#ffd84a'; c.stroke();
        c.font = '800 14px system-ui, sans-serif';
        const tw = c.measureText(label).width + 20, th = 26;
        let lx = sx + (sx < W / 2 ? 1 : -1) * (rr + 18 + tw / 2), ly = sy - rr - 10;
        lx = Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, lx)); ly = Math.max(th / 2 + 6, Math.min(H - th / 2 - 6, ly));
        c.fillStyle = 'rgba(20,20,30,.88)'; c.beginPath(); c.roundRect(lx - tw / 2, ly - th / 2, tw, th, th / 2); c.fill();
        c.strokeStyle = '#ffd84a'; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = '#fff'; c.fillText(label, lx, ly + 1);
      } else {
        c.fillStyle = 'rgba(255,216,74,.95)'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2;
        c.beginPath(); c.arc(sx, sy, 11, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#222'; c.font = '800 12px system-ui, sans-serif'; c.fillText(i + 1, sx, sy + 0.5);
      }
    }
    function frame(now) {
      if (!alive) return;
      if (!el.isConnected) { alive = false; return; }
      if (glide) {
        const k = Math.min(1, (now - glide.t0) / 700), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        cx = glide.from[0] + (glide.to[0] - glide.from[0]) * e; cy = glide.from[1] + (glide.to[1] - glide.from[1]) * e; clamp();
        if (k >= 1) glide = null;
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#111'; c.fillRect(0, 0, W, H);
      if (ok) {
        const s = scale(), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
        c.drawImage(img, W / 2 - cx * iw, H / 2 - cy * ih, iw, ih);
        for (let i = 0; i < spots.length; i++) if (i !== active) mark(i, now / 1000);
        if (active >= 0) mark(active, now / 1000);
      }
      requestAnimationFrame(frame);
    }
    img.onload = () => { ok = true; fit(); };
    img.onerror = () => { el.innerHTML = ''; if (opt.onerror) opt.onerror(); };   // no photo: leave the page as it was, or let it draw something else
    img.src = opt.src;
    fit();
    addEventListener('resize', fit);
    if (opt.fill && window.ResizeObserver) new ResizeObserver(() => { if (el.isConnected) fit(); }).observe(el.querySelector('.pv-frame'));
    requestAnimationFrame(frame);
    return { pick, refit: fit };
  }
  window.KN_PHOTO = { mount };
})();
