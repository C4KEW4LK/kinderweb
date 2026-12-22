// Labels for things in an animated scene (Country Cruise, Campfire Clearing), like the microscope's:
// a button opens numbered labels; picking one (or tapping the thing itself) rings it in the scene and
// shows a card with a real photo. The page draws the ring itself with KN_GUIDE.ring().
// const g = KN_GUIDE.make({ button: '🔎 What's here?', into: hudEl, items: [{ name, icon, photo, text }], onpick(i), card: 'top-right' })
// card: which corner the info card sits in, so it doesn't hide the scene (default bottom-right).
(function () {
  const css = `.sg-list { position: fixed; left: 12px; bottom: 66px; z-index: 30; max-width: min(520px, calc(100% - 24px)); max-height: 45vh; overflow: auto;
      background: rgba(255,255,255,.95); border-radius: 16px; padding: 10px; display: flex; flex-wrap: wrap; gap: 6px; box-shadow: 0 8px 30px rgba(0,0,0,.5); }
    .sg-list[hidden], .sg-card[hidden] { display: none; }
    .sg-card { position: fixed; z-index: 31; width: min(330px, calc(100% - 24px)); max-height: calc(100% - 90px); overflow: auto;
      background: #fff; color: #23304a; border-radius: 18px; padding: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
    .sg-card img { display: block; width: 100%; height: min(170px, 24vh); object-fit: cover; border-radius: 12px; margin-bottom: 8px; background: #e8eef5; }
    .sg-card b { font-size: 19px; }
    .sg-card p { margin: 4px 0 0; font-size: 16px; line-height: 1.4; }
    .sg-card .x { position: absolute; top: 18px; right: 18px; width: 32px; height: 32px; border-radius: 50%; border: 0; background: rgba(255,255,255,.9); font-size: 16px; padding: 0; }`;

  function make(opt) {
    if (!document.getElementById('sg-css')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'sg-css', textContent: css }));
    const btn = Object.assign(document.createElement('button'), { className: 'btn alt', type: 'button', textContent: opt.button });
    const list = Object.assign(document.createElement('div'), { className: 'sg-list', hidden: true });
    const card = Object.assign(document.createElement('div'), { className: 'sg-card', hidden: true });
    const [v, h] = (opt.card || 'bottom-right').split('-');
    card.style[v] = v === 'top' ? '74px' : '12px'; card.style[h] = '12px';
    list.innerHTML = opt.items.map((it, i) => `<button type="button" class="pv-feat" data-i="${i}"><b>${i + 1}</b>${it.icon || ''} ${it.name}</button>`).join('');
    opt.into.appendChild(btn); document.body.append(list, card);
    const g = { active: -1 };
    g.pick = (i) => {
      g.active = i;
      list.querySelectorAll('.pv-feat').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
      if (i < 0) { card.hidden = true; return; }
      const it = opt.items[i];
      card.innerHTML = `${it.photo ? `<img src="${it.photo}" alt="" onerror="this.remove()">` : ''}<button class="x" title="Close">✕</button><b>${it.icon || ''} ${it.name}</b><p>${it.text}</p>`;
      card.querySelector('.x').onclick = () => g.pick(-1);
      card.hidden = false;
      if (opt.onpick) opt.onpick(i);
    };
    g.close = () => { list.hidden = true; g.pick(-1); };
    btn.onclick = () => { list.hidden = !list.hidden; };
    list.onclick = (e) => { const b = e.target.closest('.pv-feat'); if (b) { list.hidden = true; g.pick(+b.dataset.i); } };
    addEventListener('keydown', (e) => { if (e.key === 'Escape') g.close(); });
    return g;
  }

  // A pulsing yellow ring with the thing's name, drawn on the page's canvas.
  function ring(c, x, y, r, label, t) {
    const rr = r + 3 * Math.sin(t / 200);
    c.save();
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke();
    c.lineWidth = 3; c.strokeStyle = '#ffd84a'; c.stroke();
    if (label) {
      c.font = '800 14px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText(label).width + 20, ly = Math.max(16, y - rr - 18);
      c.fillStyle = 'rgba(20,20,30,.88)'; c.beginPath(); c.roundRect(x - tw / 2, ly - 13, tw, 26, 13); c.fill();
      c.strokeStyle = '#ffd84a'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#fff'; c.fillText(label, x, ly + 1);
    }
    c.restore();
  }
  window.KN_GUIDE = { make, ring };
})();
