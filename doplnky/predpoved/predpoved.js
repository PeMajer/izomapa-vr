// Předpověď počasí: tlačítko v liště (ikona a teplota teď) a okno s počasím teď, dalšími 18 h po 3 h, 5 dny a na
// požádání dalšími 11 (Open-Meteo, bez klíče, s CORS, takže bez prostředníka). Obnova po 15 min, jen když je stránka vidět.
// Volitelně řádek vlastní meteostanice (stanice.api): stahuje se jen při otevření okna a drží 15 min v localStorage
// (sdílené mezi záložkami, i po chybě), aby stanice na bezplatném tarifu nedostávala zbytečné dotazy.
(() => {
  const ID = 'predpoved';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // kód počasí WMO → [ikona ve dne, v noci, popis]
  const WMO = (c) => c <= 0 ? ['☀️', '🌙', 'jasno'] : c <= 2 ? ['🌤️', '☁️', 'polojasno'] : c === 3 ? ['☁️', '☁️', 'zataženo']
    : c <= 48 ? ['🌫️', '🌫️', 'mlha'] : c <= 57 ? ['🌦️', '🌧️', 'mrholení'] : c <= 67 ? ['🌧️', '🌧️', 'déšť']
    : c <= 77 ? ['🌨️', '🌨️', 'sněžení'] : c <= 82 ? ['🌦️', '🌧️', 'přeháňky'] : c <= 86 ? ['🌨️', '🌨️', 'sněhové přeháňky'] : ['⛈️', '⛈️', 'bouřka'];
  const ik = (c, den = 1) => WMO(c)[den ? 0 : 1];
  const st = (t) => `${Math.round(t) === 0 ? 0 : Math.round(t)}°`;
  const DEN = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' });
  let timer = null, btn = null, dlg = null;

  Izomapa.registerPlugin(ID, {
    onInit(api) {
      const D = api.getPluginData(ID);
      if (!D) return;
      const nazev = D.nazev || `u ${document.querySelector('h1')?.textContent.replace(/^Izometrick\S+\s*/, '') || 'mapy'}`;
      btn = el('button', 'px-btn pred-btn'); btn.type = 'button'; btn.title = 'Předpověď počasí: teď, po 3 hodinách a na 16 dní'; btn.setAttribute('aria-label', 'Předpověď počasí');
      btn.hidden = true;
      dlg = el('dialog', 'help pred-dlg'); dlg.setAttribute('aria-labelledby', 'predTitle');
      const zavri = el('button', 'px-btn close', '×'); zavri.type = 'button'; zavri.setAttribute('aria-label', 'Zavřít'); zavri.addEventListener('click', () => dlg.close());
      const h = el('h2', '', `Počasí ${nazev}`); h.id = 'predTitle';
      const obsah = el('div');
      dlg.append(zavri, h, obsah);
      const zdroj = el('p', 'muted', 'Předpověď: '); const a = el('a', '', 'Open-Meteo'); a.href = 'https://open-meteo.com/'; a.target = '_blank'; a.rel = 'noopener';
      zdroj.append(a, ' (CC BY 4.0).');
      if (D.stanice) zdroj.append(` Měření: ${D.stanice.nazev}.`);
      dlg.append(zdroj);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      const S = D.stanice, radekSt = el('div', 'pred-st');
      const KLIC = 'izo-stanice:' + (S?.api || ''), TTL = 15 * 60e3;
      const hm = (ts) => new Date(ts).toLocaleTimeString('cs-CZ', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Prague' });
      const cis = (v, n = 1) => (v == null || !Number.isFinite(+v) ? null : (+v).toFixed(n).replace('.', ','));
      const SMER = ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'];
      function kresliSt(m) {                                  // m = odpověď /api/latest, nebo null po chybě
        const hl = el('div', 'pred-st-hl'); hl.append(el('b', '', S.nazev));
        if (!m || !Number.isFinite(+m.temp_c)) { hl.append(el('span', 'muted', ' · teď neodpovídá')); radekSt.replaceChildren(hl); }
        else {
          let x = {}; try { x = JSON.parse(m.extra || '{}'); } catch { /* bez doplňkových hodnot */ }
          const stare = Date.now() - m.ts > 30 * 60e3;
          hl.append(el('span', 'muted', stare ? ` · poslední měření ${new Date(m.ts).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ` · změřeno ${hm(m.ts)}`));
          const t = el('div', 'pred-st-t' + (stare ? ' stare' : ''));
          t.append(el('span', 'pred-st-teplota', `${cis(m.temp_c)} °C`));
          const pol = [];
          if (cis(x.feels_c) && Math.abs(x.feels_c - m.temp_c) >= 0.5) pol.push(`pocitově ${cis(x.feels_c)} °C`);
          if (m.humidity != null) pol.push(`vlhkost ${Math.round(m.humidity)} %`);
          if (cis(m.wind_ms)) pol.push(`vítr ${cis(m.wind_ms)} m/s${m.wind_dir != null ? ' ' + SMER[Math.round(m.wind_dir / 45) % 8] : ''}${cis(m.gust_ms) && m.gust_ms > m.wind_ms ? `, nárazy ${cis(m.gust_ms)}` : ''}`);
          if (m.pressure_hpa != null) pol.push(`tlak ${Math.round(m.pressure_hpa)} hPa`);
          if (cis(m.rain_day_mm)) pol.push(`srážky dnes ${cis(m.rain_day_mm)} mm`);
          t.append(el('span', 'muted', pol.join(' · ')));
          radekSt.replaceChildren(hl, t);
        }
        if (S.web) {
          const a2 = el('a', 'pred-st-web', `Více dat na ${S.web.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')} ↗`);
          a2.href = S.web; a2.target = '_blank'; a2.rel = 'noopener'; radekSt.append(a2);
        }
      }
      function nactiSt() {
        if (!S) return;
        let c = null; try { c = JSON.parse(localStorage.getItem(KLIC) || 'null'); } catch { /* bez úložiště */ }
        if (c && Date.now() - c.t < TTL) { kresliSt(c.m); return; }
        radekSt.replaceChildren(el('span', 'muted', `${S.nazev}: načítám…`));
        const ulož = (m) => { try { localStorage.setItem(KLIC, JSON.stringify({ t: Date.now(), m })); } catch { /* plné úložiště */ } kresliSt(m); };
        fetch(S.api, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then(ulož, () => ulož(null));
      }
      btn.addEventListener('click', () => { dlg.showModal(); nactiSt(); });
      document.body.append(dlg); btn.dataset.poradi = 10; api.getUiSlot('sidebar-tabs')?.appendChild(btn);

      const url = `https://api.open-meteo.com/v1/forecast?latitude=${D.lat}&longitude=${D.lon}&timezone=Europe%2FPrague&forecast_days=16&wind_speed_unit=ms`
        + '&current=temperature_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code,precipitation_probability,is_day'
        + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum';
      let vse = false, data = null;
      function kresli() {
        const { current: c, hourly: H, daily: d } = data;
        btn.replaceChildren(el('span', 'pred-ik', ik(c.weather_code, c.is_day)), el('span', 'pred-t', `${Math.round(c.temperature_2m)} °C`));
        btn.hidden = false;
        const i0 = Math.max(0, H.time.indexOf(c.time.slice(0, 14) + '00'));
        const top = el('div', 'pred-ted');
        const t = el('div');
        t.append(el('b', '', WMO(c.weather_code)[2]), el('div', 'muted', `vítr ${c.wind_speed_10m.toFixed(1).replace('.', ',')} m/s · srážky ${H.precipitation_probability[i0] ?? 0} %`),
          el('div', 'muted', `dnes ${st(d.temperature_2m_min[0])} až ${st(d.temperature_2m_max[0])}`));
        top.append(el('span', 'pred-velka', ik(c.weather_code, c.is_day)), el('span', 'pred-teplota', `${Math.round(c.temperature_2m)} °C`), t);
        const hod = el('div', 'pred-hod');
        for (let k = 1; k <= 6; k++) {                      // dalších 18 h po 3 h od nejbližší celé třetí hodiny
          const i = i0 + 3 * k - (Number(c.time.slice(11, 13)) % 3);
          if (i >= H.time.length) break;
          const b = el('div', 'pred-box');
          b.append(el('div', 'muted', H.time[i].slice(11, 16)), el('div', 'pred-ik', ik(H.weather_code[i], H.is_day[i])), el('b', '', st(H.temperature_2m[i])), el('div', 'pred-pct', `${H.precipitation_probability[i] ?? 0} %`));
          hod.append(b);
        }
        const tab = el('table', 'pred-dny'), hl = el('tr');
        hl.append(el('th', '', 'Den'), el('th'), el('th', 'r', 'Noc / den'), el('th', 'r pred-pct', 'Srážky')); tab.append(hl);
        d.time.slice(0, vse ? 16 : 5).forEach((den, i) => {
          const r = el('tr'), mm = d.precipitation_sum[i];
          r.append(el('td', '', i === 0 ? 'Dnes' : DEN.format(new Date(den + 'T12:00:00'))), el('td', '', ik(d.weather_code[i])),
            el('td', 'r', `${st(d.temperature_2m_min[i])} / ${st(d.temperature_2m_max[i])}`), el('td', 'r pred-pct', mm >= 0.1 ? `${mm.toFixed(1).replace('.', ',')} mm` : ''));
          tab.append(r);
        });
        obsah.replaceChildren(top, ...(S ? [radekSt] : []), hod, tab);
        if (!vse && d.time.length > 5) {
          const dal = el('button', 'px-btn pred-dal', `Dalších ${d.time.length - 5} dní`); dal.type = 'button';
          dal.addEventListener('click', () => { vse = true; kresli(); });
          obsah.append(dal);
        }
      }
      const nacti = () => {
        if (document.hidden) return;
        fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j) => { data = j; kresli(); }).catch(() => {});   // výpadek: tlačítko zůstane, jak bylo
      };
      nacti(); timer = setInterval(nacti, 15 * 60e3);
    },
    onDestroy() { clearInterval(timer); btn?.remove(); dlg?.remove(); },
  });
})();
