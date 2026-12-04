// Doplněk „Letadla“: tlačítko ✈️ v liště otevře kartu se skutečnými letadly, která jsou právě nad mapou a v jejím okolí
// (polohy z ADS-B, jádro 87-letadla.js je obnovuje po 20 s). Kliknutí na let nad mapou přiblíží mapu a pohled letí za letadlem
// (jako kliknutí na letadlo v mapě); letadlo v okolí jen ukáže vzdálenost a směr. Karta se obnovuje každé 3 s.
(() => {
  const ID = 'letadla';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const KARTA = '✈️ ';
  const SMER = ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'];
  let obs = null, unsub = null, sxNow = 1, tick = null, podpis = '', start = 0;

  const km = (m) => (m < 1000 ? `${Math.round(m / 100) * 100} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`);
  const smer = (t) => SMER[Math.round(((t % 360) + 360) % 360 / 45) % 8];

  function karta(api, D, otevrit) {
    const card = $('card'), t = $('cardTitle'), txt = $('cardText');
    if (!card || !t || !txt) return;
    if (otevrit) {
      $('cardClose')?.click();
      $('cardLinks')?.replaceChildren(); $('cardDl')?.replaceChildren();
      if ($('cardFoto')) $('cardFoto').hidden = true;
      if ($('report')) $('report').hidden = true;
      t.textContent = KARTA + D.nazev;
    }
    txt.hidden = false;
    const P = api.getPlanes(), box = el('div', 'let-box'); box.id = 'letBox';
    if (!P && performance.now() - start < 25e3) {
      txt.textContent = 'Načítám letadla…';
    } else if (!P) {
      txt.textContent = 'Letadla se načítají jen na zveřejněné mapě (prostředník api/flights na Cloudflare), v tomhle náhledu nejsou.';
    } else {
      txt.textContent = 'Skutečné polohy z ADS-B (adsb.lol), obnova po 20 s. Výška v mapě je kvůli čitelnosti zmenšená. Na let nad mapou klikni a pohled poletí za ním.';
      const [x0, y0, x1, y1] = D.mapa, sled = P.following();
      const L = P.list().map((p) => ({ ...p, d: Math.hypot(p.x, p.y), nad: p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 }))
        .sort((a, b) => b.nad - a.nad || a.d - b.d);
      const sekce = (nadpis, arr, prazdne) => {
        box.append(el('div', 'let-sek', arr.length ? `${nadpis} (${arr.length})` : prazdne));
        if (!arr.length) return;
        const ul = el('ul', 'let-list');
        for (const p of arr) {
          const b = el('button', 'let-row' + (p.nad ? ' nad' : '') + (p.id === sled ? ' sleduji' : '')); b.type = 'button';
          b.append(el('span', 'let-znak', p.callsign || '?'), el('span', 'let-typ', p.name || p.model || (p.cat === 'jet' ? 'dopravní letadlo' : 'malé letadlo')),
            el('span', 'let-info', `${Math.round(p.alt / 100) * 100} m · ${Math.round(p.speed * 3.6)} km/h · letí na ${smer(p.track)}${p.nad ? '' : ` · ${km(p.d)} ${smer(Math.atan2(p.x, p.y) * 180 / Math.PI)} od středu`}`));
          if (!p.nad) { b.disabled = true; b.title = 'Letadlo je mimo mapu: až nad ni vletí, půjde sledovat'; }
          else b.title = p.id === sled ? 'Pohled letí za tímto letadlem' : 'Klikni a pohled poletí za letadlem';
          if (p.nad) b.addEventListener('click', () => {
            const v = api.getView(), z = sxNow < 0.5 ? v.zoom * 0.5 / sxNow : v.zoom;   // přiblížit tak, aby byl vidět štítek letu
            api.panTo(v.x, v.y, z); P.follow(p.id);
          });
          const li = el('li'); li.append(b); ul.append(li);
        }
        box.append(ul);
      };
      const nad = L.filter((p) => p.nad), okoli = L.filter((p) => !p.nad);
      sekce('Teď nad mapou', nad, 'Teď nad mapou žádné letadlo neletí.');
      if (okoli.length) sekce('V okolí', okoli, '');
      if (!L.length) box.append(el('div', 'let-nic', 'V okolí taky nic. Nad menším místem letadlo proletí jen občas, zkus to za chvíli.'));
    }
    const novy = txt.textContent + box.textContent;
    if (!otevrit && novy === podpis) return;   // beze změny: nepřekreslovat (nehýbe se pod kurzorem)
    podpis = novy;
    $('letBox')?.remove(); txt.after(box);
    if (otevrit) { card.style.transform = ''; card.hidden = false; }
  }

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D) return;
      start = performance.now();
      obs = new MutationObserver(() => { if (!$('cardTitle')?.textContent.startsWith(KARTA)) $('letBox')?.remove(); });
      if ($('cardTitle')) obs.observe($('cardTitle'), { childList: true, characterData: true, subtree: true });
      unsub = api.onFrame((ctx, view) => { sxNow = view.sx; });
      const btn = el('button', 'px-btn', '✈️'); btn.type = 'button'; btn.setAttribute('aria-label', 'Letadla nad mapou');
      btn.dataset.popis = `${D.nazev}: skutečná letadla nad mapou a v okolí, kliknutím je sleduješ.`;
      btn.addEventListener('click', () => karta(api, D, true));
      tick = setInterval(() => { if ($('letBox') && !$('card')?.hidden) karta(api, D, false); }, 3e3);
      btn.dataset.poradi = 36; api.getUiSlot('sidebar-tabs')?.appendChild(btn);
    },
    onDestroy() {
      if (unsub) unsub(); if (obs) obs.disconnect(); if (tick) clearInterval(tick); $('letBox')?.remove();
    },
  });
})();
