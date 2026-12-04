// Doplněk „Mordor“, druhá věž: Železný pas. Orthanc (černá věž ze čtyř srostlých pilířů se čtyřmi rohy nahoře) uprostřed
// kruhové hradby s branou, uvnitř vydlážděné cesty paprskovitě od věže, sloupy s řetězy, pařezy, šachty kováren se žárem
// a kouřem, pochodující skřeti, na bráně prapory s bílou rukou, na vrcholu Saruman s palantírem, kolem krouží hejno
// havranů (crebain), které létá špehovat okolní domy, a občas udeří modrý blesk. Když se Oko z Barad-dûru podívá na
// Orthanc, palantír se rozžhaví. Zapíná se stejným přepínačem jako Barad-dûr (l-mordor). Data: getPluginData('mordor').isengard.
(() => {
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  let unsubs = [], pop = null;
  const closePop = () => { if (pop) { pop.remove(); pop = null; } };
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (n) => rng(n * 7919 + 3)();
  const hull = (pts) => {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  const OBSIDIAN = ['#050608', '#0b0d12', '#12151c', '#1b1f29', '#262b38', '#363d4e', '#56607a'];
  const VYSKA = 70, ROH = 84, HW = 8;                       // tělo věže, špičky rohů, výška hradby (m)

  Izomapa.registerPlugin('mordor_isengard', {
    onInit(api) {
      const D = api.getPluginData('mordor')?.isengard;
      if (!D || !D.vez) return;
      const toImg = api.toImg, gz = api.gz;
      const [OX, OY] = D.vez, OZ = gz(OX, OY), R = D.r || 34, BR = (D.brana ?? 180) * Math.PI / 180;
      const zapnuto = () => document.getElementById('l-mordor')?.checked;
      const P0 = toImg(OX, OY, OZ), ex = toImg(OX + 1, OY, OZ), ey = toImg(OX, OY + 1, OZ), ez = toImg(OX, OY, OZ + 1);
      const KH = Math.hypot(ex[0] - P0[0], ey[0] - P0[0]), KG = Math.hypot(ex[1] - P0[1], ey[1] - P0[1]), KV = P0[1] - ez[1];
      const W = (a, r) => [OX + Math.cos(a) * r, OY + Math.sin(a) * r];       // bod ve světě: úhel od východu, vzdálenost od věže
      const predni = (a) => Math.cos(a) + Math.sin(a) < 0;                   // normála míří k divákovi (ten kouká od jihozápadu)
      const SPOKES = Array.from({ length: 8 }, (_, k) => BR + k * Math.PI / 4);
      const brana = (a) => { const d = Math.atan2(Math.sin(a - BR), Math.cos(a - BR)); return Math.abs(d) * R < 3.2; };

      // ---------- statické kresby v pixelech obrázku mapy (nezávisí na pohledu), znovu jen podle noci ----------
      const plat = (pts) => {                                 // plátno pokrývající body obrázku (+ okraj); vrátí {c, g, bx, by, I}
        const bx = Math.floor(Math.min(...pts.map((p) => p[0]))) - 4, by = Math.floor(Math.min(...pts.map((p) => p[1]))) - 4;
        const c = document.createElement('canvas'); c.width = Math.ceil(Math.max(...pts.map((p) => p[0]))) + 4 - bx; c.height = Math.ceil(Math.max(...pts.map((p) => p[1]))) + 4 - by;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false; c._bx = bx; c._by = by;
        return { c, g, bx, by, I: (x, y, z) => { const q = toImg(x, y, z); return [q[0] - bx, q[1] - by]; } };
      };
      const fill = (g, pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
      const tm = (noc) => (r, g, b) => { const k = 1 - 0.55 * noc / 4; return `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`; };

      // šachty kováren mezi cestami, pařezy, sloupy s řetězy podél cest
      const r0 = rng(1234);
      const SACHTY = SPOKES.map((a, k) => { const aa = a + Math.PI / 8 + (r0() - 0.5) * 0.25, rr = 15 + r0() * (R - 23); const [x, y] = W(aa, rr); return { x, y, z: gz(x, y), r: 2.2 + r0() * 1.4, f: r0() * 6 }; }).filter((_, k) => k % 4 !== 1);
      const PAREZY = []; for (let k = 0; k < 40; k++) { const a = r0() * Math.PI * 2, rr = 11 + r0() * (R - 14); if (SPOKES.some((s) => Math.abs(Math.sin(a - s)) * rr < 2.5 && Math.cos(a - s) > 0)) continue; const [x, y] = W(a, rr); if (SACHTY.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 2)) continue; PAREZY.push([x, y, gz(x, y), 0.35 + r0() * 0.4]); }
      const SLOUPY = []; for (const a of SPOKES) for (let rr = 13; rr < R - 3; rr += 6) for (const sg of [-1, 1]) { const [x, y] = W(a, rr); SLOUPY.push([x - Math.sin(a) * sg * 2.4, y + Math.cos(a) * sg * 2.4]); }

      const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
      const PB = (D.predbrani || []).map(([x, y]) => [x, y, gz(x, y)]);
      const pbb = PB.length ? [Math.min(...PB.map((p) => p[0])), Math.min(...PB.map((p) => p[1])), Math.max(...PB.map((p) => p[0])), Math.max(...PB.map((p) => p[1]))] : [OX, OY, OX, OY];
      const kruh = (r, z0 = 0) => Array.from({ length: 96 }, (_, k) => { const a = k / 96 * Math.PI * 2, [x, y] = W(a, r); return [x, y, gz(x, y) + z0]; });
      const zemCache = {};
      function zemObr(noc) {
        if (zemCache[noc]) return zemCache[noc];
        const pts = [...kruh(R + 2), ...PB].map((p) => toImg(...p)), Z = plat(pts), { g, I } = Z, c = tm(noc);
        if (PB.length) {                                                            // předbraní (i místo skrytého domu)
          fill(g, PB.map((p) => I(...p)), c(66, 58, 50));
          const rp = rng(88);
          for (let k = 0; k < 500; k++) { const x = pbb[0] + rp() * (pbb[2] - pbb[0]), y = pbb[1] + rp() * (pbb[3] - pbb[1]); if (!inPoly(x, y, PB)) continue; const [X, Y] = I(x, y, gz(x, y)), v = rp(); g.fillStyle = v < 0.45 ? c(48, 42, 37) : v < 0.8 ? c(88, 78, 66) : c(104, 98, 92); g.fillRect(X | 0, Y | 0, v < 0.3 ? 3 : 2, 1); }
          g.strokeStyle = c(44, 38, 33); g.lineWidth = 1;                         // koleje vozů od brány
          for (const o of [-1.1, 1.1]) { g.beginPath(); for (let e = 0; e <= 6; e += 1) { const [x, y] = W(BR, R + e); const xx = x - Math.sin(BR) * o, yy = y + Math.cos(BR) * o; const q = I(xx, yy, gz(xx, yy)); e ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); }
        }
        fill(g, kruh(R - 1).map((p) => I(...p)), c(66, 58, 50));                   // rozježděná hlína
        const r = rng(77);
        for (let k = 0; k < 1400; k++) { const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (R - 1.5), [x, y] = W(a, rr), [X, Y] = I(x, y, gz(x, y)), v = r(); g.fillStyle = v < 0.45 ? c(48, 42, 37) : v < 0.8 ? c(88, 78, 66) : c(104, 98, 92); g.fillRect(X | 0, Y | 0, v < 0.3 ? 3 : 2, 1); }
        for (const a of SPOKES) {                                                   // dlážděné cesty od věže k hradbě
          const q = []; for (const [s, rr] of [[-1, 9], [-1, R - 0.5], [1, R - 0.5], [1, 9]]) { const [x, y] = W(a, rr); const xx = x - Math.sin(a) * s * 1.6, yy = y + Math.cos(a) * s * 1.6; q.push(I(xx, yy, gz(xx, yy))); }
          fill(g, q, c(122, 118, 112));
          for (let rr = 10; rr < R - 1; rr += 1.2) { const [x, y] = W(a, rr); const [X1, Y1] = I(x - Math.sin(a) * 1.6, y + Math.cos(a) * 1.6, gz(x, y)), [X2, Y2] = I(x + Math.sin(a) * 1.6, y - Math.cos(a) * 1.6, gz(x, y)); g.strokeStyle = c(96, 92, 88); g.lineWidth = 1; g.beginPath(); g.moveTo(X1, Y1); g.lineTo(X2, Y2); g.stroke(); }
        }
        for (const s of SACHTY) {                                                   // šachta: kamenný lem, černá jáma, žhavé dno
          const [X, Y] = I(s.x, s.y, s.z);
          g.fillStyle = c(110, 104, 98); g.beginPath(); g.ellipse(X, Y, (s.r + 0.8) * KH, (s.r + 0.8) * KG, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#0a0605'; g.beginPath(); g.ellipse(X, Y, s.r * KH, s.r * KG, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#c0400c'; g.beginPath(); g.ellipse(X, Y + s.r * KG * 0.25, s.r * KH * 0.55, s.r * KG * 0.45, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ff9a30'; g.beginPath(); g.ellipse(X, Y + s.r * KG * 0.3, s.r * KH * 0.25, s.r * KG * 0.2, 0, 0, Math.PI * 2); g.fill();
        }
        for (const [x, y, z, rr] of PAREZY) { const [X, Y] = I(x, y, z); g.fillStyle = c(70, 50, 34); g.fillRect(X - rr * KH, Y - 0.5 * KV, rr * 2 * KH, 0.5 * KV); g.fillStyle = c(170, 140, 96); g.beginPath(); g.ellipse(X, Y - 0.5 * KV, rr * KH, rr * KG, 0, 0, Math.PI * 2); g.fill(); }
        for (const [x, y] of SLOUPY) { const z = gz(x, y), [X, Y] = I(x, y, z); g.fillStyle = c(60, 60, 64); g.fillRect(Math.round(X - 0.3 * KH), Math.round(Y - 2.6 * KV), Math.max(1, Math.round(0.6 * KH)), Math.round(2.6 * KV)); g.fillStyle = c(140, 140, 150); g.fillRect(Math.round(X - 0.3 * KH), Math.round(Y - 2.6 * KV), Math.max(1, Math.round(0.6 * KH)), 1); }
        for (const a of SPOKES) for (const sg of [-1, 1]) {                          // řetězy mezi sloupy (prohnuté)
          g.strokeStyle = c(30, 30, 34); g.lineWidth = 1;
          for (let rr = 13; rr + 6 < R - 3; rr += 6) {
            const p = (r_) => { const [x, y] = W(a, r_); return [x - Math.sin(a) * sg * 2.4, y + Math.cos(a) * sg * 2.4]; }, [x1, y1] = p(rr), [x2, y2] = p(rr + 6);
            const A = I(x1, y1, gz(x1, y1) + 2.2), B = I(x2, y2, gz(x2, y2) + 2.2), M = I((x1 + x2) / 2, (y1 + y2) / 2, gz((x1 + x2) / 2, (y1 + y2) / 2) + 1.4);
            g.beginPath(); g.moveTo(...A); g.quadraticCurveTo(2 * M[0] - (A[0] + B[0]) / 2, 2 * M[1] - (A[1] + B[1]) / 2, ...B); g.stroke();
          }
        }
        return (zemCache[noc] = Z);
      }

      // hradba: zadní půlka (vnitřní líc, kreslí se před věží) a přední (vnější líc s cimbuřím a branou, po věži)
      const hrCache = {};
      // přední půlka po dílech (výseč 22,5°), každý s vlastním bodem pro zakrytí: strom těsně před hradbou ji zakryje jen tam, kde před ní stojí
      const DILY = Array.from({ length: 8 }, (_, k) => 225 * Math.PI / 180 - Math.PI / 2 + (k + 0.5) * Math.PI / 8);
      const vDilu = (a, d) => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) <= Math.PI / 16 + 1e-9;
      function hradba(noc, pred, dil = null) {
        const key = noc + (pred ? 'p' + dil : 'z');
        if (hrCache[key]) return hrCache[key];
        const all = [...kruh(R + 2.5), ...kruh(R + 2.5, HW + 6)].filter((p) => dil === null || vDilu(Math.atan2(p[1] - OY, p[0] - OX), dil) || Math.abs(Math.atan2(Math.sin(Math.atan2(p[1] - OY, p[0] - OX) - dil), Math.cos(Math.atan2(p[1] - OY, p[0] - OX) - dil))) < Math.PI / 8 + 0.3).map((p) => toImg(...p));
        const Z = plat(all), { g, I } = Z, c = tm(noc);
        const N = 128, segs = [];
        for (let k = 0; k < N; k++) {
          const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, am = (a0 + a1) / 2;
          if (predni(am) !== pred || brana(am) || (dil !== null && !vDilu(am, dil))) continue;
          segs.push([a0, a1, am]);
        }
        segs.sort((p, q) => (Math.cos(q[2]) + Math.sin(q[2])) - (Math.cos(p[2]) + Math.sin(p[2])));   // vzdálenější první
        const rl = pred ? R + 1.5 : R - 1.5;                                        // viditelný líc
        for (const [a0, a1, am] of segs) {
          const [x0, y0] = W(a0, rl), [x1, y1] = W(a1, rl), z0 = gz(x0, y0), z1 = gz(x1, y1);
          const lit = pred ? -Math.cos(am - (225 - 50) * Math.PI / 180) : Math.cos(am - 45 * Math.PI / 180);   // světlo z jihozápadu/zleva
          const sh = Math.round(118 + lit * 34);
          fill(g, [I(x0, y0, z0), I(x1, y1, z1), I(x1, y1, z1 + HW), I(x0, y0, z0 + HW)], c(sh, sh - 6, sh - 14));
          g.strokeStyle = c(sh - 30, sh - 34, sh - 40); g.lineWidth = 1;            // řady kvádrů
          for (const hh of [2, 4, 6]) { g.beginPath(); g.moveTo(...I(x0, y0, z0 + hh)); g.lineTo(...I(x1, y1, z1 + hh)); g.stroke(); }
          const [ix0, iy0] = W(a0, R - 1.5), [ix1, iy1] = W(a1, R - 1.5), [ox0, oy0] = W(a0, R + 1.5), [ox1, oy1] = W(a1, R + 1.5);
          fill(g, [I(ix0, iy0, gz(ix0, iy0) + HW), I(ix1, iy1, gz(ix1, iy1) + HW), I(ox1, oy1, gz(ox1, oy1) + HW), I(ox0, oy0, gz(ox0, oy0) + HW)], c(150, 146, 136));   // ochoz
          if (pred && Math.round(am * R / 2) % 2 === 0) {                           // zub cimbuří
            fill(g, [I(x0, y0, z0 + HW), I(x1, y1, z1 + HW), I(x1, y1, z1 + HW + 1.3), I(x0, y0, z0 + HW + 1.3)], c(sh - 8, sh - 14, sh - 22));
            fill(g, [I(x0, y0, z0 + HW + 1.3), I(x1, y1, z1 + HW + 1.3), I(...W(a1, R + 0.2), z1 + HW + 1.3), I(...W(a0, R + 0.2), z0 + HW + 1.3)], c(160, 156, 146));
          }
        }
        if (pred && predni(BR) && (dil === null || vDilu(BR, dil))) branaKresli(g, I, c);
        return (hrCache[key] = Z);
      }
      function branaKresli(g, I, c) {                                               // dvě věžičky, oblouk a okovaná vrata
        const [gx, gy] = W(BR, R + 1.5), z = gz(gx, gy), tx = -Math.sin(BR), ty = Math.cos(BR);
        for (const sg of [1, -1]) {
          const cx = gx + tx * sg * 4.6, cy = gy + ty * sg * 4.6;
          for (let k = 0; k < 12; k++) {
            const a0 = -Math.PI / 2 + k * Math.PI / 12, a1 = a0 + Math.PI / 12, lit = Math.cos((a0 + a1) / 2 + 0.9), sh = Math.round(120 + lit * 36);
            const p = (a, h) => { const q = toImg(cx, cy, z + h); return [q[0] + Math.sin(a) * 2.6 * KH - g.canvas._bx, q[1] + Math.cos(a) * 2.6 * KG - g.canvas._by]; };
            fill(g, [p(a0, 0), p(a1, 0), p(a1, HW + 4), p(a0, HW + 4)], c(sh, sh - 6, sh - 14));
          }
          const t = I(cx, cy, z + HW + 4); g.fillStyle = c(150, 146, 136); g.beginPath(); g.ellipse(t[0], t[1], 2.6 * KH, 2.6 * KG, 0, 0, Math.PI * 2); g.fill();
          for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; if (Math.cos(a) < -0.2) continue; const q = toImg(cx, cy, z + HW + 4), X = q[0] + Math.sin(a) * 2.4 * KH - g.canvas._bx, Y = q[1] + Math.cos(a) * 2.4 * KG - g.canvas._by; g.fillStyle = c(128, 122, 112); g.fillRect(X - 0.5 * KH, Y - 1.2 * KV, KH, 1.2 * KV); }
        }
        const A = (s, h) => I(gx + tx * s, gy + ty * s, z + h);
        fill(g, [A(-2.2, 0), A(2.2, 0), A(2.2, 5), A(1.3, 6.4), A(0, 6.9), A(-1.3, 6.4), A(-2.2, 5)], '#14100c');
        fill(g, [A(-2, 0), A(-0.05, 0), A(-0.05, 6.6), A(-1.2, 6.2), A(-2, 5)], c(46, 40, 38));
        fill(g, [A(0.05, 0), A(2, 0), A(2, 5), A(1.2, 6.2), A(0.05, 6.6)], c(38, 33, 31));
        g.strokeStyle = c(90, 90, 96); g.lineWidth = 1; for (const h of [1.5, 3.5, 5]) { g.beginPath(); g.moveTo(...A(-2, h)); g.lineTo(...A(2, h)); g.stroke(); }
      }

      // Orthanc: plinta, tělo z šestnácti ploch (čtyři srostlé pilíře = čtyři rýhy), čtyři rohy a plošina mezi nimi
      const SW = Math.ceil(2 * 16 * KH), SH = Math.ceil(ROH * KV + 16 * KG + 10), AX = SW / 2, AY = Math.ceil(ROH * KV + 6);
      const S = (u, h, d = 0) => [AX + u * KH, AY - h * KV + d * KG];
      const vezCache = {};
      function vez(noc) {
        if (vezCache[noc]) return vezCache[noc];
        const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const g = cv.getContext('2d');
        const st = (v) => OBSIDIAN[Math.max(0, Math.min(OBSIDIAN.length - 1, Math.round(v)))];
        const valec = (h0, h1, r0, r1, n, barvy) => {
          for (let i = 0; i < n; i++) {
            const a0 = -Math.PI / 2 + Math.PI * i / n, a1 = a0 + Math.PI / n, lit = Math.cos((a0 + a1) / 2 + 0.9);
            fill(g, [S(r0 * Math.sin(a0), h0, r0 * Math.cos(a0)), S(r0 * Math.sin(a1), h0, r0 * Math.cos(a1)), S(r1 * Math.sin(a1), h1, r1 * Math.cos(a1)), S(r1 * Math.sin(a0), h1, r1 * Math.cos(a0))], barvy(lit, i));
          }
        };
        const kam = (lit) => { const v = Math.round(112 + lit * 26); return `rgb(${v},${v - 4},${v - 10})`; };
        valec(0, 1.6, 14, 13.4, 24, kam); g.fillStyle = 'rgb(128,124,116)'; g.beginPath(); g.ellipse(AX, AY - 1.6 * KV, 13.4 * KH, 13.4 * KG, 0, 0, Math.PI * 2); g.fill();
        valec(1.6, 3.2, 11, 10.5, 24, kam); g.fillStyle = 'rgb(136,132,124)'; g.beginPath(); g.ellipse(AX, AY - 3.2 * KV, 10.5 * KH, 10.5 * KG, 0, 0, Math.PI * 2); g.fill();
        // podle filmového Orthancu: čtyři srostlé pilíře s ostrými hranami (dva vpředu na ±45°, dva vzadu), mezi předními
        // rýha s vraty, dlouhé schodiště, balkon nad vraty, pata pilířů rozšířená do ostrých křídel, svislé žlábkování,
        // vysoká úzká okna se špičatým obloukem, nahoře čtyři zahnuté rohy na vršcích pilířů a menší hroty mezi nimi
        const PIL = [-3 * Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4, Math.PI / 4];   // úhly pilířů (zadní nejdřív)
        const rr = (h) => 8.2 - (8.2 - 6.0) * (h - 3.2) / (VYSKA - 3.2);
        const zebro = (a, h) => { const r = rr(h) + 0.9 * (1 - (h - 3.2) / (VYSKA - 3.2)) + 0.5; return S(r * Math.sin(a), h, r * Math.cos(a)); };
        // křídla pat pilířů (zadní, pak boční)
        const kridlo = (a, sv) => {
          const s1 = Math.sin(a), c1 = Math.cos(a), o = 0.9;
          const L = [S(rr(26) * Math.sin(a - 0.12), 26, rr(26) * Math.cos(a - 0.12)), S(15 * s1, 0, 15 * c1), S(rr(3.2) * Math.sin(a - 0.35), 3.2, rr(3.2) * Math.cos(a - 0.35))];
          const P = [S(rr(26) * Math.sin(a + 0.12), 26, rr(26) * Math.cos(a + 0.12)), S(15 * s1, 0, 15 * c1), S(rr(3.2) * Math.sin(a + 0.35), 3.2, rr(3.2) * Math.cos(a + 0.35))];
          fill(g, L, sv ? OBSIDIAN[4] : OBSIDIAN[2]); fill(g, P, sv ? OBSIDIAN[2] : OBSIDIAN[1]);
          g.strokeStyle = sv ? OBSIDIAN[6] : OBSIDIAN[3]; g.lineWidth = 1; g.beginPath(); g.moveTo(...S((rr(26) + o) * Math.sin(a), 26, (rr(26) + o) * Math.cos(a))); g.lineTo(...S(15 * s1, 0, 15 * c1)); g.stroke();
        };
        for (const a of PIL.slice(0, 2)) if (Math.abs(Math.sin(a)) > 0.3) kridlo(a, a < 0);
        // tělo: 32 úzkých ploch, každý pilíř je hranol se dvěma plochami a ostrou hranou uprostřed (střídavé světlo dává lesk)
        const n = 32;
        for (let i = 0; i < n; i++) {
          const a0 = -Math.PI / 2 + Math.PI * i / n, a1 = a0 + Math.PI / n, am = (a0 + a1) / 2;
          const pilir = PIL.reduce((m, p) => Math.min(m, Math.abs(Math.atan2(Math.sin(am - p), Math.cos(am - p)))), 9);
          const strana = PIL.some((p) => { const d = Math.atan2(Math.sin(am - p), Math.cos(am - p)); return Math.abs(d) < Math.PI / 4 && d < 0; });
          const lit = Math.cos(am + 0.9), lesk = strana ? 0.9 : -0.6;
          const q = [[a0, 3.2], [a1, 3.2], [a1, VYSKA], [a0, VYSKA]].map(([a, h]) => { const r = rr(h) + 0.9 * (1 - (h - 3.2) / (VYSKA - 3.2)) * Math.max(0, 1 - pilir / 0.6); return S(r * Math.sin(a), h, r * Math.cos(a)); });
          fill(g, q, st(1.4 + lit * 1.8 + lesk));
          if (i % 2 === 0) { g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(...q[0]); g.lineTo(...q[3]); g.stroke(); }   // žlábkování
        }
        // ostré hrany pilířů a rýhy mezi nimi (přední rýha nad vraty, boční na obrysu)
        for (const a of [-Math.PI / 4, Math.PI / 4]) { g.strokeStyle = a < 0 ? OBSIDIAN[6] : OBSIDIAN[4]; g.lineWidth = Math.max(1, Math.round(0.4 * KH)); g.beginPath(); g.moveTo(...zebro(a, 3.2)); g.lineTo(...zebro(a, VYSKA)); g.stroke(); }
        for (const a of [0, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02]) { g.strokeStyle = '#010102'; g.lineWidth = Math.max(1, Math.round(0.8 * KH)); g.beginPath(); g.moveTo(...S(rr(3.2) * Math.sin(a), 3.2, rr(3.2) * Math.cos(a))); g.lineTo(...S(rr(VYSKA) * Math.sin(a), VYSKA, rr(VYSKA) * Math.cos(a))); g.stroke(); }
        // lesk: chladný modrošedý přechod shora na nasvícené straně
        const gl = g.createLinearGradient(0, AY - VYSKA * KV, 0, AY - 20 * KV); gl.addColorStop(0, 'rgba(150,170,210,0.22)'); gl.addColorStop(1, 'rgba(150,170,210,0)');
        g.fillStyle = gl; g.beginPath(); g.moveTo(...S(-rr(VYSKA), VYSKA)); g.lineTo(...S(0, VYSKA, rr(VYSKA))); g.lineTo(...S(0, 20, rr(20))); g.lineTo(...S(-rr(20), 20)); g.closePath(); g.fill();
        // přední křídla pat (před tělem)
        for (const a of PIL.slice(2)) kridlo(a, a < 0);
        // okna: vysoká, úzká, se špičatým obloukem; v ose nad balkonem sloupec, na pilířích po stranách hran
        const okno = (a, h, v, sviti) => {
          const r = rr(h), [x, y] = S(r * Math.sin(a), h, r * Math.cos(a)), w = Math.max(1, Math.round(0.6 * KH)), hh = Math.round(v * KV);
          g.fillStyle = sviti ? '#d89850' : '#000'; g.fillRect(Math.round(x - w / 2), Math.round(y - hh), w, hh); g.fillRect(Math.round(x - w / 2 + (w > 1 ? 0.5 : 0)), Math.round(y - hh - Math.max(1, w / 2)), Math.max(1, w - 1), Math.max(1, Math.round(w / 2)));
        };
        const ro = rng(9);
        for (const h of [42, 50, 57]) okno(0.04, h, 3.4, noc > 1 && ro() < 0.5);
        for (const a of [-0.55, -1.1, 0.55, 1.1]) for (const h of [14, 24, 33, 44, 54]) if (ro() < 0.55) okno(a, h, 2.4, noc > 1 && ro() < 0.35);
        okno(0.04, 63, 3.8, noc > 0);                                               // komnata palantíru nahoře
        // vrata mezi předními pilíři a dlouhé schodiště
        const d0 = rr(3.2);
        fill(g, [S(-1.5, 3.2, d0 - 0.4), S(1.5, 3.2, d0 - 0.4), S(1.5, 9, d0 - 0.6), S(0, 11.5, d0 - 0.7), S(-1.5, 9, d0 - 0.6)], '#000');
        g.strokeStyle = OBSIDIAN[5]; g.lineWidth = 1; g.beginPath(); g.moveTo(...S(-1.5, 3.2, d0 - 0.4)); g.lineTo(...S(-1.5, 9, d0 - 0.6)); g.lineTo(...S(0, 11.5, d0 - 0.7)); g.stroke();
        for (let k = 0; k < 9; k++) {
          const h = 3.2 - k * 0.36, d = d0 + k * 0.9;
          fill(g, [S(-2.2, h, d), S(2.2, h, d), S(2.2, h - 0.36, d), S(-2.2, h - 0.36, d)], k % 2 ? '#26282e' : '#30333b');
          fill(g, [S(-2.2, h, d - 0.9), S(2.2, h, d - 0.9), S(2.2, h, d), S(-2.2, h, d)], '#3a3e48');
        }
        // balkon nad vraty (odsud Saruman mluví k vojsku)
        const bh = 30, bd = rr(bh);
        fill(g, [S(-2.6, bh, bd - 0.3), S(2.6, bh, bd - 0.3), S(2.2, bh - 2.2, bd), S(0, bh - 3.4, bd), S(-2.2, bh - 2.2, bd)], OBSIDIAN[1]);
        g.fillStyle = OBSIDIAN[3]; g.beginPath(); g.ellipse(...S(0, bh, bd + 0.4), 2.6 * KH, 1.6 * KG, 0, 0, Math.PI * 2); g.fill();
        for (let k = -2; k <= 2; k++) { const [x, y] = S(k * 1.1, bh, bd + 1.5 - Math.abs(k) * 0.3); g.fillStyle = OBSIDIAN[5]; g.fillRect(Math.round(x), Math.round(y - 1.1 * KV), 1, Math.round(1.1 * KV)); }
        // vrchol: plošina se zubatým okrajem, čtyři rohy na pilířích (zadní první) a malé hroty mezi nimi
        g.fillStyle = OBSIDIAN[2]; g.beginPath(); g.ellipse(AX, AY - VYSKA * KV, rr(VYSKA) * KH, rr(VYSKA) * KG, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = OBSIDIAN[4]; g.beginPath(); g.ellipse(AX, AY - VYSKA * KV, 3 * KH, 3 * KG, 0, 0, Math.PI * 2); g.fill();
        const roh = (a, vys, sv) => {                                               // roh: ostrý hranol vyrůstající z pilíře, ohnutý ven a špičkou zpět dovnitř
          const r = rr(VYSKA) + 0.4, u = r * Math.sin(a), d = r * Math.cos(a), o = Math.sign(u) || 0, k = vys / (ROH - VYSKA);
          const L = [S(u - 1.6 * o - 0.8, VYSKA - 2, d), S(u + o * 1.4, VYSKA + 4 * k, d), S(u + o * 2.2, VYSKA + 9 * k, d), S(u + o * 0.6, VYSKA + vys, d), S(u - o * 0.4, VYSKA + 8 * k, d), S(u - o * 0.8 + 0.8, VYSKA - 2, d)];
          fill(g, L, sv ? OBSIDIAN[4] : OBSIDIAN[1]);
          fill(g, [L[0], L[1], L[2], L[3]], sv ? OBSIDIAN[5] : OBSIDIAN[2]);
          for (const [hh, len] of [[VYSKA + 3 * k, 1.6], [VYSKA + 7 * k, 1.2]]) fill(g, [S(u + o * 1.2, hh - 0.5, d), S(u + o * 1.2, hh + 0.5, d), S(u + o * (1.2 + len), hh + 1.2, d)], OBSIDIAN[1]);   // trny ven
        };
        for (const a of [-3 * Math.PI / 4 - 0.5, 3 * Math.PI / 4 + 0.5]) roh(a, ROH - VYSKA + 2, false);   // zadní rohy (pootočené, ať je vidět všechny čtyři)
        for (const a of [-Math.PI / 2, 0, Math.PI / 2]) { const r = rr(VYSKA); fill(g, [S(r * Math.sin(a) - 0.5, VYSKA, r * Math.cos(a)), S(r * Math.sin(a) + 0.5, VYSKA, r * Math.cos(a)), S(r * Math.sin(a) * 0.9, VYSKA + 4, r * Math.cos(a) * 0.9)], OBSIDIAN[2]); }
        for (const a of [-Math.PI / 4, Math.PI / 4]) roh(a, ROH - VYSKA, a < 0);
        return (vezCache[noc] = cv);
      }

      // ---------- zakrytý dům (jako u Barad-dûru) ----------
      const SKRYT = (D.skryt || []).map(({ q, z, t }) => {
        const h = t - z, pts = [];
        for (const [x, y] of q) pts.push(toImg(x, y, z - 0.5), toImg(x, y, t + 0.6), toImg(x - 0.61 * h, y + 1.1 * h, gz(x - 0.61 * h, y + 1.1 * h)));
        const H = hull(pts), ix = Math.floor(Math.min(...H.map((p) => p[0]))) - 2, iy = Math.floor(Math.min(...H.map((p) => p[1]))) - 2;
        return { H, ix, iy, iw: Math.ceil(Math.max(...H.map((p) => p[0]))) + 2 - ix, ih: Math.ceil(Math.max(...H.map((p) => p[1]))) + 2 - iy, c: {} };
      });
      function skrytObr(s, noc) {
        if (s.c[noc]) return s.c[noc];
        const c = document.createElement('canvas'); c.width = s.iw; c.height = s.ih;
        const g = c.getContext('2d'), col = tm(noc), r = rng(s.ix * 7 + s.iy);
        fill(g, s.H.map(([x, y]) => [x - s.ix, y - s.iy]), col(66, 58, 50));
        g.globalCompositeOperation = 'source-atop';
        for (let k = 0; k < s.iw * s.ih / 25; k++) { const v = r(); g.fillStyle = v < 0.45 ? col(48, 42, 37) : v < 0.8 ? col(88, 78, 66) : col(104, 98, 92); g.fillRect(r() * s.iw | 0, r() * s.ih | 0, v < 0.3 ? 3 : 2, 1); }
        return (s.c[noc] = c);
      }

      // ---------- skřeti: chodí po cestách mezi věží a branou nebo šachtami, v noci s pochodní ----------
      const SKRETI = Array.from({ length: 18 }, (_, k) => ({ a: SPOKES[k % 8] + (hash(k) - 0.5) * 0.05, f: hash(k + 40), v: 0.025 + hash(k + 80) * 0.02, s: (hash(k + 120) - 0.5) * 2.2 }));
      const skretPoz = (o, t) => { const ph = (o.f + t * o.v) % 2, u = ph < 1 ? ph : 2 - ph, rr = 11 + u * (R - 14), [x, y] = W(o.a, rr); return [x - Math.sin(o.a) * o.s, y + Math.cos(o.a) * o.s, ph < 1 ? 1 : -1]; };
      function skret(ctx, view, x, y, smer, i, t) {
        const { sx, ox, oy, night } = view, q = toImg(x, y, gz(x, y)), X = ox + q[0] * sx, Y = oy + q[1] * sx, m = KH * sx * 0.2 / 0.2;
        if (m * 0.3 < 0.25) return;
        const u = Math.max(1, Math.round(0.3 * m)), krok = Math.floor(t * 4 + i) % 2;
        ctx.fillStyle = '#1b1a16'; ctx.fillRect(Math.round(X - u), Math.round(Y - 6 * u), 2 * u, 4 * u);    // tělo s brněním
        ctx.fillStyle = '#3a3226'; ctx.fillRect(Math.round(X - u), Math.round(Y - 7 * u), 2 * u, u);         // hlava
        ctx.fillStyle = '#e8e8e8'; ctx.fillRect(Math.round(X - u + (smer > 0 ? u : 0)), Math.round(Y - 5 * u), u, u);   // bílá ruka na štítu
        ctx.fillStyle = '#121110'; ctx.fillRect(Math.round(X - u + krok * u), Math.round(Y - 2 * u), u, 2 * u);
        ctx.fillStyle = '#5a5248'; ctx.fillRect(Math.round(X + u), Math.round(Y - 9 * u), Math.max(1, u / 2 | 0), 6 * u);   // kopí
        if (night > 0.35) { ctx.fillStyle = `rgba(255,${150 + 60 * Math.sin(t * 13 + i) | 0},40,0.95)`; ctx.fillRect(Math.round(X - 2 * u), Math.round(Y - 8 * u), u, u); }
      }

      // ---------- havrani (crebain): krouží kolem věže, pak letí obhlédnout některý dům a vracejí se ----------
      const domy = D.domy || [];
      const HAVRANU = 26, CYKLUS = 46;
      function hejnoStred(t) {
        const n = Math.floor(t / CYKLUS), f = (t / CYKLUS) % 1, d = domy.length ? domy[Math.floor(hash(n + 500) * Math.min(domy.length, 30))] : null;
        const kolem = (tt, rr, h) => [OX + Math.cos(tt * 0.5) * rr, OY + Math.sin(tt * 0.5) * rr, OZ + h];
        if (!d || f < 0.35) return kolem(t, 38, 62);
        const start = kolem(n * CYKLUS + 0.35 * CYKLUS, 38, 62), cil = [d[0], d[1], d[2] + 18];
        if (f < 0.55) { const k = (f - 0.35) / 0.2, e = k * k * (3 - 2 * k); return start.map((v, i) => v + (cil[i] - v) * e); }
        if (f < 0.75) { const k = (f - 0.55) / 0.2 * Math.PI * 2; return [cil[0] + Math.cos(k) * 16, cil[1] + Math.sin(k) * 16, cil[2]]; }
        const k = (f - 0.75) / 0.25, e = k * k * (3 - 2 * k), back = kolem(t, 38, 62);
        return cil.map((v, i) => v + (back[i] - v) * e);
      }

      // ---------- kreslení ----------
      const scr = (view, x, y, z) => { const q = toImg(x, y, z); return [view.ox + q[0] * view.sx, view.oy + q[1] * view.sx]; };
      const Tz = { c: document.createElement('canvas'), sx: 0, t: -1e9, noc: -1 };
      let obrys = null, mordorPohled = 0, vratStromy = [], stromyT = -1e9;
      const uvnitr = (t) => Math.hypot(t[0] - OX, t[1] - OY) < R + 0.5 || (PB.length && inPoly(t[0], t[1], PB));
      const vratVse = () => { for (const f of vratStromy) f(); vratStromy = []; };
      unsubs.push(vratVse);
      unsubs.push(api.onFrame((ctx, view) => {
        if (!zapnuto()) { obrys = null; if (vratStromy.length) { vratVse(); Tz.t = -1e9; } return; }
        if (view.now - stromyT > 2000 && api.hideTrees) {        // stromy uvnitř hradby (Saruman je vykácel, zůstaly pařezy) nezakrývají zem ani hradbu
          stromyT = view.now; const f = api.hideTrees(uvnitr); vratStromy.push(f);
        }
        const { sx, ox, oy, cw, ch, now, night } = view, t = now / 1000, noc = Math.round(night * 4);
        const b = scr(view, OX, OY, OZ);
        obrys = [b[0] - 16 * KH * sx, b[1] - ROH * KV * sx, b[0] + 16 * KH * sx, b[1] + 16 * KG * sx];
        if (b[0] < -R * KH * sx - 300 || b[0] > cw + R * KH * sx + 300 || b[1] < -200 || b[1] > ch + ROH * KV * sx + 300) return;
        ctx.imageSmoothingEnabled = false;
        // zem uvnitř hradby (ořez stromy, mezipaměť jako pustina)
        const Z = zemObr(noc);
        if (Tz.noc !== noc || (Tz.sx !== sx && now - Tz.t > 200) || now - Tz.t > 3000) {
          Object.assign(Tz, { sx, t: now, noc });
          api.drawGround(Z.c, Z.bx, Z.by, Z.c.width, Z.c.height, [Math.min(OX - R - 3, pbb[0]), Math.min(OY - R - 3, pbb[1]), Math.max(OX + R + 3, pbb[2]), Math.max(OY + R + 3, pbb[3])], view, Tz.c);
        }
        const k = sx / Tz.sx;
        ctx.drawImage(Tz.c, ox + Z.bx * sx, oy + Z.by * sx, Tz.c.width * k, Tz.c.height * k);
        for (const s of SKRYT) ctx.drawImage(skrytObr(s, noc), ox + s.ix * sx, oy + s.iy * sx, s.iw * sx, s.ih * sx);
        // žár v šachtách (pulzuje)
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const s of SACHTY) {
          const [X, Y] = scr(view, s.x, s.y, s.z), a = (0.35 + 0.25 * Math.sin(t * 2.3 + s.f) + 0.1 * Math.sin(t * 7.1 + s.f)) * (0.5 + 0.5 * night), rr = s.r * 2.6 * KH * sx;
          const gr = ctx.createRadialGradient(X, Y, 0, X, Y, rr); gr.addColorStop(0, `rgba(255,140,40,${a})`); gr.addColorStop(1, 'rgba(255,40,0,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(X, Y, rr, rr * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        const zadni = hradba(noc, false);
        api.drawOccluded(zadni.c, zadni.bx, zadni.by, zadni.c.width, zadni.c.height, OX, OY, OZ, view);
        // skřeti za věží, věž, skřeti před ní
        const sk = SKRETI.map((o, i) => [...skretPoz(o, t), i]).sort((p, q) => (q[0] + q[1]) - (p[0] + p[1]));
        for (const [x, y, sm, i] of sk) if (x + y > OX + OY) skret(ctx, view, x, y, sm, i, t);
        const fx = OX - 0.7 * 14, fy = OY - 0.7 * 14;
        api.drawOccluded(vez(noc), P0[0] - AX, P0[1] - AY, SW, SH, fx, fy, gz(fx, fy), view);
        for (const [x, y, sm, i] of sk) if (x + y <= OX + OY) skret(ctx, view, x, y, sm, i, t);
        // kouř a jiskry ze šachet
        const w = view.wind || { dx: 0.7, dy: -0.2 };
        for (const s of SACHTY) {
          const [X, Y] = scr(view, s.x, s.y, s.z);
          for (let i = 0; i < 6; i++) {
            const life = 6, age = (t + i * life / 6 + s.f) % life, f = age / life;
            ctx.fillStyle = `rgba(${70 - 30 * f | 0},${64 - 30 * f | 0},${60 - 30 * f | 0},${0.26 * (1 - f)})`;
            ctx.beginPath(); ctx.arc(X + w.dx * f * 22 * KH * sx + Math.sin(t + i) * 2 * sx, Y - f * 30 * KV * sx, (s.r * 0.35 + f * 3) * KH * sx, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 0; i < 4; i++) { const life = 1.6, age = (t + i * 0.4 + s.f) % life, f = age / life; ctx.fillStyle = `rgba(255,${180 - 80 * f | 0},50,${1 - f})`; ctx.fillRect(Math.round(X + Math.sin(i * 7 + s.f + Math.floor((t + i * 0.4 + s.f) / life)) * s.r * KH * sx), Math.round(Y - f * 9 * KV * sx), Math.max(1, sx), Math.max(1, sx)); }
        }
        for (const d of DILY) {
          const H = hradba(noc, true, d), [hx, hy] = W(d, R + 2.5 + (vDilu(BR, d) ? 3 : 0));
          api.drawOccluded(H.c, H.bx, H.by, H.c.width, H.c.height, hx, hy, gz(hx, hy), view);
        }
        // prapory s Bílou rukou na věžičkách brány (vlají ve větru)
        if (predni(BR)) {
          const [gx, gy] = W(BR, R + 1.5), tx = -Math.sin(BR), ty = Math.cos(BR);
          for (const sg of [1, -1]) {
            const px = gx + tx * sg * 4.6, py = gy + ty * sg * 4.6, z = gz(gx, gy) + HW + 4, [X, Y] = scr(view, px, py, z), m = KH * sx;
            ctx.fillStyle = '#2a2622'; ctx.fillRect(Math.round(X), Math.round(Y - 7 * m), Math.max(1, Math.round(0.3 * m)), Math.round(7 * m));
            const fw = 3.2 * m, fh = 2.2 * m, dir = (w.dx ?? 0.7) >= 0 ? 1 : -1;
            ctx.fillStyle = '#7a0e0e'; ctx.beginPath(); ctx.moveTo(X, Y - 7 * m);
            for (let k = 0; k <= 6; k++) ctx.lineTo(X + dir * fw * k / 6, Y - 7 * m + Math.sin(t * 6 + k + sg) * 0.25 * m * k / 3);
            for (let k = 6; k >= 0; k--) ctx.lineTo(X + dir * fw * k / 6, Y - 7 * m + fh + Math.sin(t * 6 + k + sg) * 0.25 * m * k / 3);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#f2f2f2'; const hx2 = X + dir * fw * 0.5, hy2 = Y - 7 * m + fh * 0.5 + Math.sin(t * 6 + 3 + sg) * 0.25 * m;
            ctx.fillRect(Math.round(hx2 - 0.45 * m), Math.round(hy2 - 0.3 * m), Math.max(1, Math.round(0.9 * m)), Math.max(1, Math.round(0.7 * m)));   // dlaň
            for (let f = 0; f < 4; f++) ctx.fillRect(Math.round(hx2 - 0.45 * m + f * 0.25 * m), Math.round(hy2 - 0.75 * m), Math.max(1, Math.round(0.15 * m)), Math.max(1, Math.round(0.45 * m)));   // prsty
          }
        }
        // Saruman s palantírem na plošině; když se na Orthanc dívá Oko, palantír rudě žhne
        const oko = Izomapa.getLib?.('mordor')?.oko?.();
        const cil = oko && Math.hypot(oko[0] - OX, oko[1] - OY) < 14;
        mordorPohled += ((cil ? 1 : 0) - mordorPohled) * Math.min(1, (view.dt || 16) / 600);
        const [SX, SY] = scr(view, OX, OY + 1, OZ + VYSKA), m = KH * sx;
        if (m > 0.5) {
          const u = Math.max(1, Math.round(0.3 * m));
          ctx.fillStyle = '#eeeeea'; ctx.fillRect(Math.round(SX - u), Math.round(SY - 6 * u), 2 * u, 5 * u); ctx.fillRect(Math.round(SX - 1.5 * u), Math.round(SY - 2 * u), 3 * u, 2 * u);   // bílý plášť
          ctx.fillStyle = '#d8d4c8'; ctx.fillRect(Math.round(SX - u), Math.round(SY - 7 * u), 2 * u, u);   // vlasy a vous
          ctx.fillStyle = '#1a1a1a'; ctx.fillRect(Math.round(SX + 2 * u), Math.round(SY - 9 * u), u, 9 * u);   // hůl
        }
        const pa = 0.35 + 0.25 * Math.sin(t * 1.3) + mordorPohled * 0.9, pr = (2.5 + mordorPohled * 4) * KH * sx;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gp = ctx.createRadialGradient(SX - 2 * m * 0.3, SY - 4 * m * 0.3, 0, SX, SY - 4 * m * 0.3, pr);
        gp.addColorStop(0, mordorPohled > 0.5 ? `rgba(255,90,40,${Math.min(1, pa)})` : `rgba(200,140,255,${Math.min(1, pa)})`); gp.addColorStop(1, 'rgba(120,40,160,0)');
        ctx.fillStyle = gp; ctx.fillRect(SX - pr, SY - pr - 1.2 * m, pr * 2, pr * 2);
        ctx.restore();
      }, { layer: 'world' }));

      // obloha: havrani a modré blesky z rohů Orthancu
      unsubs.push(api.onFrame((ctx, view) => {
        if (!zapnuto()) return;
        const { sx, now, cw, ch } = view, t = now / 1000, m = KH * sx;
        const c0 = hejnoStred(t), [CX, CY] = scr(view, ...c0);
        if (CX > -400 && CX < cw + 400 && CY > -400 && CY < ch + 400) {
          ctx.fillStyle = '#0c0c10';
          const u = Math.max(1, Math.round(0.45 * m));
          for (let i = 0; i < HAVRANU; i++) {
            const a = hash(i) * Math.PI * 2 + t * (0.6 + hash(i + 9) * 0.5), rr = 4 + hash(i + 20) * 9;
            const [X, Y] = scr(view, c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr, c0[2] + Math.sin(t * 1.7 + i) * 2.5);
            const fl = Math.floor(t * 9 + i * 1.7) % 2;
            ctx.fillRect(Math.round(X - u), Math.round(Y), 2 * u, u);
            ctx.fillRect(Math.round(X - 2 * u), Math.round(Y - (fl ? u : -u)), u, u); ctx.fillRect(Math.round(X + u), Math.round(Y - (fl ? u : -u)), u, u);
          }
        }
        const okno = Math.floor(t / 5), f = t - okno * 5;
        if (hash(okno + 3000) < 0.3 && f < 0.3) {
          const r = rng(okno + 77), [TX, TY] = scr(view, OX, OY, OZ + ROH);
          let X = TX, Y = TY;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(190,210,255,${1 - f / 0.3})`; ctx.lineWidth = Math.max(1, 0.5 * m); ctx.beginPath(); ctx.moveTo(X, Y);
          for (let k = 1; k <= 8; k++) { X += (r() - 0.5) * 10 * m; Y -= 9 * m; ctx.lineTo(X, Y); }
          ctx.stroke();
          const gl = ctx.createRadialGradient(TX, TY, 0, TX, TY, 30 * m); gl.addColorStop(0, `rgba(170,190,255,${0.35 * (1 - f / 0.3)})`); gl.addColorStop(1, 'rgba(120,140,255,0)');
          ctx.fillStyle = gl; ctx.fillRect(TX - 30 * m, TY - 30 * m, 60 * m, 60 * m);
          ctx.restore();
        }
      }, { layer: 'sky' }));

      // klik na Orthanc
      unsubs.push(api.onMapClick?.((e) => {
        closePop();
        if (!zapnuto() || !obrys) return false;
        const X = e.screenX, Y = e.screenY;
        if (X < obrys[0] || X > obrys[2] || Y < obrys[1] || Y > obrys[3]) return false;
        const r = document.getElementById('osd')?.getBoundingClientRect();
        if (!r) return false;
        pop = document.createElement('div');
        pop.style.cssText = 'position:fixed;z-index:50;max-width:280px;padding:8px 10px;border-radius:6px;background:rgba(14,16,22,.95);color:#e6e9f2;'
          + 'font:13px/1.4 system-ui,sans-serif;box-shadow:0 0 14px rgba(150,170,255,.45);border:1px solid #4a5270';
        if (matchMedia('(max-width: 640px)').matches) Object.assign(pop.style, { left: '8px', right: '8px', maxWidth: 'none', bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' });
        else { pop.style.left = `${Math.min(r.left + X + 12, innerWidth - 292)}px`; pop.style.top = `${Math.max(8, r.top + Y - 90)}px`; }
        const b = document.createElement('b'); b.textContent = '✋ Orthanc, Železný pas'; pop.appendChild(b);
        const d = document.createElement('div');
        d.textContent = 'Věž bílého čaroděje. Havrani hlídají, kdo v sousedství seká trávu v neděli, a v šachtách se kují nové sekačky. Tohle je jen žert v mapě – skutečný dům tu stojí dál. Vypnete ho posledním přepínačem ve Vrstvách.';
        pop.appendChild(d); document.body.appendChild(pop);
        return true;
      }, { priority: 3 }));
    },
    onDestroy() { for (const u of unsubs) try { u?.(); } catch {} unsubs = []; closePop(); },
  });
})();
