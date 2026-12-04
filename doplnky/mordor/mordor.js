// Doplněk „Mordor“ (žert): na místě vybraného domu vyroste Temná věž s ohnivým okem, kolem pustina z popela s lávovými
// puklinami a v poli malá sopka. Oko se rozhlíží po okolních domech (hook overlay_hook.py je vybere) oranžovo-rudým kuželem
// světla, občas obhlédne celé okolí a když se kurzor přiblíží, zírá na něj. Nad věží krouží okřídlený stín, z rohů stoupá
// kouř, létají jiskry a občas udeří blesk. Jen v prohlížeči, dlaždice se nemění. Vlastní přepínač na konci Vrstev (název z dat, výchozí „Klid, mír a pohoda“)
// (výchozí vypnuto, po zapnutí se mapa posune na věž), ?mordor=1 v adrese ho zapne.
(() => {
  const ID = 'mordor';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  let unsubs = [], pop = null;
  const closePop = () => { if (pop) { pop.remove(); pop = null; } };
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (n) => rng(n * 9973 + 17)();
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

  // věž (m): patra [od, do, poloměr dole, poloměr nahoře], oko ve výšce OKO mezi dvěma rohy
  const PATRA = [[0, 10, 24, 21], [10, 34, 17, 14.5], [34, 56, 12.5, 10.5], [56, 72, 9, 7.5], [72, 80, 7, 6.4]];
  const OKO = 92, VRCH = 106, PATA = 33;
  const KAMEN = ['#0d0b0c', '#151213', '#1d191a', '#262122', '#312b2c', '#3d3637'];

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D || !D.vez) return;
      const toImg = api.toImg, gz = api.gz;
      const [VX, VY] = D.vez, VZ = gz(VX, VY);

      // přepínač na konci Vrstev (název z dat, výchozí nevinný, ať žert nikdo nečeká)
      if (!document.getElementById('l-mordor')) {
        const lab = document.createElement('label'), box = document.getElementById('l-hover')?.closest('label');
        lab.innerHTML = '<input type="checkbox" id="l-mordor"> ';
        lab.append(D.nazev || 'Klid, mír a pohoda 😉');
        if (box?.parentElement) box.parentElement.append(lab); else document.querySelector('.layers')?.append(lab);
        const cb = lab.firstChild;
        cb.checked = /[?&]mordor=1/.test(location.search);   // výchozí vypnuto, prohlížeč si volbu nepamatuje
        cb.addEventListener('change', () => {
          closePop();
          if (!cb.checked) return;
          const q = toImg(VX, VY, VZ + OKO * 0.45), c = api.getCam();   // zapnutí: mapa se posune na věž (střed zhruba v půli výšky)
          api.panTo(q[0], q[1], c.w * c.mpp / ((D.pohled_km || 2.95) * 1000));   // a oddálí nebo přiblíží na šířku pohledu ~3 km: věž, ves a okolí
        });
      }
      const zapnuto = () => document.getElementById('l-mordor')?.checked;

      // měřítko obrázku mapy: px na metr vodorovně (šířka kruhu), svisle (výška) a hloubka země (svislá poloosa kruhu)
      const P0 = toImg(VX, VY, VZ), ex = toImg(VX + 1, VY, VZ), ey = toImg(VX, VY + 1, VZ), ez = toImg(VX, VY, VZ + 1);
      const KH = Math.hypot(ex[0] - P0[0], ey[0] - P0[0]), KG = Math.hypot(ex[1] - P0[1], ey[1] - P0[1]), KV = P0[1] - ez[1];

      // ---------- sprite věže (pixel-art v pixelech obrázku mapy), znovu jen při změně noci ----------
      const SW = Math.ceil(2 * (PATA + 4) * KH), SH = Math.ceil(VRCH * KV + (PATA + 4) * KG + 8);
      const AX = SW / 2, AY = Math.ceil(VRCH * KV + 4);           // pata osy věže ve spritu
      const S = (u, h, g = 0) => [AX + u * KH, AY - h * KV + g * KG]; // u vodorovně, h výška, g hloubka (kladně = k divákovi)
      const okna = (() => { const r = rng(7), o = []; for (const [h0, h1, r0, r1] of PATRA.slice(0, 4)) for (let k = 0; k < (h1 - h0) * 0.9; k++) { const t = r(), h = h0 + 2 + t * (h1 - h0 - 4), rr = r0 + (r1 - r0) * t, th = (r() - 0.5) * 2.6; o.push([rr, h, th, r()]); } return o; })();
      let spr = null, sprNoc = -1;
      function sprite(noc) {
        const c = document.createElement('canvas'); c.width = SW; c.height = SH;
        const g = c.getContext('2d'), stupen = (v) => KAMEN[Math.max(0, Math.min(KAMEN.length - 1, Math.round(v)))];
        const valec = (h0, h1, r0, r1, sviti = 0) => {             // komolý kužel po svislých pruzích, světlo zleva (od jihozápadu)
          const n = Math.max(8, Math.round(r0 * KH / 1.5));
          for (let i = 0; i < n; i++) {
            const a0 = -Math.PI / 2 + Math.PI * i / n, a1 = -Math.PI / 2 + Math.PI * (i + 1) / n, am = (a0 + a1) / 2;
            const lit = Math.cos(am + 0.9);                          // -1..1
            g.fillStyle = stupen(1.6 + lit * 2.2 + sviti);
            const q = [S(r0 * Math.sin(a0), h0, r0 * Math.cos(a0)), S(r0 * Math.sin(a1), h0, r0 * Math.cos(a1)), S(r1 * Math.sin(a1), h1, r1 * Math.cos(a1)), S(r1 * Math.sin(a0), h1, r1 * Math.cos(a0))];
            g.beginPath(); q.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
          }
          // řady kvádrů (oblouky po 2,5 m, střídavě posunuté spáry), svislá žebra a rudý odlesk lávy zdola na pravé straně
          for (let h = h0 + 2.5; h < h1 - 0.5; h += 2.5) {
            const r = r0 + (r1 - r0) * (h - h0) / (h1 - h0);
            g.strokeStyle = KAMEN[0]; g.lineWidth = 1; g.beginPath(); g.ellipse(AX, AY - h * KV, r * KH, r * KG, 0, 0, Math.PI); g.stroke();
            const row = Math.round(h / 2.5) % 2;
            for (let a = -1.45 + row * 0.12; a < 1.45; a += 0.24) { const [x, y] = S(r * Math.sin(a), h, r * Math.cos(a)); g.fillStyle = KAMEN[0]; g.fillRect(Math.round(x), Math.round(y), 1, Math.max(1, Math.round(2.5 * KV) - 1)); }
          }
          for (const a of [-1.15, -0.55, 0.05, 0.65, 1.2]) {
            g.strokeStyle = a < 0 ? KAMEN[5] : KAMEN[3]; g.lineWidth = Math.max(1, Math.round(0.5 * KH));
            g.beginPath(); g.moveTo(...S(r0 * Math.sin(a) * 1.02, h0, r0 * Math.cos(a) * 1.02)); g.lineTo(...S(r1 * Math.sin(a) * 1.02, h1, r1 * Math.cos(a) * 1.02)); g.stroke();
          }
          if (h0 < 40) for (let i = 0; i < n; i++) {
            const am = -Math.PI / 2 + Math.PI * (i + 0.5) / n; if (am < 0.5) continue;
            const a0 = -Math.PI / 2 + Math.PI * i / n, a1 = a0 + Math.PI / n, k = (am - 0.5) / 1.07 * (1 - h0 / 40);
            const gr = g.createLinearGradient(0, AY - h0 * KV, 0, AY - h1 * KV); gr.addColorStop(0, `rgba(255,70,15,${0.38 * k})`); gr.addColorStop(1, 'rgba(255,40,0,0)');
            g.fillStyle = gr; g.beginPath(); [S(r0 * Math.sin(a0), h0, r0 * Math.cos(a0)), S(r0 * Math.sin(a1), h0, r0 * Math.cos(a1)), S(r1 * Math.sin(a1), h1, r1 * Math.cos(a1)), S(r1 * Math.sin(a0), h1, r1 * Math.cos(a0))].forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
          }
          g.fillStyle = KAMEN[1];                                    // horní římsa: elipsa
          g.beginPath(); g.ellipse(AX, AY - h1 * KV, r1 * KH, r1 * KG, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = KAMEN[3]; g.fillRect(AX - r1 * KH, AY - h1 * KV - 1, r1 * KH * 0.9, 1);
        };
        const tvar = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
        // opěráky u paty (zadní nejdřív)
        const oper = [-150, 150, -110, 110, -70, 70, -35, 35, 0].map((d) => d * Math.PI / 180);
        for (const a of oper) {
          const s = Math.sin(a), co = Math.cos(a), lit = Math.cos(a + 0.9);
          tvar([S(21 * s, 22, 21 * co), S(PATA * s, 0, PATA * co), S((PATA - 7) * s + 2.2 * co, 0, (PATA - 7) * co - 2.2 * s), S(20 * s + 1.5 * co, 14, 20 * co)], stupen(1.2 + lit * 1.8));
          tvar([S(PATA * s, 0, PATA * co), S((PATA + 3) * s, 3, (PATA + 3) * co), S((PATA - 1) * s, 4.5, (PATA - 1) * co)], KAMEN[0]);   // bodec na konci
        }
        PATRA.forEach(([h0, h1, r0, r1], k) => {
          valec(h0, h1, r0, r1);
          // bodce po obvodu římsy, šikmo ven
          const n = 7 + k * 0;
          for (let i = 0; i <= n; i++) {
            const a = -Math.PI / 2 + Math.PI * i / n, s = Math.sin(a), co = Math.cos(a), len = 4 - k * 0.4;
            tvar([S(r1 * s - 0.8, h1, r1 * co), S(r1 * s + 0.8, h1, r1 * co), S((r1 + len * 0.6) * s, h1 + len, (r1 + len * 0.6) * co)], stupen(1 + Math.cos(a + 0.9) * 1.5));
          }
        });
        // rohy koruny: zahnuté k sobě, oko mezi nimi
        for (const sg of [-1, 1]) {
          const ro = [[6.4, 80], [7.4, 88], [6.8, 96], [4.8, 102], [2.2, VRCH], [3.0, 101.5], [3.6, 96], [3.4, 88], [2.6, 80]].map(([u, h]) => S(sg * u, h));
          tvar(ro, sg < 0 ? KAMEN[3] : KAMEN[1]);
          for (const [u, h] of [[7.2, 86], [7.0, 93], [5.8, 99]]) tvar([S(sg * u, h - 1.2), S(sg * u, h + 1.2), S(sg * (u + 2.6), h + 2.4)], KAMEN[0]);   // ostny ven
          g.fillStyle = 'rgba(255,90,20,0.35)'; g.fillRect(AX + sg * 3.3 * KH - (sg > 0 ? 1 : 0), AY - 99 * KV, 1, 14 * KV);   // vnitřní hrana rozpálená okem
        }
        // okna: v noci žhnou oranžově, ve dne skoro černá s rudým nádechem
        for (const [rr, h, th, v] of okna) {
          if (Math.abs(th) > 1.4) continue;
          const [x, y] = S(rr * Math.sin(th), h, rr * Math.cos(th)), sv = noc * (0.5 + v * 0.5);
          g.fillStyle = sv > 0.25 ? `rgb(${200 + v * 55 | 0},${90 + v * 70 | 0},20)` : '#3a1408';
          g.fillRect(Math.round(x), Math.round(y), 1, 2);
        }
        // brána u paty
        tvar([S(-3, 0, 24), S(3, 0, 24), S(3, 7, 22.5), S(0, 9.5, 22), S(-3, 7, 22.5)], '#060404');
        g.fillStyle = `rgba(255,${80 + noc * 60 | 0},20,${0.25 + noc * 0.5})`; g.fillRect(Math.round(AX - 1.5 * KH), Math.round(AY + 23.4 * KG - 1.5 * KV), Math.round(3 * KH), Math.round(1.5 * KV));
        return c;
      }

      // ---------- Hora osudu (malá sopka v poli) ----------
      const HORA = D.hora ? { x: D.hora[0], y: D.hora[1], z: gz(D.hora[0], D.hora[1]), r: 13, h: 15 } : null;
      let horaSpr = null;
      function horaSprite() {
        const { r, h } = HORA, W = Math.ceil(2 * (r + 2) * KH), H = Math.ceil(h * KV + (r + 2) * KG + 4), ax = W / 2, ay = Math.ceil(h * KV + 2);
        const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
        const P = (u, hh, d = 0) => [ax + u * KH, ay - hh * KV + d * KG], n = 16;
        for (let i = 0; i < n; i++) {
          const a0 = -Math.PI / 2 + Math.PI * i / n, a1 = -Math.PI / 2 + Math.PI * (i + 1) / n, lit = Math.cos((a0 + a1) / 2 + 0.9);
          g.fillStyle = ['#1a1412', '#241b17', '#30251f', '#3d3028'][Math.max(0, Math.min(3, Math.round(1.5 + lit * 1.6)))];
          const q = [P(r * Math.sin(a0), 0, r * Math.cos(a0)), P(r * Math.sin(a1), 0, r * Math.cos(a1)), P(3 * Math.sin(a1), h, 3 * Math.cos(a1)), P(3 * Math.sin(a0), h, 3 * Math.cos(a0))];
          g.beginPath(); q.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
        }
        g.fillStyle = '#ff6a1a'; g.beginPath(); g.ellipse(ax, ay - h * KV, 3 * KH, 3 * KG, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd040'; g.beginPath(); g.ellipse(ax, ay - h * KV, 1.6 * KH, 1.6 * KG, 0, 0, Math.PI * 2); g.fill();
        // lávové stružky dolů po svahu
        const rr = rng(3);
        for (let k = 0; k < 4; k++) {
          let a = -1.1 + k * 0.7 + rr() * 0.3, t = 0;
          g.strokeStyle = k % 2 ? '#ff4a10' : '#ff7a20'; g.lineWidth = 1.2; g.beginPath();
          for (; t <= 1.001; t += 0.1) { const rad = 3 + (r - 3) * t, [x, y] = P(rad * Math.sin(a), h * (1 - t), rad * Math.cos(a)); t ? g.lineTo(x, y) : g.moveTo(x, y); a += (rr() - 0.5) * 0.12; }
          g.stroke();
        }
        return { c, ax, ay };
      }

      // ---------- pustina: popel a lávové pukliny (svět, m) ----------
      const PU = D.pustina || [];
      const pbb = PU.length ? [Math.min(...PU.map((p) => p[0])), Math.min(...PU.map((p) => p[1])), Math.max(...PU.map((p) => p[0])), Math.max(...PU.map((p) => p[1]))] : null;
      const PUZ = PU.map(([x, y]) => [x, y, gz(x, y)]);
      const pukliny = [], skvrny = [];
      if (pbb) {
        const r = rng(42), uvnitr = () => { for (let k = 0; k < 200; k++) { const x = pbb[0] + r() * (pbb[2] - pbb[0]), y = pbb[1] + r() * (pbb[3] - pbb[1]); if (inPoly(x, y, PU)) return [x, y]; } return null; };
        const chod = (x, y, a, n, krok, w) => {
          const l = [[x, y]];
          for (let k = 0; k < n; k++) {
            a += (r() - 0.5) * 0.9; x += Math.cos(a) * krok * (0.6 + r() * 0.8); y += Math.sin(a) * krok * (0.6 + r() * 0.8);
            if (!inPoly(x, y, PU)) break;
            l.push([x, y]);
            if (r() < 0.12 && n > 4) chod(x, y, a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), Math.floor(n / 2), krok * 0.8, w * 0.6);
          }
          if (l.length > 1) pukliny.push({ l: l.map(([px, py]) => [px, py, gz(px, py)]), w });
        };
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + r() * 0.3, x = VX + Math.cos(a) * (PATA - 2), y = VY + Math.sin(a) * (PATA - 2); if (inPoly(x, y, PU)) chod(x, y, a, 14, 3.2, 0.7); }   // lávové řeky od paty věže
        for (let k = 0; k < 16; k++) { const p = uvnitr(); if (p) chod(p[0], p[1], r() * Math.PI * 2, 6 + Math.floor(r() * 10), 2.5, 0.35 + r() * 0.3); }
        if (HORA) for (let k = 0; k < 5; k++) { const a = r() * Math.PI * 2; chod(HORA.x + Math.cos(a) * HORA.r, HORA.y + Math.sin(a) * HORA.r, a, 10, 3, 0.6); }
        for (let k = 0; k < 900; k++) { const p = uvnitr(); if (p) skvrny.push([p[0], p[1], gz(p[0], p[1]), r()]); }
      }
      const cv = document.createElement('canvas'), gg = cv.getContext('2d');
      const T = { c: document.createElement('canvas'), z: document.createElement('canvas'), q: null, t: -1e9 };   // c = popel, z = žár puklin
      function zem(view) {
        const { sx, ox, oy, cw, ch, now, night } = view;
        Object.assign(T, { sx, ox, oy, cw, ch, t: now, noc: Math.round(night * 4), q: null });
        const PW = Math.ceil(cw / 128) * 128, PH = Math.ceil(ch / 128) * 128;
        if (cv.width !== PW || cv.height !== PH) { cv.width = PW; cv.height = PH; } else gg.clearRect(0, 0, PW, PH);
        const scr = ([x, y, z]) => { const q = toImg(x, y, z); return [ox + q[0] * sx, oy + q[1] * sx]; };
        const tma = 1 - 0.55 * night;
        const rgb = (r, g, b) => `rgb(${r * tma | 0},${g * tma | 0},${b * tma | 0})`;
        gg.fillStyle = rgb(58, 50, 47);
        gg.beginPath(); PUZ.forEach((p, k) => { const [X, Y] = scr(p); k ? gg.lineTo(X, Y) : gg.moveTo(X, Y); }); gg.closePath(); gg.fill();
        const q = Math.max(1, Math.round(0.4 / 0.2 * sx * 0.5));
        for (const [x, y, z, v] of skvrny) { const [X, Y] = scr([x, y, z]); gg.fillStyle = v < 0.5 ? rgb(38, 33, 31) : v < 0.85 ? rgb(78, 70, 64) : rgb(96, 40, 24); gg.fillRect(Math.round(X), Math.round(Y), q * (v < 0.3 ? 3 : 2), q); }
        gg.lineCap = 'round'; gg.lineJoin = 'round';
        for (const p of pukliny) { gg.strokeStyle = rgb(120, 28, 10); gg.lineWidth = Math.max(1, (p.w + 0.5) * KH * sx); gg.beginPath(); p.l.forEach((b, k) => { const [X, Y] = scr(b); k ? gg.lineTo(X, Y) : gg.moveTo(X, Y); }); gg.stroke(); }
        T.q = [-ox / sx, -oy / sx, PW / sx, PH / sx];
        api.drawGround(cv, ...T.q, pbb, view, T.c);
        gg.clearRect(0, 0, PW, PH);                              // žár: jasné jádro puklin, ve snímku pulzuje
        for (const p of pukliny) for (const [col, k] of [['rgba(255,80,16,0.9)', 1], ['rgba(255,200,60,1)', 0.4]]) {
          gg.strokeStyle = col; gg.lineWidth = Math.max(1, p.w * k * KH * sx); gg.beginPath(); p.l.forEach((b, j) => { const [X, Y] = scr(b); j ? gg.lineTo(X, Y) : gg.moveTo(X, Y); }); gg.stroke();
        }
        api.drawGround(cv, ...T.q, pbb, view, T.z);
      }

      // ---------- zakryté domy (ze zadání): obrys domu i jeho stínu přetřený popelem, jen se zapnutým Mordorem ----------
      // obrys = konvexní obal půdorysu dole, nahoře a stínu na zemi v pixelech obrázku mapy (nezávisí na pohledu, plátno jen podle noci)
      const hull = (pts) => {
        pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
        for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        for (const p of pts.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        return lo.slice(0, -1).concat(up.slice(0, -1));
      };
      const SKRYT = (D.skryt || []).map(({ q, z, t }) => {
        const h = t - z, pts = [];
        for (const [x, y] of q) pts.push(toImg(x, y, z - 0.5), toImg(x, y, t + 0.6), toImg(x - 0.61 * h, y + 1.1 * h, gz(x - 0.61 * h, y + 1.1 * h)));
        const H = hull(pts), ix = Math.floor(Math.min(...H.map((p) => p[0]))) - 2, iy = Math.floor(Math.min(...H.map((p) => p[1]))) - 2;
        const iw = Math.ceil(Math.max(...H.map((p) => p[0]))) + 2 - ix, ih = Math.ceil(Math.max(...H.map((p) => p[1]))) + 2 - iy;
        return { H, ix, iy, iw, ih, c: {} };
      });
      function skrytObr(s, noc) {
        if (s.c[noc]) return s.c[noc];
        const c = document.createElement('canvas'); c.width = s.iw; c.height = s.ih;
        const g = c.getContext('2d'), tma = 1 - 0.55 * noc / 4, rgb = (r, gg, b) => `rgb(${r * tma | 0},${gg * tma | 0},${b * tma | 0})`;
        g.fillStyle = rgb(58, 50, 47); g.beginPath(); s.H.forEach(([x, y], k) => (k ? g.lineTo(x - s.ix, y - s.iy) : g.moveTo(x - s.ix, y - s.iy))); g.closePath(); g.fill();
        g.globalCompositeOperation = 'source-atop';
        const r = rng(s.ix * 7 + s.iy);
        for (let k = 0; k < s.iw * s.ih / 25; k++) { const v = r(); g.fillStyle = v < 0.5 ? rgb(38, 33, 31) : v < 0.85 ? rgb(78, 70, 64) : rgb(96, 40, 24); g.fillRect(r() * s.iw | 0, r() * s.ih | 0, v < 0.3 ? 3 : 2, 1); }
        return (s.c[noc] = c);
      }

      // ---------- pohled oka ----------
      const domy = (D.domy || []).map(([x, y, z]) => [x, y, Math.max(z, gz(x, y))]);
      const L = { p: domy[0] ? [...domy[0]] : [VX + 60, VY - 60, VZ], cil: null, do: 0, oblet: null };
      let mys = null;
      const osd = document.getElementById('osd');
      const naMys = (e) => { const r = osd.getBoundingClientRect(); mys = [e.clientX - r.left, e.clientY - r.top, performance.now()]; };
      osd?.addEventListener('pointermove', naMys); osd?.addEventListener('pointerleave', () => { mys = null; });
      unsubs.push(() => { osd?.removeEventListener('pointermove', naMys); });
      let losy = 1;
      Izomapa.registerLib?.('mordor', { oko: () => L.p });   // kam se Oko dívá (isengard.js podle toho rozžhaví palantír)
      function dalsiCil(now) {
        const r = rng(losy++ * 31 + Math.floor(now / 1000));
        if (r() < 0.14 || !domy.length) { L.oblet = { a: Math.atan2(L.p[1] - VY, L.p[0] - VX), t0: now, dir: r() < 0.5 ? 1 : -1 }; L.do = now + 7000; return; }
        L.oblet = null;
        if (D.isengard && r() < 0.12) {                          // občas zabloudí pohledem k Orthancu (palantír tam rudě zazáří)
          const [ix, iy] = D.isengard.vez; L.cil = [ix, iy, gz(ix, iy) + 70]; L.do = now + 5000; return;
        }
        const k = Math.floor(Math.pow(r(), 1.6) * domy.length);   // bližší domy častěji
        L.cil = domy[k]; L.do = now + 3500 + r() * 2500;
      }
      function sleduj(view) {
        const { now, dt, sx, ox, oy } = view;
        let cil = null;
        if (mys && now - mys[2] < 4000 && sx > 0.12) {          // kurzor blízko věže: oko zírá na něj
          const [x, y] = api.imgToWorld((mys[0] - ox) / sx, (mys[1] - oy) / sx);
          if (Number.isFinite(x) && Math.hypot(x - VX, y - VY) < 320 && Math.hypot(x - VX, y - VY) > PATA) cil = [x, y, gz(x, y)];
        }
        if (!cil) {
          if (now > L.do) dalsiCil(now);
          if (L.oblet) { const a = L.oblet.a + L.oblet.dir * (now - L.oblet.t0) / 7000 * Math.PI * 2, x = VX + Math.cos(a) * 140, y = VY + Math.sin(a) * 140; cil = [x, y, gz(x, y)]; }
          else cil = L.cil || L.p;
        }
        const k = 1 - Math.exp(-(Math.min(dt || 16, 100) / 1000) * (L.oblet ? 6 : 2.4));
        for (let i = 0; i < 3; i++) L.p[i] += (cil[i] - L.p[i]) * k;
      }

      // ---------- kreslení ----------
      const scrOf = (view, x, y, z) => { const q = toImg(x, y, z); return [view.ox + q[0] * view.sx, view.oy + q[1] * view.sx]; };
      let vezObr = null;                                         // obrys věže na obrazovce kvůli kliknutí
      unsubs.push(api.onFrame((ctx, view) => {
        if (!zapnuto()) { vezObr = null; return; }
        const { sx, ox, oy, cw, ch, now, night } = view, t = now / 1000;
        const [EX, EY] = scrOf(view, VX, VY, VZ + OKO);
        const base = scrOf(view, VX, VY, VZ);
        vezObr = [base[0] - PATA * KH * sx, EY - (VRCH - OKO + 6) * KV * sx, base[0] + PATA * KH * sx, base[1] + PATA * KG * sx];
        const vidim = !(vezObr[2] < -400 || vezObr[0] > cw + 400 || vezObr[1] > ch + 400 || vezObr[3] < -1200);
        sleduj(view);
        if (!vidim) return;
        ctx.imageSmoothingEnabled = false;
        // pustina
        if (pbb) {
          const moved = T.sx !== sx || T.ox !== ox || T.oy !== oy || T.cw !== cw || T.ch !== ch;
          if (T.noc !== Math.round(night * 4) || now - T.t >= (moved ? 200 : 3000)) zem(view);
          if (T.q) {
            const put = (c) => (moved ? ctx.drawImage(c, ox + T.q[0] * sx, oy + T.q[1] * sx, T.q[2] * sx, T.q[3] * sx) : ctx.drawImage(c, 0, 0));
            put(T.c);
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.35 + 0.25 * Math.sin(t * 1.7) + 0.12 * Math.sin(t * 4.3)) * (0.6 + 0.4 * night); put(T.z); ctx.restore();
          }
        }
        for (const s of SKRYT) ctx.drawImage(skrytObr(s, Math.round(night * 4)), ox + s.ix * sx, oy + s.iy * sx, s.iw * sx, s.ih * sx);   // bez ořezu: co stojí před nimi, zakryje stejně věž
        // Hora osudu
        if (HORA) {
          if (!horaSpr) horaSpr = horaSprite();
          const p = toImg(HORA.x, HORA.y, HORA.z), fx = HORA.x - 0.7 * HORA.r, fy = HORA.y - 0.7 * HORA.r;
          api.drawOccluded(horaSpr.c, p[0] - horaSpr.ax, p[1] - horaSpr.ay, horaSpr.c.width, horaSpr.c.height, fx, fy, gz(fx, fy), view);
          const [kx, ky] = scrOf(view, HORA.x, HORA.y, HORA.z + HORA.h);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const gl = ctx.createRadialGradient(kx, ky, 0, kx, ky, 14 * KH * sx); gl.addColorStop(0, `rgba(255,120,30,${0.35 + 0.2 * Math.sin(t * 3)})`); gl.addColorStop(1, 'rgba(255,40,0,0)');
          ctx.fillStyle = gl; ctx.fillRect(kx - 14 * KH * sx, ky - 14 * KH * sx, 28 * KH * sx, 28 * KH * sx); ctx.restore();
          for (let i = 0; i < 7; i++) {                          // kouř a občas lávové bomby
            const life = 6, age = (t + i * life / 7) % life, f = age / life, sd = hash(i + Math.floor((t + i * life / 7) / life) * 7);
            const X = kx + (sd - 0.5) * 6 * sx + (view.wind?.dx ?? 0.6) * f * 30 * KH * sx, Y = ky - f * 22 * KV * sx, rr = (1.5 + f * 5) * KH * sx;
            ctx.fillStyle = `rgba(40,34,32,${0.55 * (1 - f)})`; ctx.beginPath(); ctx.arc(X, Y, rr, 0, Math.PI * 2); ctx.fill();
          }
          const cyk = t % 9;
          if (cyk < 1.6) for (let i = 0; i < 6; i++) { const a = hash(i + Math.floor(t / 9) * 13) * Math.PI * 2, v = 6 + hash(i * 3 + 1) * 5, X = kx + Math.cos(a) * v * cyk * KH * sx, Y = ky - (14 * cyk - 9.8 * cyk * cyk) * KV * sx * 0.8; ctx.fillStyle = cyk < 1 ? '#ffd040' : '#ff5a10'; ctx.fillRect(X, Y, Math.max(1, 0.8 * KH * sx), Math.max(1, 0.8 * KH * sx)); }
        }
        // věž
        const noc = Math.round(night * 4) / 4;
        if (!spr || sprNoc !== noc) { spr = sprite(noc); sprNoc = noc; }
        const fx = VX - 0.7 * PATA, fy = VY - 0.7 * PATA;      // bod před věží (k jihozápadu, odkud se kouká): zakryje ji jen to, co stojí před ní
        api.drawOccluded(spr, P0[0] - AX, P0[1] - AY, SW, SH, fx, fy, gz(fx, fy), view);
        // rudý opar u paty
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const op = ctx.createRadialGradient(base[0], base[1], 0, base[0], base[1], 45 * KH * sx);
        op.addColorStop(0, `rgba(255,70,10,${0.12 + 0.18 * night})`); op.addColorStop(1, 'rgba(255,30,0,0)');
        ctx.fillStyle = op; ctx.beginPath(); ctx.ellipse(base[0], base[1], 45 * KH * sx, 45 * KG * sx, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // skřeti pochodují v zástupu z pustiny k bráně (brána je na jižní straně paty, k divákovi)
        if (KH * sx > 0.8 && pbb) {
          const u = Math.max(1, Math.round(0.3 * KH * sx));
          for (let i = 0; i < 16; i++) {
            const f = ((t * 0.035 + i / 16) % 1), a = 4.3 + (i % 3) * 0.06, d = 26 + (1 - f) * 34;
            const x = VX + Math.cos(a) * d + (i % 2) * 1.2, y = VY + Math.sin(a) * d - (i % 2) * 1.2;
            if (!inPoly(x, y, PU)) continue;
            const [X, Y] = scrOf(view, x, y, gz(x, y)), krok = Math.floor(t * 5 + i) % 2;
            ctx.fillStyle = '#16110f'; ctx.fillRect(Math.round(X - u), Math.round(Y - 6 * u), 2 * u, 4 * u);
            ctx.fillStyle = '#2e2420'; ctx.fillRect(Math.round(X - u), Math.round(Y - 7 * u), 2 * u, u);
            ctx.fillStyle = '#0c0a09'; ctx.fillRect(Math.round(X - u + krok * u), Math.round(Y - 2 * u), u, 2 * u);
            ctx.fillStyle = '#6a5a4a'; ctx.fillRect(Math.round(X + u), Math.round(Y - 9 * u), Math.max(1, u / 2 | 0), 6 * u);
            if (night > 0.35 && i % 3 === 0) { ctx.fillStyle = '#ffb040'; ctx.fillRect(Math.round(X - 2 * u), Math.round(Y - 8 * u), u, u); }
          }
        }
        // jiskry od paty
        for (let i = 0; i < 24; i++) {
          const life = 3 + hash(i) * 2, age = (t + hash(i + 50) * life) % life, f = age / life, a = hash(i + 100 + Math.floor((t + hash(i + 50) * life) / life)) * Math.PI * 2, rr = 18 + hash(i + 7) * 14;
          const [X, Y] = scrOf(view, VX + Math.cos(a) * rr, VY + Math.sin(a) * rr, VZ + f * 25);
          ctx.fillStyle = `rgba(255,${150 + 80 * (1 - f) | 0},40,${1 - f})`; ctx.fillRect(Math.round(X + Math.sin(t * 3 + i) * 3 * sx), Math.round(Y), Math.max(1, sx * 1.2), Math.max(1, sx * 1.2));
        }
        // kouř z rohů
        for (const sg of [-1, 1]) for (let i = 0; i < 6; i++) {
          const life = 7, age = (t + i * life / 6 + (sg > 0 ? 0.5 : 0)) % life, f = age / life, w = view.wind || { dx: 0.7, dy: -0.2 };
          const X = EX + sg * 2.2 * KH * sx + w.dx * f * 40 * KH * sx, Y = EY - (VRCH - OKO) * KV * sx - f * 30 * KV * sx + (w.dy || 0) * f * 10 * sx;
          ctx.fillStyle = `rgba(30,24,24,${0.45 * (1 - f)})`; ctx.beginPath(); ctx.arc(X, Y, (1.5 + f * 7) * KH * sx, 0, Math.PI * 2); ctx.fill();
        }
        // kužel světla z oka
        const [LX, LY] = scrOf(view, ...L.p), dx = LX - EX, dy = LY - EY, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
        const sila = 0.22 + 0.33 * night, ws = 7 * KH * sx, we = 1.6 * KH * sx;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gk = ctx.createLinearGradient(EX, EY, LX, LY);
        gk.addColorStop(0, `rgba(255,190,70,${sila * 1.2})`); gk.addColorStop(0.6, `rgba(255,110,30,${sila * 0.7})`); gk.addColorStop(1, `rgba(230,40,10,${sila * 0.5})`);
        ctx.fillStyle = gk; ctx.beginPath(); ctx.moveTo(EX + nx * we, EY + ny * we); ctx.lineTo(LX + nx * ws, LY + ny * ws); ctx.lineTo(LX - nx * ws, LY - ny * ws); ctx.lineTo(EX - nx * we, EY - ny * we); ctx.closePath(); ctx.fill();
        const sp = ctx.createRadialGradient(LX, LY, 0, LX, LY, 9 * KH * sx);
        sp.addColorStop(0, `rgba(255,170,60,${sila * 1.6})`); sp.addColorStop(0.5, `rgba(255,80,20,${sila})`); sp.addColorStop(1, 'rgba(255,30,0,0)');
        ctx.fillStyle = sp; ctx.beginPath(); ctx.ellipse(LX, LY, 9 * KH * sx, 9 * KG * sx, 0, 0, Math.PI * 2); ctx.fill();
        // záře kolem oka
        const zr = (26 + 3 * Math.sin(t * 2.1)) * KH * sx, ga = ctx.createRadialGradient(EX, EY, 0, EX, EY, zr);
        ga.addColorStop(0, `rgba(255,150,40,${0.35 + 0.3 * night})`); ga.addColorStop(1, 'rgba(255,40,0,0)');
        ctx.fillStyle = ga; ctx.fillRect(EX - zr, EY - zr, zr * 2, zr * 2);
        ctx.restore();
        // oko: plamenné jazyky, duhovka, štěrbina natočená k cíli
        const m = KH * sx, ow = 4.8 * m, oh = 2.4 * m;
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * Math.PI * 2, fl = 0.6 + 0.4 * Math.sin(t * 7 + i * 2.3) * Math.sin(t * 3.1 + i), cx = Math.cos(a), cy = Math.sin(a);
          ctx.fillStyle = i % 2 ? '#ff4a10' : '#ff8a20';
          ctx.beginPath(); ctx.moveTo(EX + cx * ow * 0.8 - cy * m, EY + cy * oh * 0.8 + cx * m * 0.5); ctx.lineTo(EX + cx * (ow + 2.6 * m * fl), EY + cy * (oh + 2.6 * m * fl) - (cy < 0 ? 1.2 * m * fl : 0)); ctx.lineTo(EX + cx * ow * 0.8 + cy * m, EY + cy * oh * 0.8 - cx * m * 0.5); ctx.closePath(); ctx.fill();
        }
        const gi = ctx.createRadialGradient(EX, EY, 0, EX, EY, ow);
        gi.addColorStop(0, '#fff3a0'); gi.addColorStop(0.35, '#ffb030'); gi.addColorStop(0.75, '#ff5010'); gi.addColorStop(1, '#a01804');
        ctx.fillStyle = gi; ctx.beginPath(); ctx.ellipse(EX, EY, ow, oh, 0, 0, Math.PI * 2); ctx.fill();
        const ux = dx / d, uy = dy / d, px = EX + ux * ow * 0.42, py = EY + uy * oh * 0.35;
        ctx.fillStyle = '#100404'; ctx.beginPath(); ctx.ellipse(px, py, Math.max(1, 0.5 * m * (1 - 0.3 * Math.abs(ux))), oh * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,200,0.8)'; ctx.fillRect(Math.round(EX - ow * 0.35), Math.round(EY - oh * 0.45), Math.max(1, m * 0.5), Math.max(1, m * 0.3));
      }, { layer: 'world' }));

      // obloha: okřídlený stín kolem věže a blesky
      unsubs.push(api.onFrame((ctx, view) => {
        if (!zapnuto()) return;
        const { sx, now, cw, ch } = view, t = now / 1000;
        const [EX, EY] = scrOf(view, VX, VY, VZ + OKO);
        if (EX < -600 || EX > cw + 600 || EY < -600 || EY > ch + 1200) return;
        const a = t / 22 * Math.PI * 2, [NX, NY] = scrOf(view, VX + Math.cos(a) * 75, VY + Math.sin(a) * 75, VZ + 112 + 6 * Math.sin(t * 0.7));
        const m = KH * sx, mav = Math.sin(t * 5), smer = -Math.sin(a) > 0 ? 1 : -1;
        ctx.fillStyle = '#0a0808';
        ctx.beginPath(); ctx.moveTo(NX, NY);
        ctx.lineTo(NX - 5 * m, NY - (1.5 + 2.5 * mav) * m); ctx.lineTo(NX - 3 * m, NY - 0.2 * m); ctx.lineTo(NX - 1.2 * m, NY + 0.4 * m);
        ctx.lineTo(NX + 1.2 * m, NY + 0.4 * m); ctx.lineTo(NX + 3 * m, NY - 0.2 * m); ctx.lineTo(NX + 5 * m, NY - (1.5 + 2.5 * mav) * m); ctx.closePath(); ctx.fill();
        ctx.fillRect(NX + smer * 0.6 * m - (smer < 0 ? 1.6 * m : 0), NY - 0.6 * m, 1.6 * m, 0.7 * m);   // krk a hlava ve směru letu
        // blesk: asi jednou za 12 s na čtvrt sekundy
        const okno = Math.floor(t / 4), f = t - okno * 4;
        if (hash(okno + 900) < 0.33 && f < 0.28) {
          const r = rng(okno), [TX, TY] = scrOf(view, VX, VY, VZ + VRCH);
          let X = TX + (r() - 0.5) * 120 * m, Y = TY - 70 * m;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = `rgba(255,200,180,${0.12 * (1 - f / 0.28)})`; ctx.fillRect(0, 0, cw, ch);
          ctx.strokeStyle = `rgba(255,235,255,${1 - f / 0.28})`; ctx.lineWidth = Math.max(1, 0.6 * m); ctx.beginPath(); ctx.moveTo(X, Y);
          for (let k = 1; k <= 8; k++) { X += (TX - X) / (9 - k) + (r() - 0.5) * 10 * m; Y += (TY - Y) / (9 - k); ctx.lineTo(X, Y); }
          ctx.stroke(); ctx.restore();
        }
      }, { layer: 'sky' }));

      // klik na věž: bublina
      unsubs.push(api.onMapClick?.((e) => {
        closePop();
        if (!zapnuto() || !vezObr) return false;
        const X = e.screenX, Y = e.screenY;
        if (X < vezObr[0] || X > vezObr[2] || Y < vezObr[1] || Y > vezObr[3]) return false;
        const r = osd?.getBoundingClientRect();
        if (!r) return false;
        pop = document.createElement('div');
        pop.style.cssText = 'position:fixed;z-index:50;max-width:280px;padding:8px 10px;border-radius:6px;background:rgba(28,10,6,.94);color:#ffd9b0;'
          + 'font:13px/1.4 system-ui,sans-serif;box-shadow:0 0 14px rgba(255,80,20,.5);border:1px solid #7a2a10';
        if (matchMedia('(max-width: 640px)').matches) Object.assign(pop.style, { left: '8px', right: '8px', maxWidth: 'none', bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' });
        else { pop.style.left = `${Math.min(r.left + X + 12, innerWidth - 292)}px`; pop.style.top = `${Math.max(8, r.top + Y - 90)}px`; }
        const b = document.createElement('b'); b.textContent = '👁 Barad-dûr'; pop.appendChild(b);
        const d = document.createElement('div');
        d.textContent = 'Temná věž. Oko nespí a vidí každou nesekanou trávu v sousedství. Tohle je jen žert v mapě – skutečný dům tu stojí dál a sopka v poli taky nesoptí. Vypnete ho posledním přepínačem ve Vrstvách.';
        pop.appendChild(d); document.body.appendChild(pop);
        return true;
      }, { priority: 3 }));
    },
    onDestroy() { for (const u of unsubs) try { u?.(); } catch {} unsubs = []; closePop(); },
  });
})();
