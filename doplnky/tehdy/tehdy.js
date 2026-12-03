// Tehdy a teď: dnešní ortofoto ČÚZK a historická ortofotomapa CENIA z 50. let pro střed pohledu, přes sebe s posuvníkem.
// Obrázky jsou obyčejné <img> z WMS GetMap (CORS není potřeba), roky snímků se doptá metadat (obě služby CORS mají).
// Okno vyplní skoro celý prohlížeč, výřez má tvar okna (kratší strana 600 m). Přiblížení kolem středu (tlačítka, kolečko,
// klávesy + −): hned zvětší stávající snímky a po chvíli stáhne ostřejší výřez.
(() => {
  const ID = 'tehdy', R = 300, ZMAX = 8;        // kratší strana ±300 m, nejvýš 8× (75 m, historické snímky mají ~0,5 m/px)
  const PXMAX = 2048;                           // nejdelší strana požadavku WMS
  const WMS_DNES = 'https://ags.cuzk.gov.cz/arcgis1/services/ORTOFOTO/MapServer/WMSServer?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=0&STYLES=&CRS=EPSG:5514&FORMAT=image/jpeg';
  const WMS_TEHDY = 'https://gis.cenia.cz/mapcache/ortofotomapa_historicka/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=orto&STYLES=&SRS=EPSG:5514&FORMAT=image/jpeg';
  const META_DNES = (lat, lon) => `https://ags.cuzk.gov.cz/arcgis/rest/services/Metadata/MapServer/12/query?geometryType=esriGeometryPoint&geometry=${lon},${lat}&inSR=4326&outFields=ROK_AKTUALIZACE,DATUM_AKTUALIZACE&returnGeometry=false&f=json`;
  const META_TEHDY = (lat, lon) => `https://gis.cenia.cz/geoserver/ortofotomapa_historicka_roky/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo&LAYERS=ortofotomapa_historicka_roky&QUERY_LAYERS=ortofotomapa_historicka_roky&STYLES=&SRS=EPSG:4326&BBOX=${lon - 0.001},${lat - 0.001},${lon + 0.001},${lat + 0.001}&WIDTH=3&HEIGHT=3&X=1&Y=1&INFO_FORMAT=application/json`;

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const fmtM = (m) => (m >= 1000 ? `${(m / 1000).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} km` : `${Math.round(m)} m`);

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const data = api.getPluginData(ID);
      if (!data?.sjtsk) return;
      const [cx, cy] = data.sjtsk;
      const sjtsk = (x, y) => {                 // svět mapy (m) -> EPSG:5514, náhrada Křováka z overlay_hook.py
        const k = x / 1000, l = y / 1000, v = [1, k, l, k * k, k * l, l * l];
        return [v.reduce((s, a, i) => s + a * cx[i], 0), v.reduce((s, a, i) => s + a * cy[i], 0)];
      };

      const btn = el('button', 'px-btn tehdy-fold', '🕰');
      btn.type = 'button'; btn.title = 'Tehdy a teď: letecký snímek z 50. let a dnes'; btn.setAttribute('aria-label', 'Tehdy a teď');
      btn.dataset.poradi = 50; api.getUiSlot('sidebar-tabs')?.appendChild(btn);

      const dlg = el('dialog', 'help tehdy-dlg', `
        <button class="px-btn close" type="button" aria-label="Zavřít">×</button>
        <h2>Tehdy a teď</h2>
        <div class="tehdy-cmp">
          <img class="tehdy-dnes" alt="Dnešní letecký snímek">
          <div class="tehdy-ori"><img class="tehdy-tehdy" alt="Letecký snímek z 50. let"></div>
          <div class="tehdy-cara" aria-hidden="true"></div>
          <span class="tehdy-rok l"></span><span class="tehdy-rok r"></span>
          <p class="tehdy-chyba" hidden></p>
          <input type="range" min="0" max="100" value="50" aria-label="Posuvník tehdy a teď">
          <div class="tehdy-zoom">
            <button class="px-btn" type="button" data-z="1" aria-label="Přiblížit">+</button>
            <span class="tehdy-z"></span>
            <button class="px-btn" type="button" data-z="-1" aria-label="Oddálit">−</button>
          </div>
        </div>
        <p class="tehdy-zdroj"><span class="tehdy-vyrez"></span> kolem středu pohledu, sever nahoře (podle souřadnic S-JTSK, o pár stupňů pootočený).
          Přiblížení: + −, kolečko myši.<br>
          Tehdy: <a href="https://micka.cenia.cz/record/basic/62208754-7a50-452b-8f4b-729ac0a80164" target="_blank" rel="noopener">Historická ortofotomapa</a> © CENIA 2010 a © GEODIS BRNO 2010, snímky VGHMÚř Dobruška © MO ČR 2009,
          <a href="https://creativecommons.org/licenses/by/4.0/deed.cs" target="_blank" rel="noopener">CC BY 4.0</a>.
          Dnes: Ortofoto ČR, <a href="https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-sitovych-sluzeb-CUZK.aspx" target="_blank" rel="noopener">ČÚZK – on-line</a>.</p>`);
      document.body.appendChild(dlg);
      const $q = (s) => dlg.querySelector(s);
      const cmp = $q('.tehdy-cmp'), range = $q('input'), chyba = $q('.tehdy-chyba'), rokL = $q('.tehdy-rok.l'), rokR = $q('.tehdy-rok.r');
      const imgs = [$q('.tehdy-dnes'), $q('.tehdy-tehdy')], zTxt = $q('.tehdy-z'), vyrez = $q('.tehdy-vyrez');
      const posun = () => cmp.style.setProperty('--p', `${range.value}%`);
      range.addEventListener('input', posun); posun();
      $q('.close').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // klik na pozadí zavře
      for (const img of imgs) {
        img.addEventListener('error', () => { chyba.hidden = false; chyba.textContent = 'Snímek se nepodařilo načíst, služba možná neodpovídá.'; });
        img.addEventListener('load', () => { img.dataset.z = img.dataset.zNovy; meritko(); });
      }

      // stav: střed v S-JTSK, přiblížení z; každý snímek si pamatuje, pro jaké z byl stažen, a do stažení ostřejšího se zvětší CSS
      let X = 0, Y = 0, z = 1, casovac = 0;
      const meritko = () => {
        for (const img of imgs) img.style.transform = `scale(${z / (+img.dataset.z || z)})`;
        zTxt.textContent = `${z.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })}×`;
        const w = cmp.clientWidth || 1, h = cmp.clientHeight || 1, s = 2 * R / z / Math.min(w, h);
        vyrez.textContent = `Výřez ${fmtM(w * s)} × ${fmtM(h * s)}`;
      };
      const stahni = () => {
        const w = cmp.clientWidth || 600, h = cmp.clientHeight || 600;
        const k = Math.min(PXMAX / Math.max(w, h), window.devicePixelRatio || 1);
        const pw = Math.round(w * k), ph = Math.round(h * k);
        const s = 2 * R / z / Math.min(w, h), hx = w * s / 2, hy = h * s / 2;          // m na CSS pixel, půlrozměry výřezu
        const bbox = [X - hx, Y - hy, X + hx, Y + hy].map((c) => c.toFixed(1)).join(',');
        chyba.hidden = true;
        imgs[0].dataset.zNovy = z; imgs[0].src = `${WMS_DNES}&BBOX=${bbox}&WIDTH=${pw}&HEIGHT=${ph}`;
        imgs[1].dataset.zNovy = z; imgs[1].src = `${WMS_TEHDY}&BBOX=${bbox}&WIDTH=${pw}&HEIGHT=${ph}`;
      };
      const zoom = (f) => {
        const nz = Math.min(ZMAX, Math.max(1, z * f));
        if (Math.abs(nz - z) < 1e-3) return;
        z = nz; meritko();
        clearTimeout(casovac); casovac = setTimeout(stahni, 350);
      };
      for (const b of dlg.querySelectorAll('.tehdy-zoom button')) b.addEventListener('click', () => zoom(b.dataset.z > 0 ? 1.5 : 1 / 1.5));
      cmp.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.002)); }, { passive: false });
      dlg.addEventListener('keydown', (e) => {
        if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(1.5); }
        else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoom(1 / 1.5); }
      });
      // roztažení dvěma prsty
      const prsty = new Map(); let pinch0 = 0, zPinch = 1;
      const vzd = () => { const [a, b] = [...prsty.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      cmp.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; prsty.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (prsty.size === 2) { pinch0 = vzd(); zPinch = z; } });
      cmp.addEventListener('pointermove', (e) => {
        if (!prsty.has(e.pointerId)) return;
        prsty.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (prsty.size === 2 && pinch0 > 0) zoom(zPinch * vzd() / pinch0 / z);
      });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) cmp.addEventListener(t, (e) => { prsty.delete(e.pointerId); if (prsty.size < 2) pinch0 = 0; });
      new ResizeObserver(() => { if (!dlg.open) return; meritko(); clearTimeout(casovac); casovac = setTimeout(stahni, 350); }).observe(cmp);

      let otevreno = 0;
      btn.addEventListener('click', async () => {
        const v = api.getView(), [x, y] = api.imgToWorld(v.x, v.y), [lat, lon] = api.worldToLatLon(x, y);
        [X, Y] = sjtsk(x, y); z = 1;
        for (const img of imgs) { img.removeAttribute('src'); img.dataset.z = 1; }
        rokL.textContent = data.rok ? String(data.rok) : '50. léta'; rokR.textContent = data.rok_dnes ? String(data.rok_dnes) : 'dnes';
        if (!dlg.open) dlg.showModal();
        meritko(); stahni();                      // až po otevření, kdy má okno rozměry
        const id = ++otevreno;
        const [m, h] = await Promise.all([getJson(META_DNES(lat, lon)), getJson(META_TEHDY(lat, lon))]);
        if (id !== otevreno) return;              // mezitím otevřeno jinde
        const rokH = h?.features?.[0]?.properties?.rok, a = m?.features?.[0]?.attributes;
        if (rokH) rokL.textContent = String(rokH);
        if (a?.ROK_AKTUALIZACE) rokR.textContent = String(a.ROK_AKTUALIZACE).trim();
        if (a?.DATUM_AKTUALIZACE) rokR.title = `snímkováno ${new Date(a.DATUM_AKTUALIZACE).toLocaleDateString('cs-CZ')}`;
      });
    },
  });
})();
