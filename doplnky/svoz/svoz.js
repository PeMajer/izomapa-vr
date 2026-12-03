// Doplněk „Svoz odpadu“: tlačítko 🗑️ v liště otevře kartu s nejbližšími svozy pro vybranou část obce podle rozpisu "svoz"
// v mesto.json (stejná pravidla jako popeláři v mapě, web/js/70-animace.js svozDen). Část se vybírá v roletce, volba se pamatuje
// v prohlížeči; kliknutí na 📍 přesune mapu k části. Dny podle pražského data, všichni vidí totéž.
(() => {
  const ID = 'svoz';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const KARTA = '🗑️ ';
  const ODPAD = { smesny: ['Směsný odpad', '#8a8d93'], bio: ['Bioodpad', '#7a4e2c'], plast: ['Plast', '#e3b524'], papir: ['Papír', '#2f6fb8'] };
  const DNY = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
  const LS = 'izomapa-svoz-cast';
  let obs = null, tick = null;

  function praha(ms) {                                     // pražské datum: [rok, měsíc, den, den v týdnu po = 0], sekundy od půlnoci
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((x) => [x.type, +x.value]));
    const den = Date.UTC(p.year, p.month - 1, p.day) / 864e5;
    return { y: p.year, m: p.month, d: p.day, den, wd: (new Date(den * 864e5).getUTCDay() + 6) % 7, s: p.hour * 3600 + p.minute * 60 };
  }
  function jede(z, den, m, wd) {                           // stejné jako svozDen v jádru: den = dny od 1970, m měsíc, wd po = 0
    if (!(z.dny || []).includes(wd + 1) || (z.mesice && !z.mesice.includes(m))) return false;
    const n = z.tydny || 'kazdy', mon = den - wd;
    if (n === 'kazdy' || n === 1) return true;
    if (n === 'sudy' || n === 'lichy') {
      const th = mon + 3, y = new Date(th * 864e5).getUTCFullYear(), w = Math.floor((th - Date.UTC(y, 0, 1) / 864e5) / 7) + 1;
      return (w % 2 === 0) === (n === 'sudy');
    }
    const [y, mm, dd] = String(z.zacatek).split('-').map(Number), z0 = Date.UTC(y, mm - 1, dd) / 864e5;
    return (((mon - (z0 - (new Date(z0 * 864e5).getUTCDay() + 6) % 7)) / 7) % n + n) % n === 0;
  }
  const sec = (t, d) => { const [h, mi] = String(t || d).split(':'); return h * 3600 + (+mi || 0) * 60; };

  function seznam(D, cast) {                               // [{den, datum, odpady: [[druh, položka]]}] na D.dni dopředu od dneška
    const now = praha(Date.now()), out = [];
    for (let k = 0; k < D.dni; k++) {
      const den = now.den + k, dt = new Date(den * 864e5), wd = (dt.getUTCDay() + 6) % 7, m = dt.getUTCMonth() + 1;
      const od = D.svoz.filter((z) => z.casti.includes(cast) && jede(z, den, m, wd));
      const uniq = [...new Map(od.map((z) => [z.odpad, z])).entries()];
      if (uniq.length) out.push({ k, wd, dt, odpady: uniq });
    }
    return { now, out };
  }

  function karta(api, D) {
    const card = $('card'), t = $('cardTitle'), txt = $('cardText');
    if (!card || !t || !txt) return;
    $('cardClose')?.click();
    $('cardLinks')?.replaceChildren(); $('cardDl')?.replaceChildren();
    if ($('cardFoto')) $('cardFoto').hidden = true;
    if ($('report')) $('report').hidden = true;
    t.textContent = KARTA + D.nazev;
    txt.hidden = false;
    txt.textContent = 'Kdy jedou popeláři podle svozového kalendáře. V den svozu jezdí popelářské vozy v barvě odpadu i po mapě.';
    let cast = localStorage.getItem(LS);
    if (!D.casti.includes(cast)) cast = D.vychozi;
    const box = el('div', 'svoz-box'); box.id = 'svozBox';
    const hl = el('div', 'svoz-hlava');
    const sel = el('select', 'svoz-sel'); sel.setAttribute('aria-label', 'Část obce');
    for (const c of D.casti) { const o = el('option', '', c); o.value = c; o.selected = c === cast; sel.append(o); }
    sel.addEventListener('change', () => { localStorage.setItem(LS, sel.value); karta(api, D); });
    hl.append(sel);
    const st = D.stredy?.[cast];
    if (st) {
      const b = el('button', 'svoz-link', '📍 ukázat'); b.type = 'button'; b.title = `Posunout mapu na ${cast}`;
      b.addEventListener('click', () => { const [x, y] = api.latLonToImg(st[0], st[1]); api.panTo(x, y, Math.max(api.getView().zoom, 2)); });
      hl.append(b);
    }
    box.append(hl);
    const { now, out } = seznam(D, cast);
    if (!out.length) box.append(el('div', 'svoz-nic', `Příštích ${D.dni} dní se tu nesváží.`));
    const ul = el('ul', 'svoz-list');
    for (const r of out) {
      const li = el('li', 'svoz-row' + (r.k === 0 ? ' dnes' : ''));
      const kdy = r.k === 0 ? 'dnes' : r.k === 1 ? 'zítra' : `za ${r.k} dní`;
      li.append(el('span', 'svoz-den', `${DNY[r.wd]} ${r.dt.getUTCDate()}. ${r.dt.getUTCMonth() + 1}.`));
      const od = el('span', 'svoz-odpady');
      for (const [druh, z] of r.odpady) {
        const [nm, col] = ODPAD[druh] || [druh, '#888'], s = el('span', 'svoz-odpad');
        const dot = el('i', 'svoz-dot'); dot.style.background = col;
        let pozn = '';
        if (r.k === 0) { const a = sec(z.od, '6:00'), b = sec(z.do, '12:00'); pozn = now.s < a ? ` od ${z.od || '6:00'}` : now.s < b ? ' · jezdí teď' : ' · už bylo'; }
        s.append(dot, document.createTextNode(nm + pozn)); od.append(s);
      }
      li.append(od, el('span', 'svoz-za', kdy));
      ul.append(li);
    }
    box.append(ul);
    if (D.zdroj_url || D.zdroj) {
      const p = el('div', 'svoz-zdroj', 'Zdroj: ');
      if (D.zdroj_url) { const a = el('a', '', D.zdroj || D.zdroj_url.replace(/^https:\/\//, '')); a.href = D.zdroj_url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); }
      else p.append(D.zdroj);
      box.append(p);
    }
    $('svozBox')?.remove(); txt.after(box);
    card.style.transform = ''; card.hidden = false;
  }

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D || !D.svoz?.length) return;
      obs = new MutationObserver(() => { if (!$('cardTitle')?.textContent.startsWith(KARTA)) $('svozBox')?.remove(); });
      if ($('cardTitle')) obs.observe($('cardTitle'), { childList: true, characterData: true, subtree: true });
      const btn = el('button', 'px-btn', '🗑️'); btn.type = 'button'; btn.setAttribute('aria-label', 'Svoz odpadu');
      btn.dataset.popis = `${D.nazev}: kdy jedou popeláři.`;
      btn.addEventListener('click', () => karta(api, D));
      tick = setInterval(() => { if ($('svozBox') && !$('card')?.hidden && !document.activeElement?.classList.contains('svoz-sel')) karta(api, D); }, 300e3);
      btn.dataset.poradi = 36; api.getUiSlot('sidebar-tabs')?.appendChild(btn);
      window.izoSvozKarta = (cast) => seznam(D, cast || D.vychozi).out.map((r) => [r.dt.toISOString().slice(0, 10), r.odpady.map(([d]) => d)]);   // kontrola v konzoli
    },
    onDestroy() {
      if (obs) obs.disconnect(); if (tick) clearInterval(tick); $('svozBox')?.remove();
    },
  });
})();
