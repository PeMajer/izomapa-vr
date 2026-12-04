// Doplněk „Pověsti“: báje a pověsti z assets/doplnky/povesti.json (overlay_hook.py) přes průvodce 📜 v liště: karta jádra s jednou
// pověstí (pixelový obrázek, převyprávění, štítek, jak je doložená, zdroje), Předchozí/Další posune mapu na místo pověsti.
// Nejdřív doložené pověsti, pak předěl a báje (nedoložené nebo vymyšlené příběhy, "baje": true, nadpis „Báje o …“).
// Texty jsou z dat, vkládají se jen jako textContent.
(() => {
  const ID = 'povesti';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  let obs = null, unsub = null, sxNow = 1;
  const $ = (id) => document.getElementById(id);
  const JIST = { dolozena: 'doložená', stredni: 'částečně doložená', slaba: 'slabě doložená', baje: 'báje, nedoložená' };
  const KARTA = 'Pověsti: ', PREDEL = { predel: true };
  let titulek = '';                                     // nadpis naší karty: když jádro ukáže jinou, náš oddíl zmizí

  let G = [], ukaz = null;                               // průvodce: všechny pověsti za sebou, nejlépe doložené první; ukaz(i) z onInit
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  // shortcut: API doplňků nemá showCard, karta jádra se plní přes její prvky jako v doplňcích kopce a priroda; až jádro dostane api.showCard, přejít na něj
  function karta(i) {
    const card = $('card'), t = $('cardTitle'), txt = $('cardText'), { m, p } = G[i];
    if (!card || !t || !txt) return;
    $('cardClose')?.click();
    $('cardLinks')?.replaceChildren(); $('cardDl')?.replaceChildren();
    if ($('cardFoto')) $('cardFoto').hidden = true;
    if ($('report')) $('report').hidden = true;
    const box = el('div', 'pov-box'); box.id = 'povBox';
    const nav = el('div', 'pov-nav'), zpet = el('button', 'px-btn', '‹ Předchozí'), dal = el('button', 'px-btn', 'Další ›');
    zpet.type = dal.type = 'button'; zpet.disabled = i === 0; dal.disabled = i === G.length - 1;
    zpet.addEventListener('click', () => ukaz(i - 1)); dal.addEventListener('click', () => ukaz(i + 1));
    nav.append(zpet, el('span', 'pov-pocet', `${i + 1} / ${G.length}`), dal);
    if (G[i] === PREDEL) {                                // mezikrok: konec doložených pověstí, dál jen báje
      titulek = '📜 Konec pověstí, začínají báje'; t.textContent = titulek;
      txt.hidden = false; txt.textContent = '';
      box.append(nav, el('p', 'pov-predel', 'Tady končí pověsti, které mají pramen: lidové vyprávění, které někdo zapsal.'),
        el('p', '', 'Dál najdete jen báje. Jsou to příběhy, které spolehlivě doložené nejsou: tradují se bez pramene, nebo jsou to strašidla a motivy z vyprávění Vysočiny, které jsme k místům v mapě přiřadili sami. Berte je jako pohádky.'));
      $('povBox')?.remove(); txt.after(box);
      card.style.transform = ''; card.hidden = false;
      return;
    }
    titulek = p.jistota === 'baje' ? p.nazev : KARTA + p.nazev;
    t.textContent = titulek;
    txt.hidden = false; txt.textContent = `📍 ${m.n}`;
    if (m.l) txt.append(el('div', 'pov-lok', m.l));                   // kde to je vůči obci (hook z adres ČÚZK nebo ruční „lokalita“)
    const h = el('div', 'pov-stitek'), tag = el('span', `pov-tag ${p.jistota}`, JIST[p.jistota]); h.append(tag);
    if (p.druh) h.append(el('span', 'pov-zdroj', ' ' + p.druh));
    box.append(nav, h);
    if (p.img) { const im = el('img'); im.src = p.img; im.alt = p.nazev; box.append(im); }
    box.append(el('p', '', p.text));
    const z = el('div', 'pov-zdroj', p.jistota === 'baje' ? 'Odkud motiv: ' : 'Zdroj: ');
    for (const q of p.zdroje) { const a = el('a', '', q.text + ' ↗'); a.href = q.url; a.target = '_blank'; a.rel = 'noopener'; z.append(a); }
    if (p.zdroje.length) box.append(z);
    box.append(el('div', 'pov-zdroj pov-pozn', p.jistota === 'baje' ? 'Báje je nedoložený nebo vymyšlený příběh, ne historie ani zapsaná lidová pověst. Obrázky jsou ilustrační.'
      : 'Pověst je lidové vyprávění, ne historie. Obrázky jsou ilustrační.'));
    $('povBox')?.remove(); txt.after(box);
    card.style.transform = ''; card.hidden = false;
  }

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D?.m?.length) return;
      // jádro kartu jen přepisuje: náš oddíl zmizí, jakmile karta ukáže něco jiného
      obs = new MutationObserver(() => { if ($('cardTitle')?.textContent !== titulek) $('povBox')?.remove(); });
      if ($('cardTitle')) obs.observe($('cardTitle'), { childList: true, characterData: true, subtree: true });
      const R = ['dolozena', 'stredni', 'slaba', 'baje'];
      G = D.m.flatMap((m) => m.p.map((p) => ({ m, p }))).sort((a, b) => R.indexOf(a.p.jistota) - R.indexOf(b.p.jistota));
      const b0 = G.findIndex((g) => g.p.jistota === 'baje');
      if (b0 > 0) G.splice(b0, 0, PREDEL);                // předěl jen mezi pověstmi a bájemi
      unsub = api.onFrame((ctx, view) => { sxNow = view.sx; });   // jen měřítko pro přiblížení, nic nekreslí
      ukaz = (i) => { karta(i); if (G[i] !== PREDEL) api.panTo(G[i].m.ix, G[i].m.iy, api.getView().zoom * Math.max(1, sxNow) / sxNow); };   // aspoň 1 px mapy na px plátna
      const bajeJsou = b0 >= 0, nazev = bajeJsou ? 'Báje a pověsti' : 'Pověsti';
      const btn = el('button', 'px-btn', '📜'); btn.type = 'button'; btn.setAttribute('aria-label', `Průvodce: ${nazev}`);
      btn.dataset.popis = `${nazev}: provede tě jedním příběhem po druhém a ukáže, kde se odehrály.`;
      btn.addEventListener('click', () => ukaz(0));
      btn.dataset.poradi = 40; api.getUiSlot('sidebar-tabs')?.appendChild(btn);
    },
    onDestroy() {
      ukaz = null;
      if (unsub) unsub(); if (obs) obs.disconnect(); $('povBox')?.remove();
    },
  });
})();
