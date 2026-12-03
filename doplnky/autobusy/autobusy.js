// Doplněk „Autobusy“: tlačítko 🚌 v liště otevře kartu s nejbližšími odjezdy z vybraných zastávek (volba zastavky = části názvů,
// bez ní všechny zastávky v mapě) a se spoji, které právě jedou po mapě. Kliknutí na jedoucí spoj přiblíží mapu a pohled jede
// za vozem (jako kliknutí na autobus v mapě); spoj, který ještě nevyjel, ukáže zastávku s odjezdy. Jízdní řád bez zpoždění.
(() => {
  const ID = 'autobusy';
  const Izomapa = window.Izomapa;
  if (!Izomapa) return;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const KARTA = '🚌 ';
  let obs = null, unsub = null, sxNow = 1, tick = null;

  function hm(dt) {                                       // čas odjezdu podle pražských hodin
    const d = new Date(Date.now() + dt * 1000);
    return d.toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Prague' });
  }
  const za = (dt) => (dt < 60 ? 'teď' : dt < 3600 ? `za ${Math.round(dt / 60)} min` : `za ${Math.floor(dt / 3600)} h ${Math.round((dt % 3600) / 60)} min`);

  function karta(api, D) {
    const M = api.getMhd(), card = $('card'), t = $('cardTitle'), txt = $('cardText');
    if (!card || !t || !txt) return;
    $('cardClose')?.click();
    $('cardLinks')?.replaceChildren(); $('cardDl')?.replaceChildren();
    if ($('cardFoto')) $('cardFoto').hidden = true;
    if ($('report')) $('report').hidden = true;
    t.textContent = KARTA + D.nazev;
    txt.hidden = false;
    const box = el('div', 'bus-box'); box.id = 'busBox';
    if (!M) { txt.textContent = 'Jízdní řád se ještě načítá, zkus to za chvíli.'; $('busBox')?.remove(); txt.after(box); card.hidden = false; return; }
    txt.textContent = 'Podle jízdního řádu, bez zpoždění. Klikni na spoj a mapa pojede za autobusem.';
    const filtr = (D.zastavky || []).map((z) => z.toLowerCase());
    const stops = []; const seen = new Set();
    for (const s of M.stops) {
      const nm = M.names[s.n];
      if (seen.has(s.n) || (filtr.length && !filtr.some((f) => nm.toLowerCase().includes(f)))) continue;
      seen.add(s.n); stops.push(s);
    }
    const jede = new Map(M.active().map((a) => [a[0], a]));
    const sleduj = (i) => {                                 // přiblížit (aspoň 1 px mapy na px plátna) a jet za vozem
      const v = api.getView(); api.panTo(v.x, v.y, v.zoom * Math.max(1, sxNow) / sxNow); M.follow(i);
    };
    // 1) odjezdy ze zastávek
    for (const s of stops) {
      const dep = M.departures(s.n, D.hodin * 3600).slice(0, 8);
      const h = el('div', 'bus-zast'), nb = el('button', 'bus-link', `📍 ${M.names[s.n]}`); nb.type = 'button';
      nb.addEventListener('click', () => { const v = api.getView(); api.panTo(s.ix, s.iy, Math.max(v.zoom, 1) * Math.max(1, sxNow) / sxNow); M.showStop(s); });
      h.append(nb); box.append(h);
      if (!dep.length) { box.append(el('div', 'bus-nic', `Příští ${D.hodin} h odtud nic nejede.`)); continue; }
      const ul = el('ul', 'bus-list');
      for (const [dt, trip] of dep) {
        const i = M.tripIndex(trip), [line] = M.routes[trip[0]], li = el('li');
        const b = el('button', 'bus-row'); b.type = 'button';
        b.append(el('span', 'bus-cas', hm(dt)), el('span', 'bus-linka', line), el('span', 'bus-cil', '→ ' + M.names[trip[5]]), el('span', 'bus-za', za(dt)));
        if (jede.has(i)) { b.classList.add('jede'); b.title = 'Autobus už jede po mapě: klikni a sleduj ho'; b.addEventListener('click', () => sleduj(i)); }
        else { b.title = 'Autobus ještě nevyjel: ukáže zastávku'; b.addEventListener('click', () => { api.panTo(s.ix, s.iy, api.getView().zoom); M.showStop(s); }); }
        li.append(b); ul.append(li);
      }
      box.append(ul);
    }
    // 2) autobusy, které právě jedou po mapě
    const act = M.active().filter((a) => M.routes[M.trips[a[0]][0]][1] !== 2);
    box.append(el('div', 'bus-zast', act.length ? `Teď na mapě (${act.length})` : 'Teď po mapě žádný autobus nejede.'));
    if (act.length) {
      const ul = el('ul', 'bus-list');
      for (const [i, s_, ceka] of act) {
        const trip = M.trips[i], [line] = M.routes[trip[0]], z = trip[6]; let dalsi = '';
        for (let k = 0; k < z.length; k += 2) if (z[k + 1] >= s_) { dalsi = M.names[z[k]]; break; }
        const b = el('button', 'bus-row jede'); b.type = 'button';
        b.append(el('span', 'bus-linka', line), el('span', 'bus-cil', '→ ' + M.names[trip[5]]),
          el('span', 'bus-za', ceka ? `stojí, odjezd ${za(ceka)}` : dalsi ? `další: ${dalsi}` : ''));
        b.addEventListener('click', () => sleduj(i));
        const li = el('li'); li.append(b); ul.append(li);
      }
      box.append(ul);
    }
    $('busBox')?.remove(); txt.after(box);
    card.style.transform = ''; card.hidden = false;
  }

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D) return;
      obs = new MutationObserver(() => { if (!$('cardTitle')?.textContent.startsWith(KARTA)) $('busBox')?.remove(); });
      if ($('cardTitle')) obs.observe($('cardTitle'), { childList: true, characterData: true, subtree: true });
      unsub = api.onFrame((ctx, view) => { sxNow = view.sx; });
      const btn = el('button', 'px-btn', '🚌'); btn.type = 'button'; btn.setAttribute('aria-label', 'Odjezdy autobusů');
      btn.dataset.popis = `${D.nazev}: nejbližší odjezdy a autobusy, které právě jedou po mapě.`;
      btn.addEventListener('click', () => karta(api, D));
      // otevřená karta se jednou za 30 s obnoví (minuty do odjezdu, nové spoje na mapě)
      tick = setInterval(() => { if ($('busBox') && !$('card')?.hidden) karta(api, D); }, 30e3);
      btn.dataset.poradi = 35; api.getUiSlot('sidebar-tabs')?.appendChild(btn);
    },
    onDestroy() {
      if (unsub) unsub(); if (obs) obs.disconnect(); if (tick) clearInterval(tick); $('busBox')?.remove();
    },
  });
})();
