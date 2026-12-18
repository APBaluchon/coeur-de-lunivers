import { FIXED_DT } from '../data/constants.js?v=112';
import { ITEMS } from '../data/items.js?v=112';
import { State } from '../core/state.js?v=112';
import { getActivePlanet, getGlobalHubCount } from '../core/planets.js?v=112';
import { summarizeProdStats } from '../sim/prodStats.js?v=112';
import { computeTheoreticalRates } from '../sim/metrics.js?v=112';
import { getSpaceRouteSummaries } from '../sim/spaceLogistics.js?v=112';
import { morphInnerHtml } from './domMorph.js?v=112';
import { renderItemIcon } from './itemIcon.js?v=112';

const StatsUI = {
  scope: 'planet', // 'planet' | 'global' | 'routes'
  search: '',
  sort: 'activity' // 'activity' | 'prod' | 'cons' | 'deficit'
};

function renderSparkline(sparkProd, sparkCons) {
  const maxV = Math.max(1, ...sparkProd, ...sparkCons);
  return `<div class="spark-wrap" title="Historique 60s (vert = prod., orange = conso.)">${sparkProd.map((pv, i) => {
    const cv = sparkCons[i] || 0;
    const ph = Math.round((pv / maxV) * 22);
    const ch = Math.round((cv / maxV) * 22);
    return `<div class="spark-col">
      <span class="spark-bar prod" style="height:${ph}px"></span>
      <span class="spark-bar cons" style="height:${ch}px"></span>
    </div>`;
  }).join('')}</div>`;
}

function renderRoutesTab(kpiEl, bodyEl) {
  let routes = getSpaceRouteSummaries();
  const q = StatsUI.search.trim().toLowerCase();
  if (q) {
    routes = routes.filter(r => {
      const it = ITEMS[r.item];
      return r.fromName.toLowerCase().includes(q)
        || r.toName.toLowerCase().includes(q)
        || (it && (it.name.toLowerCase().includes(q) || it.sym.toLowerCase().includes(q)));
    });
  }

  const activeFlights = (State.spaceFlights || []).length;
  const totalRate = routes.reduce((acc, r) => acc + r.avgPerMin, 0);
  const totalDelivered = routes.reduce((acc, r) => acc + r.totalDelivered, 0);
  const scopeLabel = s => s === 'universe' ? 'Univers' : s === 'galaxy' ? 'Galaxie' : 'Système';

  if (kpiEl) {
    morphInnerHtml(kpiEl, `
      <div class="stats-kpi"><span>Cargos en vol</span><b style="color:#7cd2f5">${activeFlights}</b></div>
      <div class="stats-kpi"><span>Routes suivies</span><b>${routes.length}</b></div>
      <div class="stats-kpi"><span>Débit orbital cumulé</span><b style="color:var(--ok)">${totalRate} /min</b></div>
      <div class="stats-kpi"><span>Total acheminé</span><b>${totalDelivered} items</b></div>
    `);
  }

  if (!routes.length) {
    morphInnerHtml(bodyEl, `<div class="stats-empty">
      Aucune route cargo enregistrée pour le moment.<br/>
      <span style="color:var(--text-2)">Pose un Relais Orbital (8 MW), charge des Cargos Orbitaux (Cgo) + du carburant (H₂ / Carb / Iso) et envoie ton premier lot !</span>
    </div>`);
    return;
  }

  morphInnerHtml(bodyEl, `<table class="stats-table">
    <thead>
      <tr>
        <th>Route (Origine → Destination)</th>
        <th>Ressource</th>
        <th>En vol</th>
        <th>Trajet (aller / A-R)</th>
        <th>Débit (2 min)</th>
        <th>Total livré</th>
        <th>Carburant (règle · consommé)</th>
      </tr>
    </thead>
    <tbody>
      ${routes.map(r => {
        const it = ITEMS[r.item] || { name: r.item, sym: r.item, color: '#666' };
        return `<tr>
          <td>
            <b>${r.fromName}</b> <span style="color:var(--text-2)">→</span> <b>${r.toName}</b>
            <span class="tn-sym" style="margin-left:6px;font-size:9.5px;">${scopeLabel(r.scope)}</span>
          </td>
          <td><span class="item-inline" data-item-tip="${r.itemId}">${renderItemIcon(r.itemId, 18)}<span>${it.name}</span></span></td>
          <td style="font-family:var(--font-mono);color:${r.activeFlights > 0 ? '#7cd2f5' : 'var(--text-2)'};font-weight:700;">
            ${r.activeFlights} cargo${r.activeFlights > 1 ? 's' : ''}${r.inTransitQty > 0 ? ` (${r.inTransitQty})` : ''}
          </td>
          <td style="font-family:var(--font-mono);color:var(--text-1);">${r.oneWaySec}s / ${r.roundTripSec}s</td>
          <td style="font-family:var(--font-mono);color:${r.avgPerMin > 0 ? 'var(--ok)' : 'var(--text-2)'};font-weight:700;">${r.avgPerMin} /min</td>
          <td style="font-family:var(--font-mono);color:var(--text-0);">${r.totalDelivered} <span style="color:var(--text-2);font-size:10.5px;">(${r.tripsCompleted} vols)</span></td>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-1);">
            <span style="color:var(--warn)">${r.fuelRuleText}</span><br/>
            <span style="color:var(--text-2)">Total : ${r.fuelSpentText}</span>
          </td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`);
}

export function renderStatsModal() {
  const modal = document.getElementById('modal-stats');
  if (!modal || !modal.classList.contains('open')) return;

  const activePlanet = getActivePlanet();
  const multiPlanet = State.planets.size > 1;
  const showRoutes = Boolean(State.unlockedTech.j2) || Object.keys(State.spaceRouteStats || {}).length > 0;
  if (!multiPlanet && StatsUI.scope === 'global') StatsUI.scope = 'planet';
  if (!showRoutes && StatsUI.scope === 'routes') StatsUI.scope = 'planet';

  const btnPlanet = document.getElementById('tab-stats-planet');
  const btnGlobal = document.getElementById('tab-stats-global');
  const btnRoutes = document.getElementById('tab-stats-routes');
  const sortSel = document.getElementById('stats-sort');
  if (btnPlanet) {
    btnPlanet.textContent = `Planète : ${activePlanet?.name || 'Active'}`;
    btnPlanet.classList.toggle('active', StatsUI.scope === 'planet');
  }
  if (btnGlobal) {
    btnGlobal.style.display = multiPlanet ? '' : 'none';
    btnGlobal.classList.toggle('active', StatsUI.scope === 'global');
  }
  if (btnRoutes) {
    const fl = (State.spaceFlights || []).length;
    btnRoutes.style.display = showRoutes ? '' : 'none';
    btnRoutes.textContent = fl > 0 ? `Routes Spatiales (${fl})` : 'Routes Spatiales';
    btnRoutes.classList.toggle('active', StatsUI.scope === 'routes');
  }
  if (sortSel) sortSel.style.display = StatsUI.scope === 'routes' ? 'none' : '';

  const kpiEl = document.getElementById('stats-kpis');
  const bodyEl = document.getElementById('stats-body');
  if (!bodyEl) return;

  if (StatsUI.scope === 'routes') {
    renderRoutesTab(kpiEl, bodyEl);
    return;
  }

  const planetsList = StatsUI.scope === 'global'
    ? Array.from(State.planets.values())
    : (activePlanet ? [activePlanet] : []);
  const statsList = planetsList.map(p => p.prodStats).filter(Boolean);

  const simSec = State.tick * FIXED_DT;
  const liveRows = summarizeProdStats(statsList, simSec);
  const theo = computeTheoreticalRates(planetsList, StatsUI.scope === 'global');

  // Merge live 60s rows with theoretical 100%-uptime rates (so starved/idle machines still appear!)
  const byItem = new Map();
  for (const r of liveRows) byItem.set(r.itemId, r);
  const allItems = new Set([...byItem.keys(), ...theo.prod.keys(), ...theo.cons.keys()]);
  let rows = [];
  for (const itemId of allItems) {
    const live = byItem.get(itemId);
    const prodPerMin = live ? live.prodPerMin : 0;
    const consPerMin = live ? live.consPerMin : 0;
    const theoProd = theo.prod.get(itemId) || 0;
    const theoCons = theo.cons.get(itemId) || 0;
    if (prodPerMin === 0 && consPerMin === 0 && theoProd === 0 && theoCons === 0) continue;
    rows.push({
      itemId,
      prodPerMin,
      consPerMin,
      netPerMin: prodPerMin - consPerMin,
      theoProd,
      theoCons,
      theoNet: theoProd - theoCons,
      sparkProd: live ? live.sparkProd : new Array(12).fill(0),
      sparkCons: live ? live.sparkCons : new Array(12).fill(0)
    });
  }

  const q = StatsUI.search.trim().toLowerCase();
  if (q) {
    rows = rows.filter(r => {
      const it = ITEMS[r.itemId];
      if (!it) return false;
      return it.name.toLowerCase().includes(q) || it.sym.toLowerCase().includes(q);
    });
  }

  if (StatsUI.sort === 'prod') rows.sort((a, b) => (b.prodPerMin - a.prodPerMin) || (b.theoProd - a.theoProd));
  else if (StatsUI.sort === 'cons') rows.sort((a, b) => (b.consPerMin - a.consPerMin) || (b.theoCons - a.theoCons));
  else if (StatsUI.sort === 'deficit') rows.sort((a, b) => Math.min(a.theoNet, a.netPerMin) - Math.min(b.theoNet, b.netPerMin));
  else rows.sort((a, b) => (b.prodPerMin + b.consPerMin + b.theoProd + b.theoCons) - (a.prodPerMin + a.consPerMin + a.theoProd + a.theoCons));

  const totalProd = rows.reduce((acc, r) => acc + r.prodPerMin, 0);
  const totalCons = rows.reduce((acc, r) => acc + r.consPerMin, 0);
  const totalTheoProd = rows.reduce((acc, r) => acc + r.theoProd, 0);
  const totalTheoCons = rows.reduce((acc, r) => acc + r.theoCons, 0);
  const deficitCount = rows.filter(r => r.netPerMin < 0).length;
  const theoDeficitCount = rows.filter(r => r.theoNet < 0).length;

  if (kpiEl) {
    const accTxt = State.accCapMJ > 0
      ? `${Math.round(State.accStoredMJ)} / ${Math.round(State.accCapMJ)} MJ`
      : 'Aucun';
    morphInnerHtml(kpiEl, `
      <div class="stats-kpi"><span>Production (réelle / théo.)</span><b style="color:var(--ok)">+${totalProd} <span style="font-size:11px;opacity:.72;">/ +${totalTheoProd}</span> /min</b></div>
      <div class="stats-kpi"><span>Conso. (réelle / théo.)</span><b style="color:var(--warn)">-${totalCons} <span style="font-size:11px;opacity:.72;">/ -${totalTheoCons}</span> /min</b></div>
      <div class="stats-kpi"><span>Déficits (réel / théo.)</span><b style="color:${theoDeficitCount > 0 || deficitCount > 0 ? 'var(--crit)' : 'var(--ok)'}">${deficitCount} / ${theoDeficitCount}</b></div>
      <div class="stats-kpi"><span>Énergie · Stockage</span><b>${State.powerGen.toFixed(1)}/${State.powerDemand.toFixed(1)} MW · ${accTxt}</b></div>
    `);
  }

  if (!rows.length) {
    morphInnerHtml(bodyEl, `<div class="stats-empty">
      Aucune production ni consommation enregistrée ou planifiée.<br/>
      <span style="color:var(--text-2)">Pose des foreuses, fonderies ou assembleurs pour voir les débits réels et théoriques !</span>
    </div>`);
    return;
  }

  const hub = activePlanet?.entities.get(activePlanet.hubId);
  const html = `<table class="stats-table">
    <thead>
      <tr>
        <th>Ressource</th>
        <th>Production <span style="font-weight:400;opacity:.65;">(théo.)</span></th>
        <th>Consommation <span style="font-weight:400;opacity:.65;">(théo.)</span></th>
        <th>Bilan net <span style="font-weight:400;opacity:.65;">(théo.)</span></th>
        <th>Courbe 60s</th>
        <th>Stock Hub</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(r => {
        const it = ITEMS[r.itemId] || { name: r.itemId, sym: r.itemId, color: '#666' };
        const netCol = r.netPerMin > 0 ? 'var(--ok)' : r.netPerMin < 0 ? 'var(--crit)' : 'var(--text-1)';
        const netSign = r.netPerMin > 0 ? '+' : '';
        const theoCol = r.theoNet > 0 ? 'var(--ok)' : r.theoNet < 0 ? 'var(--crit)' : 'var(--text-2)';
        const theoSign = r.theoNet > 0 ? '+' : '';
        const prodStarved = r.theoProd > 0 && r.prodPerMin < r.theoProd * 0.65;
        const consStarved = r.theoCons > 0 && r.consPerMin < r.theoCons * 0.65;
        const stock = StatsUI.scope === 'global'
          ? getGlobalHubCount(r.itemId)
          : (hub?.inv[r.itemId] || 0);
        return `<tr>
          <td><span class="item-inline" data-item-tip="${r.itemId}">${renderItemIcon(r.itemId, 18)}<b>${it.name}</b></span></td>
          <td style="font-family:var(--font-mono);">
            <div style="color:var(--ok);font-weight:700;">+${r.prodPerMin} /min</div>
            <div style="font-size:10.5px;color:${prodStarved ? 'var(--warn)' : 'var(--text-2)'};">théo. +${r.theoProd}</div>
          </td>
          <td style="font-family:var(--font-mono);">
            <div style="color:${r.consPerMin > 0 ? 'var(--warn)' : 'var(--text-2)'};">-${r.consPerMin} /min</div>
            <div style="font-size:10.5px;color:${consStarved ? '#f2a65a' : 'var(--text-2)'};">théo. -${r.theoCons}</div>
          </td>
          <td style="font-family:var(--font-mono);">
            <div style="color:${netCol};font-weight:700;">${netSign}${r.netPerMin} /min</div>
            <div style="font-size:10.5px;color:${theoCol};font-weight:${r.theoNet < 0 ? '700' : '400'};">théo. ${theoSign}${r.theoNet}</div>
          </td>
          <td>${renderSparkline(r.sparkProd, r.sparkCons)}</td>
          <td style="font-family:var(--font-mono);color:var(--text-0);">${stock}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;

  morphInnerHtml(bodyEl, html);
}

export function openStatsRoutesTab() {
  StatsUI.scope = 'routes';
  renderStatsModal();
}

export function initStatsModal() {
  const btnPlanet = document.getElementById('tab-stats-planet');
  const btnGlobal = document.getElementById('tab-stats-global');
  const btnRoutes = document.getElementById('tab-stats-routes');
  if (btnPlanet) btnPlanet.onclick = () => { StatsUI.scope = 'planet'; renderStatsModal(); };
  if (btnGlobal) btnGlobal.onclick = () => { StatsUI.scope = 'global'; renderStatsModal(); };
  if (btnRoutes) btnRoutes.onclick = () => { StatsUI.scope = 'routes'; renderStatsModal(); };

  const search = document.getElementById('stats-search');
  if (search) {
    search.oninput = e => {
      StatsUI.search = e.target.value || '';
      renderStatsModal();
    };
  }

  const sortSel = document.getElementById('stats-sort');
  if (sortSel) {
    sortSel.onchange = e => {
      StatsUI.sort = e.target.value || 'activity';
      renderStatsModal();
    };
  }
}
