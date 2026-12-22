// Microscope viewer: draws a living specimen inside a round eyepiece.
// KN_SCOPE.mount(el, key, seed, {size, lens}) puts a viewer in el. Keys: pond, cells, bacteria,
// tardigrade, snowflake, pollen, dna, diatoms.
// Everything is drawn at its real size. Light lenses look at a 1000 x 1000-unit slide (1 unit = 2 µm);
// electron and tunnelling lenses draw a close-up of the spot you were looking at.
(function () {
  const TAU = Math.PI * 2;
  const W = 1000;
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const wrap = (v) => ((v % W) + W) % W;

  // ---------- drawing helpers ----------
  const wob = (r, n, amp) => Array.from({ length: n }, () => 1 + (r() - 0.5) * 2 * amp);
  // A closed, smooth, slightly lumpy outline (radii rx, ry scaled by w[i]).
  function blobPath(c, rx, ry, w) {
    const n = w.length, pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([Math.cos(a) * rx * w[i], Math.sin(a) * ry * w[i]]); }
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      i ? c.quadraticCurveTo(p[0], p[1], mx, my) : c.moveTo(mx, my);
    }
    c.closePath();
  }
  // Brightfield look: see-through body, darker rim, thin bright halo just inside.
  function glassy(c, fillIn, fillOut, rim, rx, ry, lw = 1.6) {
    const g = c.createRadialGradient(-rx * 0.25, -ry * 0.3, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, fillIn); g.addColorStop(1, fillOut);
    c.fillStyle = g; c.fill();
    c.strokeStyle = rim; c.lineWidth = lw; c.stroke();
  }
  const inView = (x, y, vb, pad = 60) => x > vb[0] - pad && x < vb[2] + pad && y > vb[1] - pad && y < vb[3] + pad;
  // Things above or below the focal plane look faint. (A canvas blur filter would be truer but is far too slow.)
  function depth(c, z) { c.globalAlpha = z > 0.05 ? Math.max(0.3, 0.75 - z * 0.25) : 1; }

  const POLLEN_SIZE = { pine: 0.42, sunflower: 0.36, lily: 0.73, grass: 0.45 };
  const SPECIMENS = {
    // Leeuwenhoek's "little animals": paramecia among strands of spirogyra in pond water.
    pond: {
      bg: '#e9eddc',
      things: (s) => s.bugs.filter((b) => !b.z),
      make(r) {
        const bugs = Array.from({ length: 9 }, () => {
          const L = 38 + r() * 8;
          return {
            x: r() * W, y: r() * W, a: r() * TAU, v: 16 + r() * 14, turn: (r() - 0.5) * 0.7, ph: r() * TAU, L, H: L * 0.34,
            w: wob(r, 26, 0.035), z: r() < 0.25 ? 0.6 + r() * 0.8 : 0,
            gran: Array.from({ length: 70 }, () => { const a = r() * TAU, d = Math.sqrt(r()) * 0.85; return [Math.cos(a) * d, Math.sin(a) * d, 0.6 + r() * 0.7]; }),
            food: Array.from({ length: 4 + Math.floor(r() * 5) }, () => [(r() - 0.5) * 1.1, (r() - 0.5) * 0.9, 2.5 + r() * 2.5, r() < 0.5]),
          };
        });
        const algae = Array.from({ length: 5 }, () => ({ x: r() * W, y: r() * W, a: r() * TAU, len: 500 + r() * 500, wd: 20 + r() * 6, ph: r() * TAU }));
        const chl = Array.from({ length: 140 }, () => [r() * W, r() * W, 1.8 + r() * 1.7, r() < 0.3 ? 0.8 + r() : 0]);
        const debris = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * W, w: wob(r, 9, 0.35), s: 2 + r() * 7, z: r() * 1.5, a: r() * TAU }));
        return { bugs, algae, chl, debris };
      },
      draw(c, s, t, dt, vb, px) {
        for (const d of s.debris) {
          if (!inView(d.x, d.y, vb)) continue;
          depth(c, d.z); c.save(); c.translate(d.x, d.y); c.rotate(d.a);
          blobPath(c, d.s, d.s * 0.7, d.w); c.fillStyle = 'rgba(120,105,70,.35)'; c.fill(); c.restore();
        }
        depth(c, 0);
        for (const f of s.algae) {                    // spirogyra: a tube of cells with a spiral green ribbon
          c.save(); c.translate(f.x, f.y); c.rotate(f.a + Math.sin(t * 0.2 + f.ph) * 0.01);
          const h = f.wd / 2;
          c.fillStyle = 'rgba(205,228,190,.35)'; c.fillRect(-f.len / 2, -h, f.len, f.wd);
          c.strokeStyle = 'rgba(70,110,60,.55)'; c.lineWidth = 1.4;
          c.beginPath(); c.moveTo(-f.len / 2, -h); c.lineTo(f.len / 2, -h); c.moveTo(-f.len / 2, h); c.lineTo(f.len / 2, h); c.stroke();
          c.lineWidth = 1; c.strokeStyle = 'rgba(70,110,60,.4)';
          for (let x = -f.len / 2; x < f.len / 2; x += 44) { c.beginPath(); c.moveTo(x, -h); c.lineTo(x, h); c.stroke(); }
          c.strokeStyle = 'rgba(55,140,45,.7)'; c.lineWidth = 3.2; c.beginPath();
          for (let x = -f.len / 2; x <= f.len / 2; x += 2) { const y = Math.sin(x / 9 + f.ph) * h * 0.75; x === -f.len / 2 ? c.moveTo(x, y) : c.lineTo(x, y); }
          c.stroke();
          c.fillStyle = 'rgba(40,100,35,.6)';
          for (let x = -f.len / 2 + 10; x < f.len / 2; x += 18) { c.beginPath(); c.arc(x, Math.sin(x / 9 + f.ph) * h * 0.75, 1.6, 0, TAU); c.fill(); }
          c.restore();
        }
        for (const [x, y, rr, z] of s.chl) {           // single green algae cells
          if (!inView(x, y, vb)) continue;
          depth(c, z); c.save(); c.translate(x, y); c.beginPath(); c.arc(0, 0, rr, 0, TAU);
          glassy(c, 'rgba(150,200,110,.65)', 'rgba(70,140,60,.75)', 'rgba(40,80,30,.6)', rr, rr, 0.8); c.restore();
        }
        for (const b of s.bugs) {
          b.a += b.turn * dt * Math.sin(t * 0.3 + b.ph); b.x = wrap(b.x + Math.cos(b.a) * b.v * dt); b.y = wrap(b.y + Math.sin(b.a) * b.v * dt);
          if (!inView(b.x, b.y, vb, 80)) continue;
          depth(c, b.z);
          const roll = 0.82 + 0.18 * Math.cos(t * 1.7 + b.ph), L = b.L, H = b.H * roll;
          c.save(); c.translate(b.x, b.y); c.rotate(b.a);
          blobPath(c, L + 3, H + 3, b.w); c.strokeStyle = 'rgba(140,150,130,.35)'; c.lineWidth = 4; c.stroke();   // haze of cilia
          c.strokeStyle = 'rgba(110,120,100,.35)'; c.lineWidth = 0.5;
          for (let k = 0; k < 56; k++) {
            const u = (k / 56) * TAU, ex = Math.cos(u) * L, ey = Math.sin(u) * H, bend = Math.sin(t * 14 - k * 0.6) * 0.35;
            c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + Math.cos(u + bend) * 5, ey + Math.sin(u + bend) * 5); c.stroke();
          }
          blobPath(c, L, H, b.w);
          glassy(c, 'rgba(225,228,205,.55)', 'rgba(165,175,140,.7)', 'rgba(70,80,55,.85)', L, H, 1.3);
          c.save(); blobPath(c, L * 0.93, H * 0.86, b.w); c.strokeStyle = 'rgba(255,255,245,.35)'; c.lineWidth = 1; c.stroke(); c.restore();
          c.fillStyle = 'rgba(150,155,125,.35)'; c.beginPath(); c.ellipse(3, 0, L * 0.3, H * 0.42, 0.2, 0, TAU); c.fill();     // macronucleus
          c.strokeStyle = 'rgba(90,100,70,.55)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-L * 0.15, H * 0.9); c.quadraticCurveTo(L * 0.05, H * 0.2, L * 0.25, H * 0.15); c.stroke(); // oral groove
          c.fillStyle = 'rgba(80,90,65,.4)';
          for (const [gx, gy, gr] of b.gran) { c.beginPath(); c.arc(gx * L, gy * H, gr, 0, TAU); c.fill(); }
          for (const [fx, fy, fr, green] of b.food) {
            c.beginPath(); c.arc(fx * L * 0.8, fy * H * 0.8, fr, 0, TAU);
            glassy(c, green ? 'rgba(170,200,120,.5)' : 'rgba(200,170,110,.5)', green ? 'rgba(110,150,70,.6)' : 'rgba(150,110,60,.6)', 'rgba(80,70,40,.6)', fr, fr, 0.7);
          }
          for (const vx of [-0.55, 0.55]) {             // contractile vacuoles: a star that fills and empties
            const p = 0.5 + 0.5 * Math.sin(t * 2.2 + vx * 3), cxv = vx * L, rr = 2 + p * 3.5;
            c.strokeStyle = 'rgba(200,220,235,.7)'; c.lineWidth = 1.2;
            for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; c.beginPath(); c.moveTo(cxv, 0); c.lineTo(cxv + Math.cos(a) * (6 + (1 - p) * 4), Math.sin(a) * (6 + (1 - p) * 4)); c.stroke(); }
            c.fillStyle = 'rgba(235,245,250,.8)'; c.strokeStyle = 'rgba(100,120,130,.6)'; c.lineWidth = 0.8;
            c.beginPath(); c.arc(cxv, 0, rr, 0, TAU); c.fill(); c.stroke();
          }
          c.restore();
        }
        depth(c, 0);
      },
    },
    // Onion skin stained with iodine: long, uneven cells, each with a nucleus.
    cells: {
      bg: '#efe3c0',
      make(r) {
        // Brick-like rows of long cells. Row borders wave gently; walls lean a little. Neighbours share every edge.
        const cw = 120, ch = 44, rows = Math.ceil(W / ch) + 2;
        const ph = Array.from({ length: rows + 1 }, () => [r() * TAU, r() * TAU, 4 + r() * 5]);
        const rowY = (j, x) => j * ch - ch + Math.sin(x / 140 + ph[j][0]) * ph[j][2] + Math.sin(x / 47 + ph[j][1]) * 2;
        const cells = [];
        for (let j = 0; j < rows; j++) {
          const off = (j % 2) * cw * 0.5 + (r() - 0.5) * 20, walls = [];
          for (let x = -cw * 1.5 + off; x < W + cw * 1.5; x += cw * (0.75 + r() * 0.5)) walls.push([x + (r() - 0.5) * 16, x + (r() - 0.5) * 16]);
          for (let k = 0; k < walls.length - 1; k++) {
            const [lt, lb] = walls[k], [rt, rb] = walls[k + 1], poly = [];
            for (let x = lt; x < rt; x += 8) poly.push([x, rowY(j, x)]);
            poly.push([rt, rowY(j, rt)], [rb, rowY(j + 1, rb)]);
            for (let x = rb; x > lb; x -= 8) poly.push([x, rowY(j + 1, x)]);
            poly.push([lb, rowY(j + 1, lb)]);
            const x = (lt + rt + lb + rb) / 4, y = (rowY(j, x) + rowY(j + 1, x)) / 2, len = (rt - lt + rb - lb) / 2;
            cells.push({ poly, x, y, nx: (r() - 0.5) * len * 0.5, ny: (r() - 0.5) * 8, tone: r(), nuc: 4 + r() * 2,
              dots: Array.from({ length: 10 }, () => [(r() - 0.5) * len * 0.8, (r() - 0.5) * 24, r() * TAU]) });
          }
        }
        return cells;
      },
      draw(c, s, t, dt, vb, px) {
        for (const cell of s) {
          if (!inView(cell.x, cell.y, vb, 90)) continue;
          c.beginPath(); cell.poly.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
          c.fillStyle = `rgba(${228 + cell.tone * 15},${196 + cell.tone * 20},${120 + cell.tone * 30},.55)`; c.fill();
          c.lineJoin = 'round';
          c.strokeStyle = 'rgba(130,85,30,.85)'; c.lineWidth = 2.6; c.stroke();
          c.strokeStyle = 'rgba(255,240,205,.45)'; c.lineWidth = 0.9; c.stroke();
          c.fillStyle = 'rgba(150,100,40,.25)';
          for (const [dx, dy, p] of cell.dots) { c.beginPath(); c.arc(cell.x + dx + Math.cos(t * 0.5 + p) * 4, cell.y + dy + Math.sin(t * 0.5 + p) * 1.5, 0.9, 0, TAU); c.fill(); }
          c.save(); c.translate(cell.x + cell.nx, cell.y + cell.ny);
          c.beginPath(); c.ellipse(0, 0, cell.nuc, cell.nuc * 0.8, 0.3, 0, TAU);
          glassy(c, 'rgba(200,140,60,.55)', 'rgba(150,90,30,.75)', 'rgba(100,60,20,.85)', cell.nuc, cell.nuc, 1);
          c.fillStyle = 'rgba(90,50,15,.85)'; c.beginPath(); c.arc(1.5, -1, 1.6, 0, TAU); c.arc(-2, 1.5, 1.1, 0, TAU); c.fill();
          c.restore();
        }
      },
    },
    // A Gram-stained smear at true size: purple grape-bunches and chains of cocci (1 µm), pink rods (2-3 µm).
    // Stained bacteria are dead, so nothing moves. Bacteria are only made for the patch you are looking at.
    bacteria: {
      bg: '#f4ecef',
      hint: [120, 'Bacteria are tiny: about 1 µm. Try Light ×1000 to see them properly.'],
      things: (s) => s.spots,
      make(r) {
        const seed = Math.floor(r() * 1e9), spots = Array.from({ length: 70 }, () => ({ x: 60 + r() * 880, y: 60 + r() * 880 }));
        const smudges = Array.from({ length: 40 }, () => [r() * W, r() * W, 40 + r() * 140, r() < 0.5]);
        return { seed, spots, smudges, tiles: new Map() };
      },
      tile(s, tx, ty) {
        const id = tx * 1000 + ty;
        let t = s.tiles.get(id);
        if (t) return t;
        const r = rng(s.seed ^ (tx * 73856093) ^ (ty * 19349663)), T = 50, x0 = tx * T, y0 = ty * T;
        const cocci = [], rods = [], bunches = [], chains = [];
        const bunch = (cx, cy, n) => {
          if (n > 8) bunches.push([cx, cy]);
          const pts = [[cx, cy]];
          while (pts.length < n) { const b = pts[Math.floor(r() * pts.length)], a = r() * TAU; pts.push([b[0] + Math.cos(a) * 0.5, b[1] + Math.sin(a) * 0.5]); }
          for (const p of pts) cocci.push([p[0], p[1], 0.24 + r() * 0.05, r()]);
        };
        for (const sp of s.spots) if (sp.x >= x0 && sp.x < x0 + T && sp.y >= y0 && sp.y < y0 + T) bunch(sp.x, sp.y, 30 + Math.floor(r() * 40));
        const dense = r() < 0.5 ? 1 : 0.3;
        for (let k = 0, n = Math.floor(r() * 14 * dense); k < n; k++) bunch(x0 + r() * T, y0 + r() * T, 4 + Math.floor(r() * 25));
        for (let k = 0, n = Math.floor(r() * 6 * dense); k < n; k++) {      // chains
          let x = x0 + r() * T, y = y0 + r() * T, a = r() * TAU;
          chains.push([x, y]);
          for (let i = 0, m = 4 + Math.floor(r() * 10); i < m; i++) { cocci.push([x, y, 0.26, 0.1]); a += (r() - 0.5) * 0.5; x += Math.cos(a) * 0.52; y += Math.sin(a) * 0.52; }
        }
        for (let k = 0, n = Math.floor(r() * 140 * dense); k < n; k++) {
          const x = x0 + r() * T, y = y0 + r() * T, a = r() * TAU, len = 1 + r() * 0.6;
          rods.push([x, y, a, len, r()]);
          if (r() < 0.25) rods.push([x + Math.cos(a) * (len + 0.15), y + Math.sin(a) * (len + 0.15), a + (r() - 0.5) * 0.3, len * (0.8 + r() * 0.3), r()]);
        }
        t = { cocci, rods, bunches, chains };
        if (s.tiles.size > 400) s.tiles.clear();
        s.tiles.set(id, t);
        return t;
      },
      draw(c, s, t, dt, vb, px) {
        for (const [x, y, rr, purple] of s.smudges) {
          const g = c.createRadialGradient(x, y, 0, x, y, rr);
          g.addColorStop(0, purple ? 'rgba(150,90,170,.12)' : 'rgba(220,110,140,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        }
        if (px < 1) return;                           // at ×100 a smear is just a faint stain
        const big = px >= 4;
        for (let tx = Math.floor(vb[0] / 50); tx <= Math.floor(vb[2] / 50); tx++) for (let ty = Math.floor(vb[1] / 50); ty <= Math.floor(vb[3] / 50); ty++) {
          if (tx < 0 || ty < 0 || tx >= 20 || ty >= 20) continue;
          const T = SPECIMENS.bacteria.tile(s, tx, ty);
          for (const [x, y, a, len, sh] of T.rods) {
            c.fillStyle = `rgba(${200 + sh * 30},${70 + sh * 30},${110 + sh * 20},.85)`;
            if (!big) { c.fillRect(x - 0.4, y - 0.15, 0.8, 0.3); continue; }
            c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.roundRect(-len / 2, -0.14, len, 0.28, 0.14); c.fill(); c.restore();
          }
          for (const [x, y, rr, sh] of T.cocci) {
            c.fillStyle = `rgba(${70 + sh * 60},${35 + sh * 30},${125 + sh * 50},.92)`;
            if (!big) { c.fillRect(x - rr, y - rr, rr * 2, rr * 2); continue; }
            c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
          }
        }
      },
    },
    // A water bear crawling over a moss leaf. You can see right through it.
    tardigrade: {
      bg: '#e8ecd8',
      things: (s) => [{ x: s.x + 80 * s.dir, y: s.y }],
      make(r) {
        return {
          x: 330, y: 520, dir: 1,
          leaves: Array.from({ length: 7 }, () => ({ x: r() * W, y: r() * W, a: r() * TAU, len: 550 + r() * 400, wd: 130 + r() * 70 })),
          globs: Array.from({ length: 70 }, () => { const a = r() * TAU, d = Math.sqrt(r()) * 0.82; return [Math.cos(a) * d, Math.sin(a) * d, 5 + r() * 7]; }),
          w: wob(r, 30, 0.025),
          debris: Array.from({ length: 60 }, () => ({ x: r() * W, y: r() * W, w: wob(r, 8, 0.4), s: 3 + r() * 9, z: r() * 1.4 })),
        };
      },
      draw(c, s, t, dt, vb, px) {
        for (const lf of s.leaves) {                 // moss leaves: green, made of little cells
          c.save(); c.translate(lf.x, lf.y); c.rotate(lf.a);
          c.beginPath(); c.moveTo(-lf.len / 2, 0); c.quadraticCurveTo(0, -lf.wd, lf.len / 2, 0); c.quadraticCurveTo(0, lf.wd, -lf.len / 2, 0);
          c.fillStyle = 'rgba(150,190,100,.35)'; c.fill(); c.strokeStyle = 'rgba(80,120,50,.6)'; c.lineWidth = 2; c.stroke();
          c.save(); c.clip(); c.strokeStyle = 'rgba(80,120,50,.25)'; c.lineWidth = 1;
          for (let x = -lf.len / 2; x < lf.len / 2; x += 16) { c.beginPath(); c.moveTo(x, -lf.wd); c.lineTo(x + 8, lf.wd); c.stroke(); }
          for (let y = -lf.wd; y < lf.wd; y += 9) { c.beginPath(); c.moveTo(-lf.len / 2, y); c.lineTo(lf.len / 2, y); c.stroke(); }
          c.restore(); c.restore();
        }
        for (const d of s.debris) { depth(c, d.z); c.save(); c.translate(d.x, d.y); blobPath(c, d.s, d.s * 0.7, d.w); c.fillStyle = 'rgba(110,95,60,.35)'; c.fill(); c.restore(); }
        depth(c, 0);
        s.x += s.dir * 6 * dt;
        if (s.x > 700) s.dir = -1; if (s.x < 300) s.dir = 1;
        c.save(); c.translate(s.x, s.y + Math.sin(t * 2.6)); c.scale(s.dir * 0.45, 0.45);   // about 350 µm long
        const step = t * 2.6;
        const leg = (lx, ly, ph, back) => {          // stubby, see-through legs ending in four dark claws
          const sw = back ? 0 : Math.sin(step + ph) * 10;
          c.save(); c.translate(lx + sw, ly); if (back) c.rotate(0.75 + Math.sin(step + ph) * 0.12);
          c.beginPath(); c.ellipse(0, 20, 17, 27, 0, 0, TAU);
          glassy(c, 'rgba(230,205,160,.5)', 'rgba(185,150,100,.65)', 'rgba(110,80,45,.8)', 17, 27, 1.6);
          c.strokeStyle = 'rgba(50,35,25,.9)'; c.lineWidth = 1.6;
          for (const k of [-9, -3, 3, 9]) { c.beginPath(); c.moveTo(k * 0.7, 44); c.quadraticCurveTo(k, 52, k + 6, 50); c.stroke(); }
          c.restore();
        };
        for (let i = 0; i < 3; i++) leg(-110 + i * 85, 55, i * 1.6 + 3, false);     // far-side legs, behind the body
        leg(-168, 28, 4, true);                                                 // the last pair grows from the rear and points backwards
        blobPath(c, 200, 74, s.w);
        glassy(c, 'rgba(240,220,180,.55)', 'rgba(195,155,100,.65)', 'rgba(110,80,45,.9)', 200, 74, 2.4);
        c.save(); blobPath(c, 186, 64, s.w); c.strokeStyle = 'rgba(255,245,225,.45)'; c.lineWidth = 1.4; c.stroke(); c.restore();
        c.strokeStyle = 'rgba(140,105,65,.28)'; c.lineWidth = 1.5;              // wrinkles in the skin
        for (let i = -4; i <= 4; i++) { c.beginPath(); c.ellipse(i * 40, 0, 8, 68, 0, -1.2, 1.2); c.stroke(); }
        c.fillStyle = 'rgba(110,130,60,.4)'; c.beginPath(); c.ellipse(-10, 6, 115, 26, 0.03, 0, TAU); c.fill();   // gut with eaten moss
        for (const [gx, gy, gr] of s.globs) {                                   // storage cells floating inside
          c.beginPath(); c.arc(gx * 190, gy * 64, gr, 0, TAU);
          glassy(c, 'rgba(250,230,190,.35)', 'rgba(200,160,100,.35)', 'rgba(150,110,60,.45)', gr, gr, 0.7);
        }
        c.beginPath(); c.ellipse(168, -4, 22, 15, 0, 0, TAU);                    // pharynx bulb with placoids
        glassy(c, 'rgba(230,210,170,.5)', 'rgba(170,130,80,.6)', 'rgba(90,60,30,.8)', 22, 15, 1.2);
        c.fillStyle = 'rgba(80,50,25,.75)';
        for (const [px, py] of [[-6, -4], [0, -5], [6, -4], [-6, 4], [0, 5], [6, 4]]) { c.beginPath(); c.ellipse(168 + px, -4 + py, 2.4, 1.4, 0, 0, TAU); c.fill(); }
        c.strokeStyle = 'rgba(90,60,30,.8)'; c.lineWidth = 1.4;                // buccal tube to the mouth
        c.beginPath(); c.moveTo(190, -6); c.lineTo(222, -7); c.moveTo(190, -2); c.lineTo(222, -3); c.stroke();
        c.fillStyle = 'rgba(30,20,15,.9)'; c.beginPath(); c.arc(185, -30, 2.4, 0, TAU); c.fill();   // eye spot
        for (let i = 0; i < 3; i++) leg(-130 + i * 85, 60, i * 1.6, false);     // near-side legs
        c.restore();
      },
    },
    // One snowflake: a flat, six-sided ice plate with fern-like arms (photographed on dark cloth).
    snowflake: {
      bg: '#08121f',
      make(r) {
        const side = [];
        for (let k = 0; k < 5; k++) side.push({ at: 110 + k * 55 + r() * 10, len: 120 - k * 18 + r() * 20, wd: 13 - k * 1.5, plate: r() < 0.5 });
        return { side, bubbles: Array.from({ length: 14 }, () => [(r() - 0.5) * 120, (r() - 0.5) * 120, 1.5 + r() * 3]) };
      },
      draw(c, s, t) {
        c.save(); c.translate(W / 2, W / 2);
        const strip = (len, w0, w1, plate) => {       // a tapered ice arm ending in a pointed plate
          c.beginPath(); c.moveTo(0, -w0 / 2); c.lineTo(len, -w1 / 2);
          if (plate) { c.lineTo(len + w1 * 0.9, -w1 * 0.9); c.lineTo(len + w1 * 2.2, 0); c.lineTo(len + w1 * 0.9, w1 * 0.9); } else c.lineTo(len + w1, 0);
          c.lineTo(len, w1 / 2); c.lineTo(0, w0 / 2); c.closePath();
        };
        const arm = () => {
          for (const b of s.side) for (const sg of [1, -1]) {
            c.save(); c.translate(b.at, 0); c.rotate(sg * Math.PI / 3);
            strip(b.len, b.wd, b.wd * 0.5, b.plate); c.fill(); c.stroke();
            c.restore();
          }
          strip(390, 30, 16, true); c.fill(); c.stroke();
          c.save(); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(60, 0); c.lineTo(395, 0); c.stroke(); c.restore();
        };
        c.lineJoin = 'round';
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 430);
        g.addColorStop(0, 'rgba(200,225,250,.30)'); g.addColorStop(1, 'rgba(150,200,245,.18)');
        c.fillStyle = g; c.strokeStyle = 'rgba(220,240,255,.9)'; c.lineWidth = 1.8;
        c.shadowColor = 'rgba(140,200,255,.6)'; c.shadowBlur = 8;
        for (let k = 0; k < 6; k++) { c.save(); c.rotate((k * TAU) / 6); arm(); c.restore(); }
        const hex = (R) => { c.beginPath(); for (let k = 0; k <= 6; k++) { const a = (k * TAU) / 6; k ? c.lineTo(Math.cos(a) * R, Math.sin(a) * R) : c.moveTo(Math.cos(a) * R, Math.sin(a) * R); } };
        hex(95); c.fill(); c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(235,248,255,.55)'; c.lineWidth = 1.2; hex(58); c.stroke(); hex(30); c.stroke();
        for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 95, Math.sin(a) * 95); c.stroke(); }
        c.strokeStyle = 'rgba(230,245,255,.6)'; c.lineWidth = 0.8;
        for (const [x, y, rr] of s.bubbles) { c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); }
        const gl = 0.5 + 0.5 * Math.sin(t * 0.8);    // a slow glint of light
        const sh = c.createRadialGradient(-120 + gl * 240, -80, 0, -120 + gl * 240, -80, 160);
        sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = sh; c.fillRect(-450, -450, 900, 900);
        c.restore();
      },
    },
    // Pollen from different plants: pine (with two air sacs), sunflower (spiky), lily (net pattern), grass (one pore).
    pollen: {
      bg: '#f3eedb',
      things: (s) => s.filter((p) => !p.z),
      make(r) {
        const kinds = ['pine', 'sunflower', 'lily', 'grass'];
        return Array.from({ length: 110 }, (_, i) => ({ kind: kinds[i % 4], x: r() * W, y: r() * W, a: r() * TAU, size: 0.85 + r() * 0.35, z: r() < 0.3 ? 0.5 + r() : 0, w: wob(r, 22, 0.03), drift: r() * TAU }));
      },
      draw(c, s, t, dt, vb, px) {
        for (const p of s) {
          const x = p.x + Math.sin(t * 0.15 + p.drift) * 1.5, y = p.y + Math.cos(t * 0.12 + p.drift) * 1.5;
          if (!inView(x, y, vb, 70)) continue;
          depth(c, p.z);
          const ks = POLLEN_SIZE[p.kind] * p.size;   // real sizes: grass 30 µm up to lily 100 µm
          c.save(); c.translate(x, y); c.rotate(p.a); c.scale(ks, ks);
          if (px * ks < 1.2) {                       // only a few pixels across: no point drawing the texture
            const big = p.kind === 'lily' ? [34, 20] : p.kind === 'pine' ? [44, 22] : [20, 20];
            blobPath(c, big[0], big[1], p.w); glassy(c, 'rgba(245,225,160,.65)', 'rgba(205,160,80,.75)', 'rgba(140,100,40,.85)', big[0], big[1], 2);
            c.restore(); continue;
          }
          if (p.kind === 'pine') {
            for (const sx of [-26, 26]) {                 // two air sacs with a honeycomb texture
              c.beginPath(); c.ellipse(sx, 6, 22, 20, 0, 0, TAU);
              glassy(c, 'rgba(250,240,205,.45)', 'rgba(215,190,130,.5)', 'rgba(150,115,55,.7)', 22, 20, 1.2);
              c.save(); c.clip(); c.strokeStyle = 'rgba(160,125,60,.35)'; c.lineWidth = 0.7;
              for (let gx = sx - 24; gx < sx + 24; gx += 5) for (let gy = -16; gy < 28; gy += 5) { c.beginPath(); c.arc(gx + (gy % 10 ? 2.5 : 0), gy, 2, 0, TAU); c.stroke(); }
              c.restore();
            }
            blobPath(c, 26, 22, p.w);
            glassy(c, 'rgba(240,215,150,.6)', 'rgba(200,155,80,.7)', 'rgba(130,90,35,.85)', 26, 22, 1.4);
          } else if (p.kind === 'sunflower') {
            c.fillStyle = 'rgba(205,150,50,.75)';
            for (let k = 0; k < 26; k++) {
              const a = (k / 26) * TAU;
              c.beginPath(); c.moveTo(Math.cos(a - 0.1) * 17, Math.sin(a - 0.1) * 17); c.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); c.lineTo(Math.cos(a + 0.1) * 17, Math.sin(a + 0.1) * 17); c.fill();
            }
            c.beginPath(); c.arc(0, 0, 18, 0, TAU);
            glassy(c, 'rgba(250,225,150,.75)', 'rgba(215,160,60,.8)', 'rgba(140,95,25,.85)', 18, 18, 1.2);
            c.fillStyle = 'rgba(160,110,30,.5)';
            for (let k = 0; k < 16; k++) { const a = k * 2.4, d = Math.sqrt(k / 16) * 14; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 2.2, 0, TAU); c.fill(); }
          } else if (p.kind === 'lily') {
            blobPath(c, 34, 20, p.w);
            glassy(c, 'rgba(250,230,170,.6)', 'rgba(215,175,95,.7)', 'rgba(140,100,40,.85)', 34, 20, 1.3);
            c.save(); blobPath(c, 32, 18, p.w); c.clip(); c.strokeStyle = 'rgba(150,110,45,.45)'; c.lineWidth = 0.8;
            for (let gx = -36; gx < 36; gx += 6) for (let gy = -22; gy < 22; gy += 5.2) {
              const ox = (Math.round(gy / 5.2) % 2) * 3; c.beginPath();
              for (let k = 0; k <= 6; k++) { const a = (k * TAU) / 6; const px = gx + ox + Math.cos(a) * 2.8, py = gy + Math.sin(a) * 2.8; k ? c.lineTo(px, py) : c.moveTo(px, py); }
              c.stroke();
            }
            c.restore();
            c.strokeStyle = 'rgba(140,100,40,.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(0, 4, 26, 0); c.stroke();
          } else {
            blobPath(c, 17, 17, p.w);
            glassy(c, 'rgba(250,235,185,.6)', 'rgba(210,175,100,.65)', 'rgba(140,105,45,.8)', 17, 17, 1.2);
            c.beginPath(); c.arc(8, -6, 3.6, 0, TAU); c.fillStyle = 'rgba(255,250,230,.7)'; c.fill(); c.strokeStyle = 'rgba(120,85,30,.85)'; c.lineWidth = 1.8; c.stroke();
          }
          c.restore();
        }
        depth(c, 0);
      },
    },
    // Where DNA lives: an onion root tip, squashed and stained. In the dividing cells the DNA is
    // wound up into chromosomes thick enough to see. Stages: 0 resting, 1 prophase, 2 metaphase, 3 anaphase, 4 telophase.
    dna: {
      bg: '#f2ebef',
      hint: [130, 'Try Light ×400 or ×1000 to see the chromosomes in the dividing cells.'],
      things: (s) => s.cells.filter((c) => c.st),
      make(r) {
        const hw = (y) => (y < 640 ? 260 : y > 900 ? 0 : 260 * Math.sqrt(1 - ((y - 640) / 262) ** 2));
        const cells = [];
        for (let x = 240; x < 760; x += 13) {
          let y = -30 + r() * 10;
          while (y < 905) {
            const h = (y > 600 ? 10 : 12) + r() * 5;
            const cx = x + 6.5, cy = y + h / 2;
            if (Math.abs(cx - 500) < hw(cy) - 4) {
              const busy = cy > 450 ? 0.16 : 0.04, st = r() < busy ? 1 + Math.floor(r() * 4) : 0;
              cells.push({ x: cx, y: cy, w: 13, h, st, j: (r() - 0.5) * 1.2, tone: r(), nu: 3.4 + r() * 0.8,
                ch: Array.from({ length: 16 }, () => [(r() - 0.5) * 9, (r() - 0.5) * 1.6, 2.5 + r() * 2.5, (r() - 0.5) * 0.7]) });
            }
            y += h;
          }
        }
        const cap = Array.from({ length: 70 }, () => { const a = Math.PI * (0.1 + r() * 0.8), d = 230 + r() * 40; return { x: 500 + Math.cos(a) * d * 0.95, y: 680 + Math.sin(a) * d * 0.95, r: 7 + r() * 4, w: wob(r, 10, 0.12) }; });
        return { cells, cap, hw };
      },
      draw(c, s, t, dt, vb, px) {
        c.beginPath(); c.moveTo(500 - 262, -40); c.lineTo(500 - 262, 640);
        c.ellipse(500, 640, 262, 268, 0, Math.PI, 0, true); c.lineTo(762, -40); c.closePath();
        c.fillStyle = 'rgba(225,190,210,.55)'; c.fill(); c.strokeStyle = 'rgba(150,80,120,.6)'; c.lineWidth = 2; c.stroke();
        for (const k of s.cap) {
          if (!inView(k.x, k.y, vb, 20)) continue;
          c.save(); c.translate(k.x, k.y); blobPath(c, k.r, k.r * 0.8, k.w); c.fillStyle = 'rgba(230,205,220,.6)'; c.fill(); c.strokeStyle = 'rgba(160,100,135,.5)'; c.lineWidth = 0.7; c.stroke(); c.restore();
        }
        const dark = 'rgba(105,20,80,.9)';
        for (const q of s.cells) {
          if (!inView(q.x, q.y, vb, 15)) continue;
          if (px < 1.5) { c.fillStyle = q.st ? 'rgba(110,25,85,.8)' : 'rgba(150,60,120,.55)'; c.fillRect(q.x - 2.5, q.y - 2.5, 5, 5); continue; }
          c.strokeStyle = 'rgba(165,95,135,.7)'; c.lineWidth = 0.5;
          c.strokeRect(q.x - q.w / 2, q.y - q.h / 2 + q.j, q.w, q.h);
          c.save(); c.translate(q.x, q.y);
          const rod = (x, y, len, a) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.roundRect(-0.35, -len / 2, 0.7, len, 0.35); c.fill(); c.restore(); };
          c.fillStyle = dark;
          if (q.st === 0) {
            c.beginPath(); c.ellipse(0, 0, q.nu, q.nu * 0.85, q.tone, 0, TAU);
            glassy(c, 'rgba(200,120,170,.6)', 'rgba(150,60,120,.75)', 'rgba(110,30,85,.8)', q.nu, q.nu, 0.4);
            c.fillStyle = 'rgba(90,15,65,.85)'; c.beginPath(); c.arc(q.nu * 0.3, -q.nu * 0.2, 0.9, 0, TAU); c.fill();
          } else if (q.st === 1) {                                     // prophase: threads tangle in the nucleus
            c.beginPath(); c.arc(0, 0, q.nu * 1.1, 0, TAU); c.fillStyle = 'rgba(210,150,190,.5)'; c.fill();
            c.strokeStyle = dark; c.lineWidth = 0.5;
            for (const [x, y, len, a] of q.ch) { c.beginPath(); c.moveTo(x * 0.35, y * 2); c.quadraticCurveTo(x * 0.35 + Math.cos(a * 5) * 2, y * 2 + Math.sin(a * 5) * 2, x * 0.35 + Math.cos(a * 9) * len * 0.6, y * 2 + Math.sin(a * 9) * len * 0.6); c.stroke(); }
          } else if (q.st === 2) {                                     // metaphase: lined up across the middle
            for (const [x, , len, a] of q.ch) rod(x * 0.95, 0, len, a);
          } else if (q.st === 3) {                                     // anaphase: pulled apart to the two ends
            for (const sg of [-1, 1]) for (const [x, , len, a] of q.ch) {
              const y = sg * (2.2 + len * 0.3);
              c.save(); c.translate(x * 0.85, y); c.rotate(-sg * 0.25 + a * 0.5);
              c.beginPath(); c.roundRect(-0.3, 0, 0.6, sg * len * 0.55, 0.3); c.fill(); c.restore();
            }
          } else {                                                     // telophase: two new nuclei and a wall forming between them
            for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(0, sg * q.h * 0.28, q.nu * 1.1, q.nu * 0.6, 0, 0, TAU); c.fillStyle = dark; c.fill(); }
            c.strokeStyle = 'rgba(165,95,135,.6)'; c.lineWidth = 0.4; c.setLineDash([0.8, 0.6]);
            c.beginPath(); c.moveTo(-q.w * 0.4, 0); c.lineTo(q.w * 0.4, 0); c.stroke(); c.setLineDash([]);
          }
          c.restore();
        }
      },
    },
    // Diatoms: algae living in glass shells. Golden-brown chloroplasts show through the glass.
    diatoms: {
      bg: '#e7ead9',
      things: (s) => s.filter((p) => !p.z),
      make(r) {
        return Array.from({ length: 60 }, () => {
          const kind = r() < 0.4 ? 'round' : r() < 0.75 ? 'boat' : 'girdle';
          return { kind, x: r() * W, y: r() * W, size: 8 + r() * 27, a: r() * TAU, v: kind === 'boat' ? 4 + r() * 5 : 0, dir: r() < 0.5 ? 1 : -1, z: r() < 0.25 ? 0.5 + r() : 0,
            plast: Array.from({ length: 9 }, () => [(r() - 0.5) * 1.2, (r() - 0.5) * 1.2, 0.12 + r() * 0.1]) };
        });
      },
      draw(c, s, t, dt, vb, px) {
        for (const d of s) {
          if (d.v) { d.x = wrap(d.x + Math.cos(d.a) * d.v * d.dir * dt); d.y = wrap(d.y + Math.sin(d.a) * d.v * d.dir * dt); if (Math.sin(t * 0.2 + d.size) > 0.995) d.dir *= -1; }
          if (!inView(d.x, d.y, vb, 120)) continue;
          depth(c, d.z);
          c.save(); c.translate(d.x, d.y); c.rotate(d.a);
          const R = d.size;
          if (d.kind === 'round') {
            c.beginPath(); c.arc(0, 0, R, 0, TAU);
            glassy(c, 'rgba(240,242,225,.35)', 'rgba(200,205,180,.4)', 'rgba(90,95,60,.8)', R, R, 1.4);
            c.fillStyle = 'rgba(175,125,45,.45)';
            for (const [px, py, pr] of d.plast) { c.beginPath(); c.arc(px * R * 0.7, py * R * 0.7, pr * R, 0, TAU); c.fill(); }
            c.strokeStyle = 'rgba(110,110,80,.35)'; c.lineWidth = 0.5;
            if (px * R > 12) for (let k = 0; k < 64; k++) { const a = (k / 64) * TAU; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3); c.lineTo(Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94); c.stroke(); }
            c.beginPath(); c.arc(0, 0, R * 0.92, 0, TAU); c.strokeStyle = 'rgba(255,255,245,.5)'; c.lineWidth = 1; c.stroke();
          } else if (d.kind === 'boat') {
            const L = R * 1.7, H = R * 0.36;
            c.beginPath(); c.ellipse(0, 0, L, H, 0, 0, TAU);
            glassy(c, 'rgba(240,242,225,.35)', 'rgba(200,205,175,.45)', 'rgba(90,95,60,.85)', L, H, 1.4);
            c.fillStyle = 'rgba(175,125,45,.5)';                        // two long chloroplast plates
            for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(0, sg * H * 0.42, L * 0.75, H * 0.28, 0, 0, TAU); c.fill(); }
            c.strokeStyle = 'rgba(100,100,70,.4)'; c.lineWidth = 0.5;
            if (px * R > 12) for (let x = -L * 0.88; x < L * 0.88; x += 3.2) { const h = H * Math.sqrt(Math.max(0, 1 - (x / L) ** 2)) * 0.92; c.beginPath(); c.moveTo(x, -h); c.lineTo(x, h); c.stroke(); }
            c.strokeStyle = 'rgba(70,70,45,.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-L * 0.85, 0); c.lineTo(-3, 0); c.moveTo(3, 0); c.lineTo(L * 0.85, 0); c.stroke();
            c.fillStyle = 'rgba(70,70,45,.7)'; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill();
          } else {
            const L = R * 1.1, H = R * 0.55;                            // seen from the side: a glass box
            c.beginPath(); c.roundRect(-L, -H, L * 2, H * 2, H * 0.3);
            glassy(c, 'rgba(240,242,225,.35)', 'rgba(200,205,175,.45)', 'rgba(90,95,60,.85)', L, H, 1.4);
            c.strokeStyle = 'rgba(90,95,60,.5)'; c.lineWidth = 1;
            c.beginPath(); c.moveTo(-L, -H * 0.55); c.lineTo(L, -H * 0.55); c.moveTo(-L, H * 0.55); c.lineTo(L, H * 0.55); c.stroke();
            c.fillStyle = 'rgba(175,125,45,.45)';
            for (const [px, py, pr] of d.plast) { c.beginPath(); c.ellipse(px * L * 0.7, py * H * 0.5, pr * L, pr * H * 0.8, 0, 0, TAU); c.fill(); }
          }
          c.restore();
        }
        depth(c, 0);
      },
    },
  };

  let grain = null;
  function grainPattern(c) {           // fine speckle, like a real camera sensor
    if (!grain) {
      const g = document.createElement('canvas'); g.width = g.height = 96;
      const gc = g.getContext('2d'), im = gc.createImageData(96, 96), r = rng(99);
      for (let i = 0; i < im.data.length; i += 4) { const v = r() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      gc.putImageData(im, 0, 0); grain = g;
    }
    return c.createPattern(grain, 'repeat');
  }

  // ---------- electron microscope (SEM) look: grey, lit from the top left, glowing edges ----------
  // Scene functions draw in µm, centred on 0, filling ±1.5 × the field of view.
  const SEM = {
    ground(c, H, r) {
      c.fillStyle = '#3a3a3a'; c.fillRect(-H, -H, 2 * H, 2 * H);
      for (let i = 0; i < 500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)'; c.beginPath(); c.arc((r() - 0.5) * 2 * H, (r() - 0.5) * 2 * H, H * 0.004 * (0.5 + r() * 2), 0, TAU); c.fill(); }
    },
    sphere(c, x, y, rad, sh = 1) {
      if (sh) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + rad * 0.3, y + rad * 0.35, rad * 1.04, rad, 0, 0, TAU); c.fill(); }
      const g = c.createRadialGradient(x - rad * 0.35, y - rad * 0.4, 0, x, y, rad);
      g.addColorStop(0, '#cdcdcd'); g.addColorStop(0.6, '#8e8e8e'); g.addColorStop(0.88, '#a9a9a9'); g.addColorStop(1, '#f2f2f2');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    },
    tube(c, pts, w, sh = 1) {
      const line = (dx, dy) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy))); c.stroke(); };
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (sh) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = w; line(w * 0.35, w * 0.45); }
      c.strokeStyle = '#ebebeb'; c.lineWidth = w; line(0, 0);
      c.strokeStyle = '#8c8c8c'; c.lineWidth = w * 0.6; line(0, 0);
      c.strokeStyle = 'rgba(220,220,220,.65)'; c.lineWidth = w * 0.18; line(-w * 0.12, -w * 0.12);
    },
    // Any closed shape: grey body, lighter towards the top left, with a bright rim.
    body(c, path, rim, L, tone = 140) {
      c.save(); c.translate(rim * 0.6, rim * 0.8); path(); c.fillStyle = 'rgba(0,0,0,.4)'; c.fill(); c.restore();
      path(); c.fillStyle = `rgb(${tone},${tone},${tone})`; c.fill();
      const g = c.createLinearGradient(-L, -L, L, L); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(0,0,0,.2)');
      c.fillStyle = g; c.fill();
      if (rim > 0) { c.save(); path(); c.clip(); for (let k = 0; k < 5; k++) { c.lineWidth = rim * 2 * (1 - k / 5); c.strokeStyle = 'rgba(245,245,245,.17)'; path(); c.stroke(); } c.restore(); }
    },
    hole(c, x, y, rad) {
      const g = c.createRadialGradient(x + rad * 0.2, y + rad * 0.2, 0, x, y, rad);
      g.addColorStop(0, '#111'); g.addColorStop(0.75, '#2a2a2a'); g.addColorStop(1, '#c8c8c8');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    },
  };
  const ell = (c, x, y, rx, ry, a = 0) => () => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); };
  // A jittered honeycomb of polygons, handy for nets, ridges and pores.
  function cellsNet(r, H, sp, jit) {
    const P = [];
    for (let y = -H - sp; y < H + sp; y += sp * 0.866) for (let x = -H - sp; x < H + sp; x += sp) P.push([x + (Math.round(y / (sp * 0.866)) % 2) * sp / 2 + (r() - 0.5) * jit, y + (r() - 0.5) * jit]);
    return P;
  }
  // Chains of molecules side by side (cellulose, chitin, peptidoglycan) for the tunnelling microscope. nm.
  function chains(r, gap, step, side, ang, mk) {
    const A = [], ca = Math.cos(ang), sa = Math.sin(ang);
    for (let j = -16; j <= 16; j++) for (let i = -40; i <= 40; i++) {
      const u = i * step, v = j * gap + Math.sin(u * 0.12 + j) * 0.15 + (i % 2 ? 0.08 : -0.08);
      if (Math.abs(u) > 22) continue;
      const x = u * ca - v * sa, y = u * sa + v * ca;
      A.push([x, y, 0.34, 0.75 + r() * 0.1]);
      mk('ring', x, y, Math.hypot(x - 0.8, y - 0.4)); mk('chain', x, y, Math.hypot(x + 2.6, y + 2));
      if (side && i % 2 === 0) { const sv = v + (i % 4 ? 0.36 : -0.36), sx = u * ca - sv * sa, sy = u * sa + sv * ca; A.push([sx, sy, 0.22, 0.45]); mk('side', sx, sy, Math.hypot(sx - 2.2, sy + 2.4)); }
    }
    return A;
  }
  function honeycomb(a, H, f) {   // calls f(x, y, sub) for every site of a honeycomb lattice
    const n = Math.ceil(H / a) + 2;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = i * a + j * a / 2, y = j * a * 0.866;
      if (Math.abs(x) > H + a || Math.abs(y) > H + a) continue;
      f(x, y, 0); f(x + a / 2, y + a * 0.2887, 1);
    }
  }

  const DEEP = {
    pond: {
      story: 'In 1674 Antonie van Leeuwenhoek looked at lake water through a microscope he made himself and saw tiny "animalcules" swimming.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5;
        SEM.ground(c, H, r);
        if (fov > 10) {                     // the edge of a paramecium: a quilt of ridges, each with a beating hair (cilium)
          const edge = (x) => -fov * 0.35 + Math.sin(x / (fov * 0.9)) * fov * 0.12, sp = 1.6;
          SEM.body(c, () => { c.beginPath(); c.moveTo(-H, edge(-H)); for (let x = -H; x <= H; x += H / 40) c.lineTo(x, edge(x)); c.lineTo(H, H); c.lineTo(-H, H); c.closePath(); }, 1.5, H);
          mk('edge', -4, edge(-4) + 1.5);
          const cil = [];
          c.strokeStyle = 'rgba(235,235,235,.5)'; c.lineWidth = 0.14;
          for (let y = -H; y < H; y += sp) for (let x = -H; x < H; x += sp) {
            const px = x + (Math.round(y / sp) % 2) * sp / 2 + (r() - 0.5) * 0.3, py = y + (r() - 0.5) * 0.3;
            if (py < edge(px) + 0.8) continue;
            c.beginPath(); c.moveTo(px, py - sp * 0.55); c.lineTo(px + sp * 0.5, py); c.lineTo(px, py + sp * 0.55); c.lineTo(px - sp * 0.5, py); c.closePath(); c.stroke();
            if (r() < 0.8) cil.push([px, py]);
            mk('ridge', px + sp * 0.25, py + sp * 0.27, Math.hypot(px - 7, py - 7));
          }
          for (const [px, py] of cil) {    // the hairs bend together in waves
            let an = -2.0 + Math.sin(px * 0.16 + py * 0.05) * 0.8, x = px, y = py; const L = 8 + r() * 3, pts = [[x, y]];
            for (let k = 0; k < 6; k++) { an += 0.12 + (r() - 0.5) * 0.1; x += Math.cos(an) * L / 6; y += Math.sin(an) * L / 6; pts.push([x, y]); }
            SEM.tube(c, pts, 0.28);
            mk('cil', pts[3][0], pts[3][1], Math.hypot(px - 2, py - 2));
          }
        } else {                            // the skin close up: ridges, pits and hairs coming out of them
          SEM.body(c, () => { c.beginPath(); c.rect(-H, -H, 2 * H, 2 * H); }, 0, H, 125);
          const sp = 1.6, pits = [];
          for (let y = -H; y < H + sp; y += sp) for (let x = -H; x < H + sp; x += sp) {
            const px = x + (Math.round(y / sp) % 2) * sp / 2, py = y;
            SEM.tube(c, [[px, py - sp * 0.55], [px + sp * 0.5, py], [px, py + sp * 0.55], [px - sp * 0.5, py], [px, py - sp * 0.55]], 0.16);
            SEM.hole(c, px + sp * 0.5, py, 0.09);
            pits.push([px, py]);
            mk('dart', px + sp * 0.5, py, Math.hypot(px + sp * 0.5 - 0.9, py + 0.7)); mk('ridge', px + sp * 0.25, py + sp * 0.27, Math.hypot(px + sp * 0.25 - 0.4, py + sp * 0.27 - 1));
          }
          for (const [px, py] of pits) {
            SEM.hole(c, px, py, 0.17);
            mk('pit', px, py, Math.hypot(px + 0.6, py - 0.5));
            let an = -2.1 + (r() - 0.5) * 0.4, x = px, y = py; const pts = [[x, y]];
            for (let k = 0; k < 10; k++) { an += 0.05; x += Math.cos(an) * 0.9; y += Math.sin(an) * 0.9; pts.push([x, y]); }
            SEM.tube(c, pts, 0.25);
            mk('cil', pts[1][0], pts[1][1], Math.hypot(pts[1][0] + 0.2, pts[1][1] + 0.7));
          }
        }
      },
      stm(r, near, mk) {                              // the cell's skin: packed fat molecules with a few proteins poking through
        const A = [], a = 0.8;
        for (let j = -24; j <= 24; j++) for (let i = -24; i <= 24; i++) { if (r() < 0.03) continue; const x = i * a + (j % 2) * a / 2 + (r() - 0.5) * 0.12, y = j * a * 0.866 + (r() - 0.5) * 0.12; A.push([x, y, 0.5, 0.7 + r() * 0.2]); mk('lipid', x, y, Math.hypot(x + 2.5, y + 2)); }
        for (let k = 0; k < 5; k++) { const x = k ? (r() - 0.5) * 26 : 2, y = k ? (r() - 0.5) * 26 : 1.5; if (!k) mk('prot', x, y); for (let m = 0; m < 16; m++) { const an = r() * TAU, d = r() * 2.4; A.push([x + Math.cos(an) * d, y + Math.sin(an) * d, 0.9, 0.5]); } }
        return A;
      },
    },
    cells: {
      story: 'In 1665 Robert Hooke looked at cork under his microscope. The little boxes reminded him of monks\' rooms, called cells, and the name stuck.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5;
        SEM.ground(c, H, r);
        if (fov > 10) {                     // bulging cells meet in grooves
          const g1 = -14 + r() * 6, g2 = 58, wall = 15 + r() * 10;
          const band = (y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#d0d0d0'); g.addColorStop(0.25, '#8d8d8d'); g.addColorStop(0.7, '#7c7c7c'); g.addColorStop(1, '#bdbdbd'); c.fillStyle = g; c.fillRect(-H, y0, 2 * H, y1 - y0); };
          band(-H, g1); band(g1, g2); band(g2, H);
          mk('groove', -6, g1);
          for (let k = 0; k < 70; k++) {    // fine wrinkles in the wall
            const y = (r() - 0.5) * 2 * H, x = (r() - 0.5) * 2 * H, L = 8 + r() * 25, pts = [];
            for (let i = 0; i <= 8; i++) pts.push([x + (i / 8) * L, y + Math.sin(i * 0.9 + k) * 0.6]);
            SEM.tube(c, pts, 0.35, 0);
            mk('wrinkle', pts[4][0], pts[4][1], Math.hypot(pts[4][0] - 6, pts[4][1] - 9));
          }
          for (const gy of [g1, g2]) { const pts = []; for (let x = -H; x <= H; x += 2) pts.push([x, gy + Math.sin(x / 9) * 0.8]); c.strokeStyle = '#1e1e1e'; c.lineWidth = 2.2; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
          c.strokeStyle = '#1e1e1e'; c.lineWidth = 2; c.beginPath(); c.moveTo(wall, g1); c.lineTo(wall + 3, g2); c.stroke();
          for (let k = 0; k < 18; k++) { const x = (r() - 0.5) * 2 * H, y = (r() - 0.5) * 2 * H; SEM.sphere(c, x, y, 0.3 + r() * 1.2); mk('dust', x, y, Math.hypot(x, y)); }
        } else {                            // the wall itself: layers of cellulose fibres criss-crossing
          c.fillStyle = '#2a2a2a'; c.fillRect(-H, -H, 2 * H, 2 * H);
          const a0 = r() * Math.PI;
          for (const [da, gap, id] of [[0, 0.09, 'fibre'], [0.9, 0.1, 'layer'], [-0.7, 0.11, '']]) {
            const a = a0 + da, ca = Math.cos(a), sa = Math.sin(a);
            for (let v = -H * 1.5; v < H * 1.5; v += gap * (0.6 + r() * 0.8)) {
              const pts = [], ph = r() * TAU;
              for (let u = -H * 1.5; u <= H * 1.5; u += 0.4) { const vv = v + Math.sin(u * 0.8 + ph) * 0.06; pts.push([u * ca - vv * sa, u * sa + vv * ca]); }
              SEM.tube(c, pts, 0.03, 0);
              if (id) { const u = id === 'fibre' ? -0.8 : 0.9, vv = v + Math.sin(u * 0.8 + ph) * 0.06; mk(id, u * ca - vv * sa, u * sa + vv * ca, Math.abs(v - (id === 'fibre' ? 0.3 : -0.5))); }
            }
          }
          for (let k = 0; k < 120; k++) SEM.sphere(c, (r() - 0.5) * 2 * H, (r() - 0.5) * 2 * H, 0.02 + r() * 0.04, 0);
        }
      },
      stm: (r, near, mk) => chains(r, 0.6, 0.52, true, r() * Math.PI, mk),
    },
    bacteria: {
      story: 'Leeuwenhoek saw bacteria in 1683, scraped off his own teeth. In 1884 Hans Christian Gram invented the purple and pink stain used here.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5, items = [];
        SEM.ground(c, H, r);
        const bunch = (cx, cy, n, rad) => { mk('cocci', cx, cy, Math.hypot(cx + 6, cy + 4)); const pts = [[cx, cy]]; while (pts.length < n) { const b = pts[Math.floor(r() * pts.length)], a = r() * TAU; pts.push([b[0] + Math.cos(a) * rad * 1.9, b[1] + Math.sin(a) * rad * 1.9]); } for (const [x, y] of pts) items.push({ y, f: () => SEM.sphere(c, x, y, rad * (0.92 + r() * 0.16)) }); };
        const rod = (x, y, a, len) => (mk('rod', x, y, Math.hypot(x - 4, y - 3)), items.push({ y, f: () => SEM.tube(c, [[x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2], [x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2]], 0.6) }));
        if (fov > 10) {
          bunch(-6, -4, 30, 0.5);
          for (let k = 0; k < 22; k++) bunch((r() - 0.5) * 2 * H, (r() - 0.5) * 2 * H, 20 + Math.floor(r() * 45), 0.5);
          for (let k = 0; k < 130; k++) rod((r() - 0.5) * 2 * H, (r() - 0.5) * 2 * H, r() * TAU, 2 + r());
        } else {
          bunch(-1.6, 0.6, 14, 0.5);
          rod(0.9, -0.9, 0.5, 2.6);
          mk('split', 0.8, 1.05, -1); mk('pili', 1.05, -1.3, -1); mk('cocci', -1.2, 0.4, -1);
          items.push({ y: 1.2, f: () => {         // one coccus splitting in two
            SEM.sphere(c, 0.4, 0.9, 0.5); SEM.sphere(c, 1.25, 1.2, 0.5, 0);
            c.strokeStyle = '#262626'; c.lineWidth = 0.05; c.beginPath(); c.arc(0.2, 0.5, 1.05, 0.1, 1.1); c.stroke();
          } });
          items.push({ y: -0.9, f: () => { for (let k = 0; k < 40; k++) { const t = r(), x = 0.9 + Math.cos(0.5) * (t - 0.5) * 2.4, y = -0.9 + Math.sin(0.5) * (t - 0.5) * 2.4, a = r() * TAU, L = 0.4 + r() * 0.7; SEM.tube(c, [[x, y], [x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 + 0.05], [x + Math.cos(a) * L, y + Math.sin(a) * L]], 0.015, 0); } } });
        }
        items.sort((p, q) => p.y - q.y).forEach((it) => it.f());
        if (fov < 10) for (let k = 0; k < 500; k++) { const x = (r() - 0.5) * 5, y = (r() - 0.5) * 5; c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(x, y, 0.03, 0, TAU); c.fill(); }
      },
      stm(r, near, mk) {                              // the bacterial wall: sugar chains linked by short protein bridges
        const A = [];
        for (let j = -12; j <= 12; j++) for (let i = -32; i <= 32; i++) { const x = i * 0.5, y = j * 1.4 + Math.sin(x * 0.15 + j) * 0.2; A.push([x, y, i % 2 ? 0.35 : 0.38, i % 2 ? 0.7 : 0.8]); mk('sugar', x, y, Math.hypot(x - 1.5, y - 1.4)); }
        for (let j = -12; j < 12; j++) for (let x = -16; x < 16; x += 2.5 + r() * 3) for (let m = 1; m <= 3; m++) { const y = j * 1.4 + m * 0.35 + Math.sin(x * 0.15 + j) * 0.2; A.push([x, y, 0.2, 0.45]); if (m === 2) mk('bridge', x, y, Math.hypot(x + 1.5, y + 2)); }
        return A;
      },
    },
    tardigrade: {
      story: 'In 1773 Johann Goeze found these in pond moss and called them "little water bears". They can survive drying out, freezing and even space.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5;
        SEM.ground(c, H, r);
        if (fov > 10) {                     // its face: a round mouth ringed with little lips
          SEM.body(c, ell(c, -14, 0, 78, 56), 2.5, 60);
          for (let rad = 10; rad < 70; rad += 5 + r() * 3) { const pts = []; for (let a = -2.2; a <= 2.2; a += 0.1) pts.push([6 + Math.cos(a) * rad * 1.05 - rad * 0.4, Math.sin(a) * rad * 0.8 + Math.sin(a * 7 + rad) * 0.4]); SEM.tube(c, pts, 0.7, 0); }
          for (let k = 0; k < 26; k++) { const a = (k / 26) * TAU; c.save(); c.translate(8 + Math.cos(a) * 5.6, Math.sin(a) * 5.6); c.rotate(a); SEM.body(c, ell(c, 0, 0, 1.4, 0.75), 0.25, 2, 160); c.restore(); }
          SEM.hole(c, 8, 0, 3.6);
          SEM.sphere(c, 2, -13, 1.6); SEM.sphere(c, 2, 13, 1.6);
          mk('mouth', 8, 0); mk('lips', 8 + Math.cos(-0.8) * 5.6, Math.sin(-0.8) * 5.6); mk('sense', 2, -13); mk('wrinkle', 6 + Math.cos(2.2) * 16 * 1.05 - 16 * 0.4, Math.sin(2.2) * 16 * 0.8);
          for (let k = 0; k < 60; k++) { const a = r() * TAU, d = 12 + r() * 40; SEM.sphere(c, -14 + Math.cos(a) * d, Math.sin(a) * d * 0.7, 0.25 + r() * 0.3, 0); }
        } else {                            // its skin close up: rows of tiny bumps
          SEM.body(c, () => { c.beginPath(); c.rect(-H, -H, 2 * H, 2 * H); }, 0, H, 120);
          for (const [x, y] of cellsNet(r, H, 0.75, 0.2)) { SEM.sphere(c, x, y, 0.2 + r() * 0.12); mk('bump', x, y, Math.hypot(x - 0.6, y - 0.6)); }
        }
      },
      stm: (r, near, mk) => chains(r, 0.95, 0.52, true, r() * Math.PI, mk),
    },
    snowflake: {
      story: 'In 1885 Wilson Bentley, a farmer, became the first person to photograph a snowflake. He took over 5,000 pictures and never found two the same.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5;
        SEM.ground(c, H, r);
        if (fov > 10) {                     // the edge of an ice arm, with steps and frozen cloud droplets (rime)
          const ys = -15, path = () => { c.beginPath(); c.moveTo(-H, ys + 8); c.lineTo(-8, ys); c.lineTo(H, ys + 30); c.lineTo(H, H); c.lineTo(-H, H); c.closePath(); };
          SEM.body(c, path, 2.5, H, 150);
          for (const d of [6, 13, 23, 36]) SEM.tube(c, [[-H, ys + 8 + d], [-8, ys + d], [H, ys + 30 + d]], 0.5, 0);
          mk('edge', 6, ys + (30 * 14) / (H + 8)); mk('step', 12, ys + 13 + (30 * 20) / (H + 8));
          for (let k = 0; k < 6; k++) { const x = k ? (r() - 0.5) * 1.6 * H : -12, y = k ? ys + 20 + r() * 50 : 12, s = 1 + r() * 2; if (!k) mk('pit', x, y); c.save(); c.translate(x, y); SEM.body(c, () => { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * TAU) / 6; i ? c.lineTo(Math.cos(a) * s, Math.sin(a) * s) : c.moveTo(Math.cos(a) * s, Math.sin(a) * s); } }, 0.3, s, 60); c.restore(); }
          for (let k = 0; k < 11; k++) { const x = k ? (r() - 0.5) * 2 * H : 9, y = k ? ys + (r() - 0.2) * 60 : -6; SEM.sphere(c, x, y, 2 + r() * 6); if (!k) mk('rime', x, y); }
        } else {
          SEM.body(c, () => { c.beginPath(); c.rect(-H, -H, 2 * H, 2 * H); }, 0, H, 150);
          for (let k = -8; k <= 8; k++) { const pts = []; for (let x = -H; x <= H; x += 0.3) pts.push([x, k * 0.8 + Math.sin(x * 0.5 + k) * 0.25 + x * 0.2]); SEM.tube(c, pts, 0.08, 0); }
          mk('step', 1, 1.25);
          for (let k = 0; k < 8; k++) { const x = k ? (r() - 0.5) * 2 * H : -1.2, y = k ? (r() - 0.5) * 2 * H : -0.9, s = 0.3 + r() * 0.5; if (!k) mk('pit', x, y); c.save(); c.translate(x, y); SEM.body(c, () => { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * TAU) / 6; i ? c.lineTo(Math.cos(a) * s, Math.sin(a) * s) : c.moveTo(Math.cos(a) * s, Math.sin(a) * s); } }, 0.08, s, 55); c.restore(); }
        }
      },
      stm(r, near, mk) {                              // ice: water molecules in six-sided rings, with one step up to the next layer
        const A = [], step = 1.5 + r() * 1.5;
        mk('step', step - 0.4, 0.8);
        honeycomb(0.452, 16, (x, y, sub) => {
          if (r() < 0.02 || Math.hypot(x + 1.2, y - 2) < 0.1) { mk('vac', x, y, Math.hypot(x + 1.2, y - 2)); return; }
          A.push([x, y, 0.2, (sub ? 0.55 : 0.75) + (x + y * 0.5 > step ? 0.3 : 0)]);
          if (!sub) { mk('mol', x, y, Math.hypot(x + 2, y + 1.5)); mk('ring', x + 0.452, y + 0.261, Math.hypot(x - 0.5, y + 2.6)); }
        });
        return A;
      },
      xray(c, size, mk) {                   // ice crystal: a six-sided pattern of spots
        c.fillStyle = '#d9d6cc'; c.fillRect(0, 0, size, size);
        const m = size / 2, spot = (x, y, s, a) => { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(20,20,20,${a})`); g.addColorStop(1, 'rgba(20,20,20,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s); };
        spot(m, m, size * 0.06, 0.9);
        mk('beam', 0.5, 0.5); mk('spot', 0.5 + 0.11, 0.5); mk('six', 0.5 + 0.055, 0.5 - 0.0953);
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
          const x = (i + j / 2) * size * 0.11, y = j * 0.866 * size * 0.11, d = Math.hypot(x, y);
          if ((!i && !j) || d > size * 0.45) continue;
          spot(m + x, m + y, size * 0.02, Math.min(1, 1.1 * Math.exp(-d / (size * 0.3)) + 0.25));
        }
      },
      xstory: 'Shine X-rays through a crystal and they scatter into a pattern of spots. The six-sided pattern shows ice molecules sit in six-sided rings.',
    },
    pollen: {
      story: 'In 1827 Robert Brown watched specks from inside pollen grains jiggle about in water. Much later, Albert Einstein explained why: they are being bumped by water molecules.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5, kind = (near && near.kind) || 'sunflower';
        SEM.ground(c, H, r);
        const spines = (R, n, len) => {
          const sp = [];
          for (let k = 0; k < n; k++) { const z = r() * 1.1 - 0.1, a = r() * TAU, q = Math.sqrt(1 - z * z); sp.push([Math.cos(a) * q, Math.sin(a) * q, z]); }
          sp.sort((p, q) => p[2] - q[2]);
          for (const [x, y, z] of sp) {
            const bx = x * R, by = y * R, tx = x * (R + len), ty = y * (R + len), d = Math.hypot(x, y) || 1, nx = -y / d, ny = x / d, bw = len * 0.35;
            c.fillStyle = '#9a9a9a'; c.beginPath(); c.moveTo(bx + nx * bw, by + ny * bw); c.lineTo(tx, ty); c.lineTo(bx - nx * bw, by - ny * bw); c.closePath(); c.fill();
            c.strokeStyle = 'rgba(240,240,240,.8)'; c.lineWidth = len * 0.06; c.stroke();
            if (z > 0.6) SEM.sphere(c, bx, by, bw * 0.7, 0);
          }
        };
        const net = (path, sp, w) => { c.save(); path(); c.clip(); const P = cellsNet(r, H, sp, sp * 0.3); for (let i = 0; i < P.length; i++) { const [x, y] = P[i]; SEM.tube(c, [[x - sp / 2, y], [x, y - sp * 0.55], [x + sp / 2, y]], w, 0); SEM.tube(c, [[x - sp / 2, y], [x - sp / 2, y + sp * 0.6]], w, 0); } c.restore(); };
        if (fov > 10) {
          if (kind === 'sunflower') {
            SEM.sphere(c, 0, 0, 15); c.save(); c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.clip(); for (let k = 0; k < 250; k++) SEM.hole(c, (r() - 0.5) * 30, (r() - 0.5) * 30, 0.15 + r() * 0.12); c.restore(); spines(15, 70, 4.5);
            mk('spike', 13.5, -9); mk('holes', -4, 5);
          } else if (kind === 'pine') {
            for (const sx of [-19, 19]) { SEM.body(c, ell(c, sx, 5, 16, 15), 1.5, 16, 125); net(ell(c, sx, 5, 15, 14), 1.6, 0.35); }
            SEM.body(c, ell(c, 0, 0, 23, 19), 2, 22, 150);
            mk('sac', -13, 9); mk('body', 4, -6);
            c.save(); ell(c, 0, 0, 22, 18)(); c.clip(); for (let k = 0; k < 300; k++) SEM.sphere(c, (r() - 0.5) * 46, (r() - 0.5) * 38, 0.25 + r() * 0.3, 0); c.restore();
          } else if (kind === 'lily') {
            SEM.body(c, ell(c, 0, 0, 50, 25, -0.2), 2, 45, 110);
            net(ell(c, 0, 0, 49, 24, -0.2), 4, 0.9);
            c.strokeStyle = 'rgba(25,25,25,.8)'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, 40, 4, -0.2, 0, TAU); c.stroke();
            mk('net', 10, 12); mk('groove', -8, 3.6);
          } else {
            SEM.sphere(c, 0, 0, 15); c.save(); c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.clip(); for (let k = 0; k < 400; k++) SEM.sphere(c, (r() - 0.5) * 30, (r() - 0.5) * 30, 0.18 + r() * 0.15, 0); c.restore();
            SEM.tube(c, Array.from({ length: 33 }, (_, i) => [6 + Math.cos((i / 32) * TAU) * 2.2, -5 + Math.sin((i / 32) * TAU) * 2.2]), 1.1); SEM.hole(c, 6, -5, 1.6); SEM.sphere(c, 6, -5, 0.9, 0);
            mk('pore', 6, -5); mk('bumps', -6, 6);
          }
        } else {
          SEM.body(c, () => { c.beginPath(); c.rect(-H, -H, 2 * H, 2 * H); }, 0, H, 130);
          if (kind === 'sunflower') {
            for (let k = 0; k < 120; k++) { const x = (r() - 0.5) * 2 * H, y = (r() - 0.5) * 2 * H; SEM.hole(c, x, y, 0.08 + r() * 0.08); mk('holes', x, y, Math.hypot(x + 0.9, y + 0.6)); }
            mk('spike', 0.2, -0.6, -1);
            c.fillStyle = '#a0a0a0'; c.beginPath(); c.moveTo(-1.8, 1.8); c.quadraticCurveTo(0, 0.5, 2.2, -3.4); c.quadraticCurveTo(0.2, 0.6, 1.9, 2); c.closePath(); c.fill(); c.strokeStyle = '#efefef'; c.lineWidth = 0.12; c.stroke();
          } else if (kind === 'lily') {
            for (let k = 0; k < 200; k++) SEM.sphere(c, (r() - 0.5) * 2 * H, (r() - 0.5) * 2 * H, 0.06 + r() * 0.06, 0);
            for (const [x, y] of cellsNet(r, H, 4, 1)) for (let i = 0; i < 8; i++) { const px = x + (i - 4) * 0.25, py = y - Math.abs(i - 4) * 0.12; SEM.sphere(c, px, py, 0.2); mk('net', px, py, Math.hypot(px - 0.5, py - 0.4)); }
            mk('bumps', -0.9, 1.0);
          } else if (kind === 'pine') {
            for (const [x, y] of cellsNet(r, H, 1.6, 0.4)) { SEM.tube(c, [[x - 0.8, y], [x, y - 0.9], [x + 0.8, y]], 0.25, 0); SEM.tube(c, [[x - 0.8, y], [x - 0.8, y + 0.95]], 0.25, 0); mk('net', x, y - 0.9, Math.hypot(x - 0.5, y - 0.5)); }
          } else for (const [x, y] of cellsNet(r, H, 0.6, 0.25)) { SEM.sphere(c, x, y, 0.18 + r() * 0.12); mk('bumps', x, y, Math.hypot(x - 0.4, y - 0.4)); }
        }
      },
      stm(r, near, mk) {                              // sporopollenin, the toughest natural plastic: a lumpy tangle
        const A = [];
        mk('poly', 0, 0);
        for (let k = 0; k < 140; k++) { let x = (r() - 0.5) * 32, y = (r() - 0.5) * 32, a = r() * TAU; for (let i = 0; i < 12; i++) { A.push([x, y, 0.45, 0.4 + r() * 0.3]); a += (r() - 0.5) * 1.2; x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; } }
        return A;
      },
    },
    dna: {
      story: 'In 1879 Walther Flemming stained cells and watched threads appear and split as cells divided. He named the threads chromatin, and the splitting mitosis.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5;
        SEM.ground(c, H, r);
        const chromatid = (pts, w) => { SEM.tube(c, pts, w); for (let i = 0; i < pts.length * 3; i++) { const p = pts[Math.floor(r() * pts.length)]; SEM.sphere(c, p[0] + (r() - 0.5) * w * 0.7, p[1] + (r() - 0.5) * w * 0.7, w * 0.22, 0); } };
        if (fov > 10) {                     // a squashed dividing cell: its 16 chromosomes spread out, each an X of two copies
          SEM.body(c, ell(c, -13, 11, 7, 6), 1, 7, 120);
          mk('nucleus', -13, 11);
          for (let k = 0; k < 16; k++) {
            const x = (r() - 0.5) * 48, y = (r() - 0.5) * 48, a = r() * TAU, L = 6 + r() * 9, f = 0.3 + r() * 0.2, ca = Math.cos(a), sa = Math.sin(a);
            const w = Math.hypot(x - 3, y - 3); mk('centro', x, y, w); mk('chrom', x + ca * L * (1 - f) * 0.7, y + sa * L * (1 - f) * 0.7, w);
            for (const sg of [-1, 1]) {
              const pts = [];
              for (let s = -L * f; s <= L * (1 - f) + 0.01; s += L / 12) { const off = sg * (0.35 + Math.abs(s) / L * 0.9), bend = Math.sin(s * 0.3) * 0.3; pts.push([x + ca * s - sa * (off + bend), y + sa * s + ca * (off + bend)]); }
              chromatid(pts, 1.1);
            }
          }
        } else {                            // one chromosome up close: DNA fibre looped and packed tight
          c.save(); c.beginPath(); for (let x = -H; x <= H; x += 0.3) c.lineTo(x, -2.6 + Math.sin(x * 0.3) * 0.4); for (let x = H; x >= -H; x -= 0.3) c.lineTo(x, 2.6 + Math.sin(x * 0.3) * 0.4); c.closePath();
          c.fillStyle = '#6c6c6c'; c.fill(); c.clip();
          mk('loop', 0.6, 0.4);
          for (let k = 0; k < 900; k++) { const x = k ? (r() - 0.5) * 2 * H : 0.6, y = k ? (r() - 0.5) * 6 : 0.4, rad = k ? 0.06 + r() * 0.12 : 0.2, a0 = r() * TAU, pts = []; for (let i = 0; i <= 10; i++) { const a = a0 + (i / 10) * 5.5; pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.7]); } SEM.tube(c, pts, 0.035, 0); }
          for (let k = 0; k < 400; k++) SEM.sphere(c, (r() - 0.5) * 2 * H, (r() - 0.5) * 6, 0.04 + r() * 0.04, 0);
          c.restore();
        }
      },
      stm(r, near, mk) {                              // DNA lying on graphite: two twisting backbones, a turn every 3.4 nm
        const A = [];
        for (let j = -70; j <= 70; j++) for (let i = -70; i <= 70; i++) { const x = i * 0.246 + j * 0.123, y = j * 0.213; if (Math.abs(x) < 16 && Math.abs(y) < 16) { A.push([x, y, 0.12, 0.16]); mk('graphite', x, y, Math.hypot(x - 1.8, y + 3.2)); } }
        for (let m = 0; m < 2; m++) {
          let a = 0.35 + (r() - 0.5) * 0.1, x = -18 * Math.cos(a) - Math.sin(a) * m * 6.5, y = -18 * Math.sin(a) + Math.cos(a) * m * 6.5;
          for (let s = 0; s < 40; s += 0.17) {
            a += (r() - 0.5) * 0.006; x += Math.cos(a) * 0.17; y += Math.sin(a) * 0.17;
            const nx = -Math.sin(a), ny = Math.cos(a), ph = (s / 3.4) * TAU;
            A.push([x, y, 1.0, 0.12]);
            for (const off of [0, 2.4]) { const q = Math.sin(ph + off), z = Math.cos(ph + off); if (Math.round(s / 0.17) % 2) { A.push([x + nx * q, y + ny * q, 0.38, 0.35 + 0.35 * (z + 1) / 2]); if (!m && !off) mk('backbone', x + nx * q, y + ny * q, Math.hypot(x + nx * q + 2.5, y + ny * q + 1.2) - z * 0.3); } }
            if (Math.round(s / 0.17) % 4 === 0) A.push([x + nx * Math.sin(ph + 1.2) * 0.3, y + ny * Math.sin(ph + 1.2) * 0.3, 0.3, 0.3]);
            if (!m) { mk('turn', x, y, Math.hypot(x - 2.4, y - 0.9)); mk('rungs', x, y, Math.hypot(x + 0.4, y + 0.2)); }
          }
        }
        return A;
      },
      xray(c, size, mk) {                   // like Photo 51: an X of smudges means a helix; the dark arcs top and bottom are the rungs, 0.34 nm apart
        const m = size / 2;
        const g = c.createRadialGradient(m, m, 0, m, m, size * 0.55); g.addColorStop(0, '#9a9a96'); g.addColorStop(1, '#5d5c58'); c.fillStyle = g; c.fillRect(0, 0, size, size);
        const blot = (x, y, w, h, a) => { const gg = c.createRadialGradient(x, y, 0, x, y, Math.max(w, h)); gg.addColorStop(0, `rgba(25,25,22,${a})`); gg.addColorStop(1, 'rgba(25,25,22,0)'); c.save(); c.translate(x, y); c.scale(w / Math.max(w, h), h / Math.max(w, h)); c.translate(-x, -y); c.fillStyle = gg; c.fillRect(x - Math.max(w, h), y - Math.max(w, h), 2 * Math.max(w, h), 2 * Math.max(w, h)); c.restore(); };
        blot(m, m, size * 0.05, size * 0.05, 0.6);
        mk('x', 0.5 + 2 * 0.052 * 0.62, 0.5 - 2 * 0.052); mk('gap', 0.5 + 4 * 0.052 * 0.62, 0.5 - 4 * 0.052); mk('arc', 0.5, 0.5 + 0.43);
        const L = size * 0.052;
        for (let n = 1; n <= 9; n++) {
          if (n === 4) continue;                                       // the missing 4th layer: the two backbones are offset
          for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
            const y = m + sy * n * L, x = m + sx * n * L * 0.62;
            blot(x, y, size * 0.042, size * 0.014, Math.min(1, 1.25 * Math.exp(-n / 8)));
            if (n < 4) blot(x + sx * size * 0.04, y, size * 0.028, size * 0.012, 0.6);
          }
        }
        for (const sy of [-1, 1]) { c.strokeStyle = 'rgba(20,20,18,.75)'; c.lineWidth = size * 0.025; c.beginPath(); c.arc(m, m, size * 0.43, sy > 0 ? Math.PI * 0.38 : Math.PI * 1.38, sy > 0 ? Math.PI * 0.62 : Math.PI * 1.62); c.stroke(); }
        
      },
      xstory: 'In 1952 Rosalind Franklin and Raymond Gosling shone X-rays through DNA and got an X-shaped pattern like this, "Photo 51". The X means a helix. In 1953 James Watson and Francis Crick used it to build their double-helix model.',
    },
    diatoms: {
      story: 'Diatoms were first described in 1703 by an English gentleman who never gave his name. Their glass shells are so even that people used them to test how good a microscope lens was.',
      sem(c, fov, r, near, mk) {
        const H = fov * 1.5, kind = (near && near.kind) || 'round';
        SEM.ground(c, H, r);
        if (fov > 10) {
          if (kind === 'round') {
            SEM.body(c, ell(c, 0, 0, 16, 16), 1.5, 16, 150);
            for (let rho = 2.5; rho < 14.2; rho += 1.1) { const n = Math.floor((TAU * rho) / 1.1); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rho; SEM.hole(c, Math.cos(a) * rho, Math.sin(a) * rho, 0.36); } }
            for (let k = 0; k < 6; k++) SEM.hole(c, (r() - 0.5) * 3, (r() - 0.5) * 3, 0.25 + r() * 0.2);
            SEM.tube(c, Array.from({ length: 65 }, (_, i) => [Math.cos((i / 64) * TAU) * 15.2, Math.sin((i / 64) * TAU) * 15.2]), 0.9, 0);
            for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; SEM.sphere(c, Math.cos(a) * 14.4, Math.sin(a) * 14.4, 0.4, 0); }
            mk('holes', 7, 4); mk('centre', 0, 0); mk('rim', -5, -14.4);
          } else if (kind === 'boat') {
            const L = 48, Hh = 12, lens = () => { c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(0, -Hh * 2, L, 0); c.quadraticCurveTo(0, Hh * 2, -L, 0); };
            SEM.body(c, lens, 2, L, 150);
            for (let x = -L + 3; x < L - 3; x += 1.1) { const h = Hh * (1 - (x / L) ** 2); for (let y = 1.2; y < h - 0.6; y += 0.8) for (const sg of [-1, 1]) SEM.hole(c, x + sg * y * 0.05 * Math.sign(x), sg * y, 0.28); }
            c.strokeStyle = '#141414'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(-L + 4, 0); c.lineTo(-1.5, 0); c.moveTo(1.5, 0); c.lineTo(L - 4, 0); c.stroke();
            SEM.sphere(c, 0, 0, 1.6, 0);
            mk('raphe', -14, 0); mk('knot', 0, 0); mk('rows', 14, 6.5);
          } else {
            SEM.body(c, () => { c.beginPath(); c.roundRect(-50, -28, 100, 56, 8); }, 2, 50, 150);
            for (const y of [-16, -8, 0, 8, 16]) SEM.tube(c, [[-49, y], [49, y]], 0.8, 0);
            for (const y of [-24, 24]) for (let x = -46; x < 46; x += 1.2) SEM.hole(c, x, y, 0.35);
            mk('bands', 6, -8); mk('valve', -6, -24);
          }
        } else {                            // the pores close up: each is a little chamber with a sieve across it
          SEM.body(c, () => { c.beginPath(); c.rect(-H, -H, 2 * H, 2 * H); }, 0, H, 175);
          for (const [x, y] of cellsNet(r, H, 1.25, 0.05)) {
            const w = Math.hypot(x - 0.4, y - 0.4); mk('room', x - 0.3, y - 0.3, w); mk('sieve', x + 0.1, y + 0.05, w); mk('wall', x + 0.625, y, w);
            c.save(); c.translate(x, y);
            c.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * TAU) / 6 + Math.PI / 6; i ? c.lineTo(Math.cos(a) * 0.55, Math.sin(a) * 0.55) : c.moveTo(Math.cos(a) * 0.55, Math.sin(a) * 0.55); }
            c.fillStyle = '#5a5a5a'; c.fill(); c.strokeStyle = '#e6e6e6'; c.lineWidth = 0.06; c.stroke();
            for (let k = 0; k < 13; k++) { const a = k * 2.4, d = Math.sqrt(k / 13) * 0.38; SEM.hole(c, Math.cos(a) * d, Math.sin(a) * d, 0.055); }
            c.restore();
          }
        }
      },
      stm(r, near, mk) {                              // glass: silicon and oxygen atoms in uneven rings, never a neat pattern
        const A = [], S = new Map(), a = 0.537, n = 36;
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
          const x = i * a + j * a / 2, y = j * a * 0.866;
          if (Math.abs(x) > 16 || Math.abs(y) > 16) continue;
          const A0 = [x + (r() - 0.5) * 0.16, y + (r() - 0.5) * 0.16], B0 = [x + a / 2 + (r() - 0.5) * 0.16, y + a * 0.2887 + (r() - 0.5) * 0.16];
          S.set(i + ',' + j + 'a', A0); S.set(i + ',' + j + 'b', B0);
        }
        for (const [k, p] of S) {
          A.push([p[0], p[1], 0.22, 0.75]);
          mk('si', p[0], p[1], Math.hypot(p[0] + 1.5, p[1] + 1.5));
          if (k.endsWith('a')) mk('ring', p[0] + 0.537, p[1] + 0.31, Math.hypot(p[0] - 1.6, p[1] - 1.2));
          if (k.endsWith('a')) { const [i, j] = k.slice(0, -1).split(',').map(Number); for (const nb of [i + ',' + j + 'b', i - 1 + ',' + j + 'b', i + ',' + (j - 1) + 'b']) { const q = S.get(nb); if (q) { const ox = (p[0] + q[0]) / 2, oy = (p[1] + q[1]) / 2; A.push([ox, oy, 0.15, 0.45]); mk('o', ox, oy, Math.hypot(ox + 1.2, oy - 1.8)); } } }
        }
        return A;
      },
    },
  };
  for (const k in DEEP) Object.assign(SPECIMENS[k], DEEP[k]);

  // ---------- the guide: what you are looking at, lens by lens, with markers on the things it names ----------
  const centreOf = (vb) => [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2];
  function nearIn(list, vb, f = (o) => [o.x, o.y]) {     // the item nearest the middle that is well inside the view
    const [cx, cy] = centreOf(vb), m = (vb[2] - vb[0]) * 0.1;
    let best = null, bd = Infinity;
    for (const o of list) { const [x, y] = f(o); if (x < vb[0] + m || x > vb[2] - m || y < vb[1] + m || y > vb[3] - m) continue; const d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  const rot = (x, y, a, lx, ly) => [x + lx * Math.cos(a) - ly * Math.sin(a), y + lx * Math.sin(a) + ly * Math.cos(a)];
  const alongLine = (vb, x, y, a, len) => { const [cx, cy] = centreOf(vb), ca = Math.cos(a), sa = Math.sin(a), u = Math.max(-len / 2, Math.min(len / 2, (cx - x) * ca + (cy - y) * sa)); return { x: x + ca * u, y: y + sa * u }; };

  const GUIDE = {
    pond: {
      spots(s, vb) {
        const o = {}, b = nearIn(s.bugs.filter((q) => !q.z), vb);
        if (b) {
          const R = (lx, ly) => rot(b.x, b.y, b.a, lx, ly), f = b.food[0];
          Object.assign(o, { pm: [b.x, b.y], cil: R(-b.L * 0.3, b.H + 4), food: R(f[0] * b.L * 0.8, f[1] * b.H * 0.8), pump: R(0.55 * b.L, 0), nuc: R(3, 0), groove: R(b.L * 0.05, b.H * 0.5) });
        }
        const al = nearIn(s.algae.map((f) => alongLine(vb, f.x, f.y, f.a, f.len)), vb); if (al) o.alg = [al.x, al.y];
        const ch = nearIn(s.chl.filter((q) => !q[3]), vb, (q) => q); if (ch) o.chl = [ch[0], ch[1]];
        return o;
      },
      '100': ['A drop of pond water. The green threads are algae called spirogyra. The specks moving about are paramecia: each is about 0.2 mm long, smaller than a full stop.', [['Spirogyra', 'alg'], ['Paramecium', 'pm']]],
      '400': ['Now the paramecium shows its slipper shape. It swims by waving thousands of tiny hairs. The little green balls are algae made of just one cell.', [['Paramecium', 'pm'], ['One-celled algae', 'chl'], ['Spirogyra', 'alg']]],
      '1000': ['Close up you can see inside it: bubbles of food it has swallowed, and star-shaped pumps that squirt out extra water so it does not burst.', [['Hairs (cilia)', 'cil'], ['Food bubble', 'food'], ['Water pump', 'pump'], ['Nucleus', 'nuc'], ['Mouth groove', 'groove']]],
      '5k': ['The paramecium\'s skin is a quilt of little ridges. From each one grows a hair called a cilium. The hairs beat in waves, like wind blowing over a field of wheat.', [['Cilia', 'cil'], ['Ridge', 'ridge'], ['Edge of its body', 'edge']]],
      '50k': ['Each cilium grows out of a little pit. The tiny holes hold darts it can shoot out to defend itself.', [['Cilium', 'cil'], ['Pit', 'pit'], ['Dart hole', 'dart'], ['Ridge', 'ridge']]],
      '10m': ['The skin is made of fat molecules packed side by side. Each bump is the head of one molecule. The bigger lump is a protein: a doorway that lets things in and out.', [['Fat molecule', 'lipid'], ['Protein', 'prot']]],
    },
    cells: {
      spots(s, vb) {
        const q = nearIn(s, vb); if (!q) return {};
        const n = [q.x + q.nx, q.y + q.ny];
        return { cell: [q.x - Math.sign(q.nx || 1) * 30, q.y + 6], wall: q.poly[Math.floor(q.poly.length / 4)], nuc: n, nucl: [n[0] + 1.5, n[1] - 1], speck: [q.x + q.dots[0][0], q.y + q.dots[0][1]] };
      },
      '100': ['Onion skin is a single layer of cells, laid like bricks in a wall. Iodine stain turns them yellow-brown so you can see them.', [['A cell', 'cell'], ['Cell wall', 'wall']]],
      '400': ['Each cell has a nucleus, the dark round spot. It holds the cell\'s DNA, the instructions for building an onion.', [['Nucleus', 'nuc'], ['Cell wall', 'wall'], ['Inside of the cell', 'cell']]],
      '1000': ['The darker dots inside the nucleus are nucleoli: that is where the cell builds its protein-making machines. The specks drift as the cell\'s insides flow.', [['Nucleolus', 'nucl'], ['Nucleus', 'nuc'], ['Drifting speck', 'speck'], ['Cell wall', 'wall']]],
      '5k': ['The surface of onion skin. Each cell bulges a little, with a groove where two cells meet.', [['Groove between cells', 'groove'], ['Wrinkle', 'wrinkle'], ['Speck of dust', 'dust']]],
      '50k': ['The cell wall is made of cellulose fibres, laid in layers that cross like a woven basket. Paper and cotton are made of cellulose too.', [['Cellulose fibre', 'fibre'], ['A layer going the other way', 'layer']]],
      '10m': ['Each fibre is a bundle of chains. Every bump is a sugar ring; thousands joined in a row make one chain.', [['Sugar ring', 'ring'], ['A chain', 'chain'], ['Side bump', 'side']]],
    },
    bacteria: {
      spots(s, vb, t, px) {
        if (px < 1) return {};
        const B = [], C = [], R = [];
        for (let tx = Math.floor(vb[0] / 50); tx <= Math.floor(vb[2] / 50); tx++) for (let ty = Math.floor(vb[1] / 50); ty <= Math.floor(vb[3] / 50); ty++) {
          if (tx < 0 || ty < 0 || tx >= 20 || ty >= 20) continue;
          const T = SPECIMENS.bacteria.tile(s, tx, ty); B.push(...T.bunches); C.push(...T.chains); for (const q of T.rods) R.push(q);
        }
        const o = {}, f = (q) => q, b = nearIn(B, vb, f), c = nearIn(C, vb, f), r = nearIn(R, vb, f);
        if (b) o.grape = b; if (c) o.chain = c; if (r) o.rod = [r[0], r[1]];
        return o;
      },
      '100': ['A smear of bacteria, stained purple and pink. At this lens they are much too small to see: just a faint tint.', []],
      '400': ['Now the bacteria show up as tiny dots. Each one is about one thousandth of a millimetre.', [['A bunch of bacteria', 'grape'], ['Rod bacteria', 'rod']]],
      '1000': ['Round ones are cocci. Some grow in bunches like grapes, others in chains. Rod-shaped ones are bacilli. Purple ones have a thick wall that holds the stain; pink ones have a thin wall.', [['Grape bunch', 'grape'], ['Chain', 'chain'], ['Rod (bacillus)', 'rod']]],
      '5k': ['With electrons we can see their real shapes: balls in bunches, and short rods.', [['Cocci', 'cocci'], ['Rod', 'rod']]],
      '50k': ['This coccus is splitting in two. That is how bacteria multiply: one becomes two, two become four... The fine hairs on the rod help it stick to things.', [['Splitting in two', 'split'], ['Sticky hairs (pili)', 'pili'], ['Coccus', 'cocci']]],
      '10m': ['The wall of a bacterium: long sugar chains (the rows) tied together by short protein bridges, like chain mail.', [['Sugar chain', 'sugar'], ['Bridge', 'bridge']]],
    },
    tardigrade: {
      spots(s, vb, t) {
        const P = (lx, ly) => [s.x + lx * 0.45 * s.dir, s.y + ly * 0.45 + Math.sin(t * 2.6)], g = s.globs[0];
        const lf = nearIn(s.leaves.map((f) => alongLine(vb, f.x, f.y, f.a, f.len * 0.6)), vb);
        return { bear: P(0, -40), head: P(150, -20), eye: P(185, -30), pump: P(168, -4), tube: P(212, -5), store: P(g[0] * 190, g[1] * 64), gut: P(-60, 8), legs: P(-45, 82), back: P(-188, 50), claws: P(40, 108), leaf: lf && [lf.x, lf.y] };
      },
      '100': ['A water bear (tardigrade) crawling over a moss leaf. It is about a third of a millimetre long, smaller than a grain of salt.', [['Water bear', 'bear'], ['Moss leaf', 'leaf']]],
      '400': ['It has eight stubby legs, and you can see right through its body. Its gut is green from the moss it has eaten.', [['Head', 'head'], ['Legs', 'legs'], ['Gut', 'gut']]],
      '1000': ['In its head is a muscly pump that sucks food up a tube. The round blobs floating inside are storage cells full of food.', [['Eye spot', 'eye'], ['Food pump', 'pump'], ['Mouth tube', 'tube'], ['Storage cell', 'store']]],
      '5k': ['Its face! A round mouth ringed by little lips. The bumps beside it help it feel and taste.', [['Mouth', 'mouth'], ['Lips', 'lips'], ['Feeler bump', 'sense'], ['Wrinkle', 'wrinkle']]],
      '50k': ['Its skin is covered in tiny bumps. The skin is tough, and it has to shed it to grow, like a crab.', [['Bump', 'bump']]],
      '10m': ['The skin is made of chitin, the same stuff as a beetle\'s shell: long chains with small side bumps.', [['Chitin chain', 'chain'], ['Side bump', 'side']]],
    },
    snowflake: {
      spots(s) {
        const C = 500, b = s.side[1], a = Math.PI / 3, bb = s.bubbles.reduce((p, q) => (Math.hypot(q[0], q[1]) < Math.hypot(p[0], p[1]) ? q : p));
        return { arm: [C + 330, C], arm2: [C + 105, C - 2], centre: [C, C], branch: [C + b.at + Math.cos(a) * b.len * 0.6, C + Math.sin(a) * b.len * 0.6], bubble: [C + bb[0], C + bb[1]], plate: [C + 71, C + 41], ridge: [C - 15, C + 26], hex: [C + 22.5, C - 13] };
      },
      '100': ['A whole snowflake, about 2 mm across. It grew in a cloud, with all six arms growing at the same time in the same weather, so they match.', [['Arm', 'arm'], ['Centre', 'centre'], ['Side branch', 'branch']]],
      '400': ['The arms and their side branches all grow at the same angle, 60 degrees, because water molecules join in six-sided rings.', [['Arm', 'arm2'], ['Centre plate', 'plate']]],
      '1000': ['The middle is a flat six-sided plate of ice, with ridges and rings in it. The circles are tiny bubbles of air trapped as it froze.', [['Air bubble', 'bubble'], ['Ridge', 'ridge'], ['Six-sided ring', 'hex']]],
      '5k': ['The edge of one arm. The balls are cloud droplets that froze onto it (called rime). The lines are steps in the ice.', [['Frozen droplet', 'rime'], ['Step', 'step'], ['Edge', 'edge'], ['Six-sided pit', 'pit']]],
      '50k': ['The ice is made of flat terraces with tiny steps between them, like a staircase for atoms.', [['Step', 'step'], ['Pit', 'pit']]],
      '10m': ['Each bump is one water molecule. They link up in six-sided rings, and that is why snowflakes have six arms! The bright patch is the next layer up.', [['Water molecule', 'mol'], ['Six-sided ring', 'ring'], ['Step up a layer', 'step'], ['Missing molecule', 'vac']]],
      xray: ['X-rays bounce off the rows of molecules and make a pattern of spots. Six-sided spots mean six-sided rings of molecules.', [['Straight-through beam', 'beam'], ['Spot', 'spot'], ['Six around the middle', 'six']]],
    },
    pollen: {
      spots(s, vb) {
        const o = {};
        for (const k of ['sunflower', 'lily', 'pine', 'grass']) {
          const p = nearIn(s.filter((q) => q.kind === k && !q.z), vb); if (!p) continue;
          o[k] = [p.x, p.y];
          const ks = POLLEN_SIZE[k] * p.size, L = (lx, ly) => rot(p.x, p.y, p.a, lx * ks, ly * ks);
          if (k === 'pine') { o.sac = L(30, 14); o.pbody = L(0, -8); }
          if (k === 'sunflower') { o.spike = L(22, 0); o.sbody = L(-6, 6); }
          if (k === 'lily') { o.lnet = L(-16, 8); o.lgroove = L(4, 1.5); }
          if (k === 'grass') { o.gpore = L(8, -6); o.gbody = L(-6, 6); }
        }
        const any = nearIn(s.filter((q) => !q.z), vb); if (any) o.grain = [any.x, any.y];
        return o;
      },
      '100': ['Pollen dust from four kinds of plant. Each grain carries a plant\'s male cells to another flower, so it can make seeds.', [['Pollen grain', 'grain']]],
      '400': ['Every plant makes its own shape of pollen, so scientists can tell which plant it came from.', [['Sunflower', 'sunflower'], ['Lily', 'lily'], ['Pine', 'pine'], ['Grass', 'grass']]],
      '1000': (n) => ({
        sunflower: ['Sunflower pollen: a ball covered in spikes that cling to bees, so the bees carry it to the next flower.', [['Spike', 'spike'], ['Grain', 'sbody']]],
        pine: ['Pine pollen: a body with two air sacs, like water wings, so it can float a long way on the wind.', [['Air sac', 'sac'], ['Body', 'pbody']]],
        lily: ['Lily pollen: a long grain covered in a net pattern, with a groove along it where a tube will grow out.', [['Net pattern', 'lnet'], ['Groove', 'lgroove']]],
        grass: ['Grass pollen: small, smooth and round, with one hole. Grass pollen gives lots of people hay fever!', [['Hole (pore)', 'gpore'], ['Grain', 'gbody']]],
      })[(n && n.kind) || 'sunflower'],
      '5k': (n) => ({
        sunflower: ['A sunflower pollen grain: covered in spikes that hook onto bees, and tiny holes all over.', [['Spike', 'spike'], ['Holes', 'holes']]],
        pine: ['Pine pollen: a body with two air sacs, like water wings, so the wind can carry it a long way.', [['Air sac', 'sac'], ['Body', 'body']]],
        lily: ['Lily pollen is covered in a net of ridges. The long groove is where a tube will grow out to reach the seed.', [['Net of ridges', 'net'], ['Groove', 'groove']]],
        grass: ['Grass pollen is round with one hole. A tube grows out of the hole to reach the seed.', [['Hole (pore)', 'pore'], ['Bumpy skin', 'bumps']]],
      })[(n && n.kind) || 'sunflower'],
      '50k': (n) => ({
        sunflower: ['The base of one spike, with tiny holes around it.', [['Spike', 'spike'], ['Holes', 'holes']]],
        pine: ['The air sac\'s skin is a honeycomb of thin walls: light but strong.', [['Honeycomb wall', 'net']]],
        lily: ['The ridges of the net are made of little rods side by side.', [['Ridge', 'net'], ['Bumps on the floor', 'bumps']]],
        grass: ['Grass pollen\'s skin is covered in tiny bumps.', [['Bump', 'bumps']]],
      })[(n && n.kind) || 'sunflower'],
      '10m': ['Pollen walls are made of sporopollenin, the toughest material any living thing makes. It can last millions of years, so scientists find ancient pollen in rocks.', [['Sporopollenin', 'poly']]],
    },
    dna: {
      spots(s, vb) {
        const o = {}, q0 = nearIn(s.cells.filter((c) => !c.st), vb);
        if (q0) { o.cell = [q0.x - q0.w * 0.32, q0.y - q0.h * 0.3]; o.nuc = [q0.x, q0.y]; }
        const d = nearIn(s.cells.filter((c) => c.st), vb); if (d) o.div = [d.x, d.y];
        for (const st of [1, 2, 3, 4]) { const q = nearIn(s.cells.filter((c) => c.st === st), vb); if (q) o['s' + st] = [q.x, q.y]; }
        const k = nearIn(s.cap, vb); if (k) o.cap = [k.x, k.y];
        o.tip = [500, 800];
        return o;
      },
      '100': ['The tip of an onion root, squashed flat and stained. Roots grow at the tip, so the cells here are busy dividing. The loose cells at the end are the root cap, which protects it like a helmet.', [['Growing tip', 'tip'], ['Root cap', 'cap']]],
      '400': ['Each little box is a cell with a dark nucleus. The cells with dark threads or lines are in the middle of dividing.', [['Cell', 'cell'], ['Nucleus', 'nuc'], ['Dividing cell', 'div']]],
      '1000': ['When a cell divides, its DNA winds up tight into chromosomes. They line up in the middle, then get pulled apart so each new cell gets a full copy.', [['Resting', 'nuc'], ['1. Threads appear', 's1'], ['2. Lined up', 's2'], ['3. Pulled apart', 's3'], ['4. Two new cells', 's4']]],
      '5k': ['All the chromosomes from one cell, spread out. Each X is two copies of the same chromosome, joined at the waist.', [['Chromosome', 'chrom'], ['Waist (centromere)', 'centro'], ['A resting nucleus', 'nucleus']]],
      '50k': ['A chromosome up close: DNA looped and coiled over and over to fit. The DNA in just one of your cells would stretch about 2 metres!', [['Looped DNA', 'loop']]],
      '10m': ['The DNA double helix itself, lying on a sheet of graphite (pencil lead). Two backbones twist round each other, one full turn every 3.4 nm. The rungs between them spell out the genetic code.', [['Backbone', 'backbone'], ['One twist', 'turn'], ['Rungs (the code)', 'rungs'], ['Graphite', 'graphite']]],
      xray: ['The X of smudges means a helix: a spiral. Where the 4th smudge is missing shows there are two strands. The dark arcs at top and bottom show the rungs are stacked 0.34 nm apart.', [['The X', 'x'], ['Missing smudge', 'gap'], ['Dark arc', 'arc']]],
    },
    diatoms: {
      spots(s, vb) {
        const o = {};
        for (const k of ['round', 'boat', 'girdle']) {
          const d = nearIn(s.filter((q) => q.kind === k && !q.z), vb); if (!d) continue;
          o[k] = [d.x, d.y];
          if (k === 'round') { const p = d.plast[0]; o.plast = rot(d.x, d.y, d.a, p[0] * d.size * 0.7, p[1] * d.size * 0.7); o.holes = rot(d.x, d.y, d.a, d.size * 0.55, d.size * 0.35); o.shell = rot(d.x, d.y, d.a, 0, -d.size); }
          if (k === 'boat') o.slit = rot(d.x, d.y, d.a, d.size * 1.7 * 0.45, 0);
        }
        return o;
      },
      '100': ['Diatoms: algae that live inside glass shells. They come in circles, boats and boxes.', [['Round diatom', 'round'], ['Boat diatom', 'boat'], ['Box, seen from the side', 'girdle']]],
      '400': ['The golden-brown blobs are chloroplasts. They turn sunlight into food, and give off the oxygen we breathe.', [['Chloroplast', 'plast'], ['Glass shell', 'shell'], ['Boat diatom', 'boat']]],
      '1000': ['The fine lines on the glass are rows of tiny holes. Boat diatoms can glide along, using the slit down their middle.', [['Rows of holes', 'holes'], ['Middle slit', 'slit'], ['Chloroplast', 'plast']]],
      '5k': (n) => ({
        round: ['A round diatom\'s glass shell, covered in neat rows of holes spreading out from the middle.', [['Holes', 'holes'], ['Middle', 'centre'], ['Rim', 'rim']]],
        boat: ['The slit down the middle is the raphe. The diatom squeezes slime out of it to glide along.', [['Slit (raphe)', 'raphe'], ['Middle knot', 'knot'], ['Rows of holes', 'rows']]],
        girdle: ['Seen from the side: the shell is two halves that fit together like a pill box, with bands round the middle.', [['Bands', 'bands'], ['Lid with holes', 'valve']]],
      })[(n && n.kind) || 'round'],
      '50k': ['Each hole is a little room with a sieve across it, to let water in but keep bigger things out.', [['Room', 'room'], ['Sieve hole', 'sieve'], ['Glass wall', 'wall']]],
      '10m': ['Glass is silicon and oxygen atoms. In glass they join in uneven rings, never a neat pattern like ice.', [['Silicon atom', 'si'], ['Oxygen atom', 'o'], ['Uneven ring', 'ring']]],
    },
  };
  for (const k in GUIDE) SPECIMENS[k].guide = GUIDE[k];

  // Markers: a numbered dot for each feature; the chosen one gets a pulsing ring and a label pointing at it.
  function drawMarks(c, size, list, pos, active, t) {
    const R = size / 2;
    c.save(); c.font = `800 ${Math.max(12, Math.round(size * 0.034))}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    list.forEach(([label], i) => {
      const p = pos[i]; if (!p) return;
      const [x, y] = p;
      if (i === active) {
        const rr = 15 + Math.sin(t * 5) * 3;
        c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
        c.lineWidth = 2.5; c.strokeStyle = '#ffd84a'; c.stroke();
        const tw = c.measureText(label).width + 18, th = Math.max(22, size * 0.055);
        let lx = x + (x < R ? 1 : -1) * (rr + 22 + tw / 2), ly = y - rr - th * 0.6;
        lx = Math.max(R * 0.32 + tw / 2 - R * 0.2, Math.min(size - R * 0.12 - tw / 2, lx)); ly = Math.max(size * 0.12, Math.min(size * 0.8, ly));
        const ex = x + (lx - x) * (rr / Math.hypot(lx - x, ly - y)), ey = y + (ly - y) * (rr / Math.hypot(lx - x, ly - y));
        c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(ex, ey); c.lineTo(lx, ly); c.stroke();
        c.lineWidth = 2; c.strokeStyle = '#ffd84a'; c.stroke();
        c.fillStyle = 'rgba(20,20,30,.85)'; c.beginPath(); c.roundRect(lx - tw / 2, ly - th / 2, tw, th, th / 2); c.fill();
        c.strokeStyle = '#ffd84a'; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = '#fff'; c.fillText(label, lx, ly + 1);
      } else {
        c.fillStyle = 'rgba(255,216,74,.92)'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2;
        c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#222'; c.font = `800 11px system-ui, sans-serif`; c.fillText(i + 1, x, y + 0.5);
        c.font = `800 ${Math.max(12, Math.round(size * 0.034))}px system-ui, sans-serif`;
      }
    });
    c.restore();
  }

  // ---------- tunnelling microscope: a height map, coloured like a real STM scan ----------
  let blobSprite = null;
  function stmImage(atoms, R, half, r) {
    if (!blobSprite) {
      blobSprite = document.createElement('canvas'); blobSprite.width = blobSprite.height = 64;
      const g = blobSprite.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = R;
    const g = cv.getContext('2d'), k = R / (2 * half);
    g.fillStyle = '#000'; g.fillRect(0, 0, R, R); g.globalCompositeOperation = 'lighter';
    for (const [x, y, rad, h] of atoms) {
      const px = (x + half) * k, py = (y + half) * k, pr = rad * k * 1.6;
      if (px < -pr || py < -pr || px > R + pr || py > R + pr) continue;
      g.globalAlpha = Math.min(1, h * 0.3); g.drawImage(blobSprite, px - pr, py - pr, pr * 2, pr * 2);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const im = g.getImageData(0, 0, R, R), d = im.data;
    const hist = new Uint32Array(256);                                  // stretch the heights to use the full colour range
    for (let i = 0; i < d.length; i += 4) hist[d[i]]++;
    const pct = (q) => { let n = 0; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= q * R * R) return v; } return 255; };
    const lo = pct(0.01), hi = Math.max(lo + 8, pct(0.995));
    for (let y = 0; y < R; y++) {
      const line = (r() - 0.5) * 0.05;                               // each scan line comes out a touch different
      for (let x = 0; x < R; x++) {
        const i = (y * R + x) * 4, v = Math.max(0, Math.min(1, 0.06 + ((d[i] - lo) / (hi - lo)) * 0.88 + line + (r() - 0.5) * 0.03));
        d[i] = Math.min(255, v * 2 * 255); d[i + 1] = Math.max(0, Math.min(255, (v * 2 - 0.5) * 255)); d[i + 2] = Math.max(0, Math.min(255, (v * 2 - 1) * 255));
      }
    }
    g.putImageData(im, 0, 0);
    return cv;
  }

  const LENSES = [
    // value, label, field of view in µm, kind
    ['100', 'Light ×100', 2000, 'light'],
    ['400', 'Light ×400', 500, 'light'],
    ['1000', 'Light ×1000', 200, 'light'],
    ['5k', 'Electron ×5,000', 40, 'sem'],
    ['50k', 'Electron ×50,000', 4, 'sem'],
    ['10m', 'Tunnelling ×10,000,000', 0.01, 'stm'],
    ['xray', 'X-ray pattern', 0, 'xray'],
  ];
  const UM = 2;                                     // µm per slide unit: the whole 1000-unit slide is 2 mm across
  const INSTRUMENT = {
    light: 'Light microscopes bend light with glass lenses. People started building them around 1600.',
    sem: 'An electron microscope uses a beam of electrons instead of light. Ernst Ruska and Max Knoll built the first one in 1931. Its pictures have no colour.',
    stm: 'A tunnelling microscope feels the surface with a needle one atom sharp. Gerd Binnig and Heinrich Rohrer built it in 1981. The colours show height.',
  };

  function scaleBar(c, size, um, dark) {
    const target = um / 5, p = 10 ** Math.floor(Math.log10(target)), len = [1, 2, 5, 10].map((m) => m * p).filter((v) => v <= target * 1.0001).pop() || p;
    const w = (len / um) * size, label = len >= 1000 ? +(len / 1000).toFixed(3) + ' mm' : len >= 1 ? +len.toFixed(3) + ' µm' : Math.round(len * 1000) + ' nm';
    const x = size / 2 - w / 2, y = size * 0.85;
    c.font = `700 ${Math.max(11, Math.round(size * 0.035))}px system-ui, sans-serif`; c.textAlign = 'center';
    c.lineWidth = 3; c.strokeStyle = dark ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.8)'; c.fillStyle = dark ? '#fff' : '#111';
    c.strokeRect(x, y, w, 3); c.fillRect(x, y, w, 3);
    c.strokeText(label, size / 2, y - 6); c.fillText(label, size / 2, y - 6);
  }

  function mount(el, key, seed = 1, opt = {}) {
    const spec = SPECIMENS[key];
    if (!spec) return null;
    const lenses = LENSES.filter((l) => l[3] !== 'xray' || spec.xray);
    el.innerHTML = `<div class="scope"><div class="eye"><canvas></canvas></div>
      <div class="scope-ctrl"><label>Lens <select>${lenses.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
      <label class="focus">Focus <input type="range" min="0" max="100" value="12"></label>
      <button type="button" class="btn sm alt auto">🎯 Autofocus</button></div>
      <div class="scope-tip"></div>
      <div class="scope-desc"><p class="say"></p><div class="feats"></div><details class="hist"><summary>📜 Who discovered this?</summary><p></p></details></div></div>`;
    const cv = el.querySelector('canvas'), c = cv.getContext('2d'), sel = el.querySelector('select'), knob = el.querySelector('input'), tip = el.querySelector('.scope-tip'), story = el.querySelector('.hist p'), sayEl = el.querySelector('.say'), feats = el.querySelector('.feats');
    const state = spec.make(rng(seed * 977 + key.length));
    const sharp = 45 + rng(seed + 3)() * 35;
    let lens = lenses[0], view = lens[2] / UM, cx = W / 2, cy = W / 2, last = performance.now(), alive = true, size = 0, dpr = 1;
    let near = null, ox = 0, oy = 0, cache = null, inFocus = false;
    let guide = ['', []], active = 0, picked = false, cycleAt = 0, marks = {}, xmarks = {};
    function showGuide() {
      const g = spec.guide && spec.guide[lens[0]];
      guide = typeof g === 'function' ? g(lens[3] === 'light' ? nearest() : near) : g || ['', []];
      sayEl.textContent = guide[0];
      feats.innerHTML = guide[1].map(([label], i) => `<button type="button" class="feat" data-i="${i}"><b>${i + 1}</b>${label}</button>`).join('');
      active = 0; picked = false; cycleAt = performance.now() + 3500;
    }
    // Clicking a feature that is out of view glides the slide over to the nearest one.
    let glide = null;
    function glideTo(i) {
      const id = guide[1][i] && guide[1][i][1];
      if (!id) return;
      let to = null;
      if (lens[3] === 'light' && spec.guide.spots) {
        const h = W * 1.5, w = spec.guide.spots(state, [cx - h, cy - h, cx + h, cy + h], performance.now() / 1000, size / view);   // search the whole slide, nearest first
        if (w && w[id]) to = [w[id][0], w[id][1]];
      } else if (lens[3] !== 'light' && lens[3] !== 'xray' && cache && cache.marks && cache.marks[id]) {
        to = [cache.marks[id][0], cache.marks[id][1]];
      }
      if (!to) return;
      glide = { light: lens[3] === 'light', from: lens[3] === 'light' ? [cx, cy] : [ox, oy], to, t0: performance.now() };
    }
    feats.onclick = (e) => {
      const b = e.target.closest('.feat');
      if (!b) return;
      active = +b.dataset.i; picked = true;
      if (b.classList.contains('off')) glideTo(active);
    };
    feats.onmouseover = (e) => { const b = e.target.closest('.feat'); if (b) { active = +b.dataset.i; picked = true; } };
    function fit() {
      size = opt.size ? opt.size() : Math.min(el.clientWidth || 300, 340);
      dpr = Math.min(devicePixelRatio || 1, 2);
      cv.style.width = cv.style.height = size + 'px';
      cv.width = cv.height = Math.round(size * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      cache = null;
    }
    function texts() {
      const off = Math.abs(+knob.value - sharp), sharpNow = off < 4;
      inFocus = sharpNow;
      cv.style.filter = sharpNow ? 'none' : `blur(${Math.min(8, off * 0.16).toFixed(1)}px)`;
      let t = 'Turn the focus knob until it looks sharp. Drag to move the slide.';
      if (sharpNow) t = lens[3] === 'light' && spec.hint && view > spec.hint[0] ? spec.hint[1] : '';
      tip.textContent = t;
      story.textContent = (lens[3] === 'xray' ? spec.xstory : lens[3] === 'light' ? spec.story : INSTRUMENT[lens[3]]);
    }
    function nearest() {
      let best = null, bd = Infinity;
      if (spec.things) for (const o of spec.things(state)) { const d = Math.hypot(o.x - cx, o.y - cy); if (d < bd) { bd = d; best = o; } }
      return best;
    }
    sel.onchange = () => {
      const was = lens;
      lens = lenses.find((l) => l[0] === sel.value) || lenses[0];
      glide = null;
      if (lens[3] === 'light') {
        const old = view; view = lens[2] / UM;
        if (was[3] === 'light' && view < old) { const b = nearest(); if (b) { cx = b.x; cy = b.y; } }   // zooming in: centre on the nearest living thing
      } else if (was[3] === 'light') {      // going past light: pick the thing under the cross-hairs to look at
        near = nearest(); if (near && Math.hypot(near.x - cx, near.y - cy) < view) { cx = near.x; cy = near.y; } else near = null;
      }
      if (lens[3] !== 'light') { ox = oy = 0; cache = null; }
      clamp(); texts(); showGuide();
      if (opt.onchange) opt.onchange();
    };
    knob.oninput = texts;
    // Autofocus: hunt past the sharp spot and settle back on it, like a real camera.
    let hunting = null;
    el.querySelector('.auto').onclick = () => {
      cancelAnimationFrame(hunting);
      const from = +knob.value, dir = sharp >= from ? 1 : -1, over = sharp + dir * 8, t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 900);
        const v = k < 0.65 ? from + (over - from) * (k / 0.65) : over + (sharp - over) * ((k - 0.65) / 0.35);
        knob.value = Math.max(0, Math.min(100, Math.round(v)));
        texts();
        if (k < 1) hunting = requestAnimationFrame(step); else { knob.value = Math.round(sharp); texts(); }
      };
      hunting = requestAnimationFrame(step);
    };
    function clamp() {
      const h = view / 2; cx = Math.max(h, Math.min(W - h, cx)); cy = Math.max(h, Math.min(W - h, cy));
      const f = lens[2]; ox = Math.max(-f, Math.min(f, ox)); oy = Math.max(-f, Math.min(f, oy));
    }
    let drag = null;
    cv.onpointerdown = (e) => { glide = null; drag = [e.clientX, e.clientY, cx, cy, ox, oy]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (lens[3] === 'light') { const k = view / size; cx = drag[2] - dx * k; cy = drag[3] - dy * k; }
      else if (lens[3] !== 'xray') { const k = lens[2] / size; ox = drag[4] - dx * k; oy = drag[5] - dy * k; }
      clamp();
    };
    cv.onpointerup = cv.onpointercancel = () => (drag = null);
    function build() {
      const r = rng((seed * 131 + Math.round(cx) * 7 + Math.round(cy) * 13 + lens[0].length * 977) >>> 0);
      const R = Math.min(2400, Math.round(3 * size * dpr));
      const mm = {}, mk = (k) => (id, x, y, w = 0) => { const m = mm[id]; if (!m || w < m[2]) mm[id] = [x * k, y * k, w]; };
      if (lens[3] === 'stm') return { lens: lens[0], img: stmImage(spec.stm(r, near, mk(0.001)), Math.min(1100, R), 15, r), t0: performance.now(), marks: mm };
      const img = document.createElement('canvas'); img.width = img.height = R;
      const g = img.getContext('2d'), k = R / (3 * lens[2]);
      g.setTransform(k, 0, 0, k, R / 2, R / 2);
      spec.sem(g, lens[2], r, near, mk(1));
      return { lens: lens[0], img, t0: performance.now(), marks: mm };
    }
    function frame(now) {
      if (!alive) return;
      if (!cv.isConnected) { alive = false; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = now / 1000, mode = lens[3], darkBg = mode !== 'light' || spec.bg < '#4';
      if (glide) {
        if (glide.light !== (mode === 'light')) glide = null;
        else {
          const k = Math.min(1, (now - glide.t0) / 700), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;   // ease in and out
          const x = glide.from[0] + (glide.to[0] - glide.from[0]) * e, y = glide.from[1] + (glide.to[1] - glide.from[1]) * e;
          if (glide.light) { cx = x; cy = y; } else { ox = x; oy = y; }
          clamp();
          if (k >= 1) glide = null;
        }
      }
      if (mode === 'light') {
        const s = size / view;
        c.save();
        c.fillStyle = spec.bg; c.fillRect(0, 0, size, size);
        c.translate(size / 2, size / 2); c.scale(s, s); c.translate(-cx, -cy);
        const vb = [cx - view / 2, cy - view / 2, cx + view / 2, cy + view / 2];
        spec.draw(c, state, t, dt, vb, s);
        if (guide[1].length && spec.guide.spots) { const w = spec.guide.spots(state, vb, t, s); for (const k in w) if (w[k]) w[k] = [(w[k][0] - cx) * s + size / 2, (w[k][1] - cy) * s + size / 2]; marks = w; }
        c.restore();
        c.globalAlpha = 1;
        if (!darkBg) {
          const lamp = c.createRadialGradient(size * 0.42, size * 0.38, 0, size * 0.5, size * 0.5, size * 0.75);
          lamp.addColorStop(0, 'rgba(255,255,240,.10)'); lamp.addColorStop(1, 'rgba(60,50,20,.10)');
          c.fillStyle = lamp; c.fillRect(0, 0, size, size);
        }
      } else if (mode === 'xray') {
        spec.xray(c, size, (id, x, y) => (xmarks[id] = [x * size, y * size]));
        marks = xmarks;
      } else {
        if (!cache || cache.lens !== lens[0]) cache = build();
        const R = cache.img.width, f = lens[2], sw = R / 3, sx = ((ox - f / 2 + 1.5 * f) / (3 * f)) * R, sy = ((oy - f / 2 + 1.5 * f) / (3 * f)) * R;
        c.fillStyle = '#000'; c.fillRect(0, 0, size, size);
        const p = mode === 'stm' ? Math.min(1, (now - cache.t0) / 1800) : 1;   // the tip scans the picture line by line
        if (p > 0) c.drawImage(cache.img, sx, sy, sw, sw * p, 0, 0, size, size * p);
        if (p < 1) { c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(0, size * p - 1, size, 2); }
        marks = {};
        if (p >= 1) for (const k in cache.marks) { const [x, y] = cache.marks[k]; marks[k] = [((x - ox) / f) * size + size / 2, ((y - oy) / f) * size + size / 2]; }
      }
      c.globalAlpha = mode === 'sem' ? 0.12 : darkBg ? 0.05 : 0.07; c.fillStyle = grainPattern(c); c.fillRect(0, 0, size, size); c.globalAlpha = 1;
      if (mode !== 'xray') scaleBar(c, size, mode === 'light' ? view * UM : lens[2], darkBg);
      const v = c.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.5);   // light falls off at the edge
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
      c.fillStyle = v; c.fillRect(0, 0, size, size);
      // feature markers (only once it is in focus; a blurry picture would blur them too)
      const pos = guide[1].map(([, id]) => { const q = marks[id]; return q && Math.hypot(q[0] - size / 2, q[1] - size / 2) < size * 0.44 ? q : null; });
      const chips = feats.children;
      for (let i = 0; i < chips.length; i++) { chips[i].classList.toggle('off', !pos[i]); chips[i].classList.toggle('on', i === active); }
      if (!picked && guide[1].length > 1 && now > cycleAt) {      // step through the features on its own until someone picks one
        cycleAt = now + 3500;
        for (let k = 1; k <= guide[1].length; k++) { const j = (active + k) % guide[1].length; if (pos[j]) { active = j; break; } }
      }
      if (inFocus) drawMarks(c, size, guide[1], pos, active, t);
      requestAnimationFrame(frame);
    }
    if (opt.lens && lenses.some((l) => l[0] === opt.lens)) { sel.value = opt.lens; sel.onchange(); }
    fit(); texts(); showGuide();
    requestAnimationFrame(frame);
    return { stop() { alive = false; }, fit, lens: () => sel.value };
  }

  window.KN_SCOPE = { mount, keys: Object.keys(SPECIMENS) };
})();
