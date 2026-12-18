import { ITEMS } from '../data/items.js?v=121';
import { BUILDINGS } from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { TECH_TREE, TECH_ROUTES, TECH_ERAS, TECH_ROUTE_MAP, applyTechNode } from '../data/techTree.js?v=121';
import { getTechUnlockEntries } from '../data/techUnlockInfo.js?v=121';
import { UPGRADE_RAILS, INFINITE_UPGRADES, getInfiniteUpgradeCost } from '../data/upgrades.js?v=121';
import { ACHIEVEMENTS } from '../data/achievements.js?v=121';
import { PTABLE_CELLS, isPtCellUnlocked } from '../data/periodicTable.js?v=121';
import { State } from '../core/state.js?v=121';
import { getGlobalHubCount, spendGlobal, getMilestoneScopeLabel } from '../core/planets.js?v=121';
import { Sim } from '../sim/simulation.js?v=121';
import { techStatus, renderDock, toast } from './hud.js?v=121';
import { renderCodex } from './codex.js?v=121';
import { renderTutorialsView, triggerTutorial } from './tutorials.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';
import { renderItemIcon } from './itemIcon.js?v=121';

const TechCam = { x: 25, y: -330, zoom: 0.68, drag: false, lx: 0, ly: 0 };
let activeTechRoute = 'all';

const TECH_STAGE_W = 5600;
const TECH_STAGE_H = 1960;

function getTechRouteId(t) {
  return t.route || 'main';
}

function getTechRoute(t) {
  return TECH_ROUTE_MAP[getTechRouteId(t)] || TECH_ROUTE_MAP.main;
}

export function techNodePos(t) {
  const laneOffset = t.row < 0 ? -40 : (t.row >= 5 ? 55 : 0);
  return {
    x: 60 + t.col * 255,
    y: 520 + t.row * 195 + laneOffset
  };
}

function centerTechCamOnBox(minX, minY, maxX, maxY, maxZoom = 0.82) {
  const vp = document.getElementById('tech-viewport');
  if (!vp) return;
  const vw = vp.clientWidth || 900;
  const vh = vp.clientHeight || 680;
  const topPad = 92;
  const pad = 44;
  const bw = Math.max(260, maxX - minX);
  const bh = Math.max(180, maxY - minY);
  const z = Math.max(0.32, Math.min(maxZoom, (vw - pad * 2) / bw, (vh - topPad - pad) / bh));
  TechCam.zoom = z;
  TechCam.x = Math.round((vw - bw * z) / 2 - minX * z);
  TechCam.y = Math.round(topPad + (vh - topPad - bh * z) / 2 - minY * z);
  applyTechTransform();
}

function focusTechNode(techId) {
  const t = TECH_TREE.find(x => x.id === techId);
  if (!t) return;
  const p = techNodePos(t);
  const w = t.gate ? 224 : 204;
  centerTechCamOnBox(p.x - 160, p.y - 110, p.x + w + 160, p.y + 210, 0.85);
}

function focusTechRoute(routeId) {
  activeTechRoute = routeId;
  if (routeId === 'all') {
    renderTechTree();
    return;
  }
  const nodes = TECH_TREE.filter(t => getTechRouteId(t) === routeId);
  if (nodes.length) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      const p = techNodePos(n);
      const w = n.gate ? 224 : 204;
      minX = Math.min(minX, p.x - 24);
      minY = Math.min(minY, p.y - 44);
      maxX = Math.max(maxX, p.x + w + 24);
      maxY = Math.max(maxY, p.y + 150);
    }
    centerTechCamOnBox(minX, minY, maxX, maxY, 0.82);
  }
  renderTechTree();
}

function fitTechTreeOverview() {
  activeTechRoute = 'all';
  centerTechCamOnBox(30, 30, 5200, 1900, 0.48);
  renderTechTree();
}

function focusNextMainTech() {
  const next = TECH_TREE.find(t => !t.optional && !State.unlockedTech[t.id] && t.prereqs.every(p => State.unlockedTech[p]))
    || TECH_TREE.find(t => !State.unlockedTech[t.id] && t.prereqs.every(p => State.unlockedTech[p]))
    || TECH_TREE[0];
  if (next) {
    activeTechRoute = 'all';
    State.selectedTechId = next.id;
    focusTechNode(next.id);
    renderTechTree();
  }
}

let onHudRefresh = null;

export function applyTechTransform() {
  document.getElementById('tech-stage').style.transform =
    `translate(${TechCam.x}px, ${TechCam.y}px) scale(${TechCam.zoom})`;
}

export function switchTechTab(tab) {
  document.getElementById('tab-tree').classList.toggle('active', tab === 'tree');
  document.getElementById('tab-upgrades').classList.toggle('active', tab === 'upgrades');
  document.getElementById('tab-ptable').classList.toggle('active', tab === 'ptable');
  document.getElementById('tab-codex').classList.toggle('active', tab === 'codex');
  document.getElementById('tab-tutorials').classList.toggle('active', tab === 'tutorials');
  document.getElementById('tab-achievements')?.classList.toggle('active', tab === 'achievements');
  document.getElementById('tech-viewport').style.display = tab === 'tree' ? 'block' : 'none';
  document.getElementById('tech-detail').style.display = tab === 'tree' ? 'flex' : 'none';
  document.getElementById('upgrades-view').style.display = tab === 'upgrades' ? 'flex' : 'none';
  document.getElementById('ptable-view').style.display = tab === 'ptable' ? 'flex' : 'none';
  document.getElementById('codex-view').style.display = tab === 'codex' ? 'flex' : 'none';
  document.getElementById('tutorials-view').style.display = tab === 'tutorials' ? 'flex' : 'none';
  const achView = document.getElementById('achievements-view');
  if (achView) achView.style.display = tab === 'achievements' ? 'flex' : 'none';
  const hint = document.getElementById('tech-hint');
  if (hint) hint.style.display = tab === 'tree' ? 'inline' : 'none';
  if (tab === 'tree') { renderTechTree(); triggerTutorial('tut_menu_tech'); }
  if (tab === 'upgrades') { renderUpgrades(); triggerTutorial('tut_menu_upgrades'); }
  if (tab === 'ptable') { renderPeriodicTable(); triggerTutorial('tut_menu_ptable'); }
  if (tab === 'codex') { renderCodex(); triggerTutorial('tut_menu_codex'); }
  if (tab === 'tutorials') renderTutorialsView();
  if (tab === 'achievements') renderAchievements();
}

const TECH_LANE_CLUSTERS = [
  { routeId: 'volcanic', title: 'ROUTE A · VOLCANIQUE (5A–6A)', sub: 'Titane · Géothermie · Tapis/Foreuses/Fonderies MK3', ids: ['s5a_1', 's5a_2', 'j5a', 's6a_1', 's6a_2', 'j6a'], split: true },
  { routeId: 'cryo', title: 'ROUTE B · CRYOGÉNIQUE (5B–6B)', sub: 'Fluide Cryo · Nucléaire 26 MW · Supraconducteurs · Assembleurs MK3', ids: ['s5b_1', 's5b_2', 'j5b', 's6b_1', 's6b_2', 'j6b'], split: true },
  { routeId: 'optique', title: 'OPTIQUE & SOLAIRE', sub: 'Solaire +50 % · Pylônes +4 · Sorters +15 %', ids: ['opt_opt_1', 'opt_opt_2', 'opt_opt_3'] },
  { routeId: 'surcharge', title: 'SURCHARGE & CATALYSE', sub: 'Tapis +10 % · Fonte +50 % · Overclock +30 %', ids: ['opt_oc_1', 'opt_oc_2', 'opt_oc_3'] },
  { routeId: 'carbo', title: 'CARBO & RENDEMENT', sub: 'Coke ×2.5 · Chaleur -15 % · Foreuses +35 % · Recettes ×2', ids: ['opt_carb_1', 'opt_carb_2', 'opt_carb_3', 's_alt_eff'] },
  { routeId: 'spatial', title: 'DYSON & HUBS INTERCONNECTÉS', sub: 'Essaim de Dyson (énergie stellaire) · Stock Global Inter-Planètes', ids: ['s_dyson_1', 's_dyson_2', 's7_3'] },
  { routeId: 'cosmos', title: 'COSMOS & PRESTIGE', sub: 'Sondes · Télescopes · Éléments rares', ids: ['opt_sci_1', 'opt_sci_2'] },
  { routeId: 'ecologie', title: 'ÉCOLOGIE & BIO-SYNTHÈSE', sub: 'Gisements -10 % · Radiateurs +50 % · Eau Atm. · Bio-Carburant', ids: ['opt_eco_1', 'opt_eco_2', 'opt_eco_3', 's_bio'] },
  { routeId: 'robotique', title: 'ROBOTIQUE & ESSAIM', sub: '+8 Drones · Vitesse +40 % (Turbo) · Tapis +15 %', ids: ['opt_bot_1', 'opt_bot_2', 'opt_bot_3'] },
  { routeId: 'cosmos', title: 'EXOTIQUE & MACHINES MK4', sub: 'Minerais Exotiques · Modules MK2 · Machines MK4 (4 modules)', ids: ['s_exotic', 's_mk4'] }
];

function renderTechRouteBar() {
  const bar = document.getElementById('tech-route-bar');
  const banner = document.getElementById('tech-route-banner');
  if (!bar) return;

  const totalDone = TECH_TREE.filter(t => State.unlockedTech[t.id]).length;
  const pillsHtml = [
    `<button class="tr-pill ${activeTechRoute === 'all' ? 'active' : ''}" style="--pill-col:#e2e8f0" data-tech-route="all">
      <span>Toutes</span><span class="tr-cnt">${totalDone}/${TECH_TREE.length}</span>
    </button>`
  ];
  for (const r of TECH_ROUTES) {
    const nodes = TECH_TREE.filter(t => getTechRouteId(t) === r.id);
    const done = nodes.filter(t => State.unlockedTech[t.id]).length;
    pillsHtml.push(
      `<button class="tr-pill ${activeTechRoute === r.id ? 'active' : ''}" style="--pill-col:${r.color}" data-tech-route="${r.id}" title="${r.summary}">
        <span class="tr-dot"></span><span>${r.short}</span><span class="tr-cnt">${done}/${nodes.length}</span>
      </button>`
    );
  }
  bar.innerHTML = `
    ${pillsHtml.join('')}
    <span class="tr-sep"></span>
    <button class="tr-action" data-tech-cam="next" title="Centrer sur le prochain jalon disponible">Prochain jalon</button>
    <button class="tr-action" data-tech-cam="fit" title="Afficher tout l'arbre technologique">Vue globale</button>
  `;

  if (banner) {
    const r = activeTechRoute !== 'all' ? TECH_ROUTE_MAP[activeTechRoute] : null;
    if (r) {
      const nodes = TECH_TREE.filter(t => getTechRouteId(t) === r.id);
      const done = nodes.filter(t => State.unlockedTech[t.id]).length;
      banner.style.setProperty('--banner-col', r.color);
      banner.classList.add('visible');
      banner.innerHTML = `
        <div class="trb-head">
          <span class="trb-title">${r.name}</span>
          <span class="trb-prog">${done} / ${nodes.length} validés</span>
        </div>
        <div class="trb-desc">${r.summary}</div>
      `;
    } else {
      banner.classList.remove('visible');
      banner.innerHTML = '';
    }
  }
}

function renderTechLanes() {
  const lanesEl = document.getElementById('tech-lanes');
  if (!lanesEl) return;

  const eraBandsHtml = TECH_ERAS.map(era => {
    const x1 = 44 + era.colStart * 255;
    const x2 = 44 + (era.colEnd + 1) * 255 - 24;
    const y1 = 456;
    const h = 1004;
    return `<div class="tech-era-band" style="left:${x1}px;top:${y1}px;width:${x2 - x1}px;height:${h}px;">
      <div class="tech-era-head">
        <span class="tech-era-title">${era.title}</span>
        <span class="tech-era-sub">${era.sub}</span>
      </div>
    </div>`;
  }).join('');

  const laneBoxesHtml = TECH_LANE_CLUSTERS.map(cl => {
    const route = TECH_ROUTE_MAP[cl.routeId] || TECH_ROUTE_MAP.main;
    const nodes = cl.ids.map(id => TECH_TREE.find(t => t.id === id)).filter(Boolean);
    if (!nodes.length) return '';
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      const p = techNodePos(n);
      const w = n.gate ? 224 : 204;
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + w);
      maxY = Math.max(maxY, p.y + 132);
    }
    const padX = 16;
    const topHead = 32;
    const padBot = 14;
    const dimmed = activeTechRoute !== 'all' && activeTechRoute !== cl.routeId;
    const focused = activeTechRoute === cl.routeId;
    return `<div class="tech-lane-box ${cl.split ? 'split' : ''} ${dimmed ? 'dimmed' : ''} ${focused ? 'focused' : ''}"
      style="--lane-col:${route.color};left:${minX - padX}px;top:${minY - topHead}px;width:${(maxX - minX) + padX * 2}px;height:${(maxY - minY) + topHead + padBot}px;">
      <div class="tech-lane-head">
        <span class="tech-lane-title">${cl.title}</span>
        <span class="tech-lane-sub">· ${cl.sub}</span>
      </div>
    </div>`;
  }).join('');

  lanesEl.innerHTML = eraBandsHtml + laneBoxesHtml;
}

export function renderTechTree() {
  applyTechTransform();
  renderTechRouteBar();
  renderTechLanes();

  const selNode = TECH_TREE.find(x => x.id === State.selectedTechId) || null;
  const selPrereqSet = new Set(selNode ? selNode.prereqs : []);
  const selChildSet = new Set(selNode ? TECH_TREE.filter(x => x.prereqs.includes(selNode.id)).map(x => x.id) : []);

  let lines = '';
  for (const t of TECH_TREE) {
    const p2 = techNodePos(t);
    const tRoute = getTechRoute(t);
    const tRouteId = getTechRouteId(t);
    for (const preId of t.prereqs) {
      const pre = TECH_TREE.find(x => x.id === preId);
      if (!pre) continue;
      const p1 = techNodePos(pre);
      const x1 = p1.x + (pre.gate ? 224 : 204);
      const y1 = p1.y + 54;
      const x2 = p2.x;
      const y2 = p2.y + 54;
      const mx = (x1 + x2) / 2;
      const bothDone = State.unlockedTech[pre.id] && State.unlockedTech[t.id];
      const lit = State.unlockedTech[pre.id];
      const isOpt = Boolean(t.optional);
      const isDirectRel = selNode && ((t.id === selNode.id && selPrereqSet.has(pre.id)) || (pre.id === selNode.id && selChildSet.has(t.id)));
      const inActiveRoute = activeTechRoute === 'all' || tRouteId === activeTechRoute || getTechRouteId(pre) === activeTechRoute;
      let stroke = bothDone ? '#5fa876' : lit ? tRoute.color : (isOpt ? '#3d4c61' : '#3e3e48');
      let sw = bothDone ? 2.4 : lit ? 2.0 : 1.5;
      let op = inActiveRoute ? (bothDone || lit ? 0.92 : 0.65) : 0.14;
      if (isDirectRel) {
        stroke = tRoute.color;
        sw = 3.4;
        op = 1;
      }
      const dash = isOpt && !bothDone && !isDirectRel ? ' stroke-dasharray="6 4"' : '';
      lines += `<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${op}"${dash} />`;
    }
  }
  const svg = document.getElementById('tech-svg');
  svg.setAttribute('width', String(TECH_STAGE_W));
  svg.setAttribute('height', String(TECH_STAGE_H));
  svg.setAttribute('viewBox', `0 0 ${TECH_STAGE_W} ${TECH_STAGE_H}`);
  svg.innerHTML = lines;

  document.getElementById('tech-nodes').innerHTML = TECH_TREE.map(t => {
    const p = techNodePos(t);
    const route = getTechRoute(t);
    const routeId = getTechRouteId(t);
    const st = techStatus(t);
    const stLabel = st === 'unlocked' ? 'VALIDÉ' : st === 'ready' ? 'PRÊT' : st === 'avail' ? 'DISPO' : 'VERROUILLÉ';
    const stCol = st === 'unlocked' ? 'var(--ok)' : st === 'ready' ? 'var(--warn)' : st === 'avail' ? 'var(--text-0)' : 'var(--text-2)';
    let reqSum = 0;
    let haveSum = 0;
    for (const [k, q] of Object.entries(t.cost)) {
      reqSum += q;
      haveSum += Math.min(q, getGlobalHubCount(k));
    }
    const pct = reqSum > 0 ? Math.round((haveSum / reqSum) * 100) : 100;
    const tagText = t.optional ? `OPT · ${route.short}` : (routeId === 'volcanic' ? 'ROUTE A' : routeId === 'cryo' ? 'ROUTE B' : '');
    const optTag = tagText ? `<span class="tn-opt-tag">${tagText}</span>` : '';
    const isDimmed = activeTechRoute !== 'all' && routeId !== activeTechRoute;
    const isRelated = selNode && (selPrereqSet.has(t.id) || selChildSet.has(t.id));

    return `<div class="tech-node ${t.gate ? 'gate' : ''} ${t.optional ? 'optional' : ''} ${st} ${State.selectedTechId === t.id ? 'selected' : ''} ${isDimmed ? 'route-dimmed' : ''} ${isRelated ? 'route-related' : ''}" style="left:${p.x}px;top:${p.y}px;--route-col:${route.color};" data-tech-id="${t.id}">
      <div class="tn-top">
        <div style="display:flex;align-items:center;gap:4px;">
          <span class="tn-sym">${t.sym}</span>
          ${optTag}
        </div>
        <span class="tn-status" style="color:${stCol}">${stLabel}</span>
      </div>
      <div class="tn-title">${t.title}</div>
      <div class="bar-bg"><div class="bar-fill" style="width:${st === 'unlocked' ? 100 : pct}%;background:${stCol}"></div></div>
      <div class="tn-unlocks">${t.unlocks.map(u => `<span class="tn-badge">${u}</span>`).join('')}</div>
    </div>`;
  }).join('');

  renderTechDetail();
}

export function selectTech(id) {
  State.selectedTechId = id;
  renderTechTree();
}

export function renderTechDetail() {
  const t = TECH_TREE.find(x => x.id === State.selectedTechId) || TECH_TREE[0];
  const route = getTechRoute(t);
  const routeId = getTechRouteId(t);
  const st = techStatus(t);
  const prereqNodes = t.prereqs.map(id => TECH_TREE.find(x => x.id === id)).filter(Boolean);
  const childNodes = TECH_TREE.filter(x => x.prereqs.includes(t.id));

  const costHtml = Object.keys(t.cost).length
    ? Object.entries(t.cost).map(([k, q]) => {
        const have = getGlobalHubCount(k);
        const it = ITEMS[k] || { name: k, sym: k };
        return `<div class="detail-row" data-item-tip="${k}"><span class="item-inline">${renderItemIcon(k, 16)}<span>${it.name}</span></span><span style="color:${have >= q ? 'var(--ok)' : 'var(--warn)'}">${have} / ${q}</span></div>`;
      }).join('')
    : '<div style="font-size:11px;color:var(--ok);">Débloqué dès le départ</div>';

  const unlockEntries = getTechUnlockEntries(t);
  const kindClass = kind => {
    if (kind === 'Bâtiment') return 'bld';
    if (kind === 'Recette') return 'rec';
    if (kind === 'Bonus') return 'bon';
    if (kind === 'Carte') return 'map';
    if (kind === 'Mécanique') return 'mec';
    if (kind === 'Élément') return 'elm';
    return 'jal';
  };
  const unlocksHtml = unlockEntries.map(u => `
    <div class="unlock-card">
      <div class="unlock-card-head">
        <span class="unlock-card-title">${u.title}</span>
        <span class="unlock-kind-tag ${kindClass(u.kind)}">${u.kind}</span>
      </div>
      ${u.meta ? `<div class="unlock-card-meta">${u.meta}</div>` : ''}
      <div class="unlock-card-desc">${u.summary}</div>
    </div>
  `).join('');

  const navSectionHtml = (prereqNodes.length || childNodes.length) ? `
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${prereqNodes.length ? `<div>
        <div class="section-lbl">Prérequis</div>
        <div class="detail-nav-chips">
          ${prereqNodes.map(n => `<button class="detail-nav-chip ${State.unlockedTech[n.id] ? 'done' : ''}" data-jump-tech="${n.id}">← ${n.sym} · ${n.title}</button>`).join('')}
        </div>
      </div>` : ''}
      ${childNodes.length ? `<div>
        <div class="section-lbl">Ouvre ensuite</div>
        <div class="detail-nav-chips">
          ${childNodes.map(n => `<button class="detail-nav-chip ${State.unlockedTech[n.id] ? 'done' : ''}" data-jump-tech="${n.id}">${n.sym} · ${n.title} →</button>`).join('')}
        </div>
      </div>` : ''}
    </div>
  ` : '';

  document.getElementById('tech-detail').innerHTML = `
    <div class="detail-route-box" style="--route-col:${route.color}">
      <div class="detail-route-head">
        <span class="detail-route-name">${route.name}</span>
        <button class="tr-action" style="padding:2px 6px;font-size:10px;" data-tech-route="${routeId}">Voir la route</button>
      </div>
      <div class="detail-route-desc">${route.summary}</div>
    </div>
    <div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="tn-sym">${t.sym}</span>
        ${t.optional ? `<span class="tn-opt-tag" style="--route-col:${route.color}">Optionnel · ${route.short}</span>` : ''}
      </div>
      <h3 style="margin:6px 0 4px;font-size:16px;">${t.title}</h3>
      <div style="font-size:12.5px;color:var(--text-1);line-height:1.5;">${t.desc}</div>
    </div>
    <div>
      <div class="section-lbl">Ce que ce jalon débloque</div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${unlocksHtml}
      </div>
    </div>
    ${navSectionHtml}
    <div>
      <div class="section-lbl">Coût (${getMilestoneScopeLabel()} · Consommé)</div>
      <div style="display:flex;flex-direction:column;gap:4px;">${costHtml}</div>
    </div>
    <div style="margin-top:auto;display:flex;flex-direction:column;gap:6px;">
      ${st !== 'unlocked'
        ? (State.pinnedTechId === t.id
          ? `<button class="btn" data-unpin-tech="true">Désépingler du HUD</button>`
          : `<button class="btn" data-pin-tech="${t.id}">Épingler au HUD</button>`)
        : ''}
      <button class="btn ${st === 'ready' ? 'ok' : ''}" ${st !== 'ready' ? 'disabled' : ''} data-validate-tech="${t.id}">
        ${st === 'unlocked' ? 'Validé' : 'Valider le jalon'}
      </button>
    </div>
  `;
}

export function pinTech(id) {
  State.pinnedTechId = id;
  renderTechDetail();
  if (onHudRefresh) onHudRefresh();
  toast('Jalon épinglé au HUD.');
}

export function unpinTech() {
  if (!State.pinnedTechId) return;
  State.pinnedTechId = null;
  renderTechDetail();
  if (onHudRefresh) onHudRefresh();
  toast('Objectif désépinglé.');
}

export function validateTech(id) {
  const t = TECH_TREE.find(x => x.id === id);
  if (!t || techStatus(t) !== 'ready') return;
  const wasPinned = State.pinnedTechId === t.id;
  spendGlobal(t.cost);
  State.unlockedTech[t.id] = true;
  applyTechNode(t, { State, BUILDINGS, RECIPES, Sim, UI: { toast } });
  if (t.id === 'j2') {
    triggerTutorial('tut_space_map', { urgent: true });
    toast('Nouvelle vue débloquée : Carte du Système Solaire [M] !');
  } else if (t.id === 'j4') {
    triggerTutorial('tut_galaxy_map', { urgent: true });
    toast('Nouvelle vue débloquée : Carte de la Galaxie [M] !');
  } else if (t.id === 'j7') {
    triggerTutorial('tut_universe_map', { urgent: true });
    toast('Nouvelle vue débloquée : Carte de l\'Univers & Scan Intergalactique [M] !');
  }
  if (wasPinned) {
    const nextSameBranch = t.optional
      ? TECH_TREE.find(x => x.optional && x.branch === t.branch && !State.unlockedTech[x.id] && x.prereqs.every(p => State.unlockedTech[p]))
      : null;
    const nextMain = TECH_TREE.find(x => !x.optional && !State.unlockedTech[x.id] && x.prereqs.every(p => State.unlockedTech[p]));
    const nextAny = TECH_TREE.find(x => !State.unlockedTech[x.id] && x.prereqs.every(p => State.unlockedTech[p]));
    const next = nextSameBranch || nextMain || nextAny;
    State.pinnedTechId = next ? next.id : null;
  }
  renderDock();
  renderTechTree();
  if (onHudRefresh) onHudRefresh();
  SFX.play('tech');
  toast(`Validé : ${t.title}`);
}

export function renderUpgrades() {
  let infHtml = '';
  if (State.unlockedTech.j8) {
    const infCards = INFINITE_UPGRADES.map(def => {
      const cur = (State.infiniteUpgrades && State.infiniteUpgrades[def.id]) || 0;
      const nextLvl = cur + 1;
      const cost = getInfiniteUpgradeCost(def, nextLvl);
      const canAfford = Object.entries(cost).every(([k, q]) => getGlobalHubCount(k) >= q);
      const costStr = Object.entries(cost).map(([k, q]) => `<span class="item-inline" data-item-tip="${k}">${renderItemIcon(k, 14)}<span>${ITEMS[k]?.sym || k} ${getGlobalHubCount(k)}/${q}</span></span>`).join('<span style="opacity:.4;margin:0 4px;">·</span>');
      return `<div class="upg-card ${canAfford ? 'ready' : ''}">
        <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:11.5px;">
          <b>Niv. ${cur} → ${nextLvl}</b><span style="color:#c475f5">∞</span>
        </div>
        <div style="font-weight:700;font-size:13px;">${def.name}</div>
        <div style="font-size:11.5px;color:var(--text-1);line-height:1.35;">${def.desc}</div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-1);">${costStr}</div>
        <button class="btn ${canAfford ? 'ok' : ''}" ${!canAfford ? 'disabled' : ''} data-inf-upg="${def.id}">Rechercher Niv. ${nextLvl}</button>
      </div>`;
    }).join('');
    infHtml = `<div class="upg-rail" style="border-color:#9c68d9;">
      <div class="upg-rail-head">
        <div><b style="font-size:13.5px;color:#dfb8ff;">Recherches Infinies (Post-Cœur · Antimatière)</b></div>
        <span class="tn-sym">INF.</span>
      </div>
      <div class="inf-upg-grid">${infCards}</div>
    </div>`;
  }

  document.getElementById('upgrades-view').innerHTML = infHtml + UPGRADE_RAILS.map(rail => {
    const curLvl = State.upgrades[rail.id] || 0;
    const cards = rail.steps.map(st => {
      const done = curLvl >= st.lvl;
      const isNext = curLvl + 1 === st.lvl;
      let canAfford = isNext;
      if (isNext) {
        for (const [k, q] of Object.entries(st.cost)) {
          if (getGlobalHubCount(k) < q) canAfford = false;
        }
      }
      const cls = done ? 'done' : canAfford ? 'ready' : !isNext ? 'locked' : '';
      const costStr = (!done && !isNext)
        ? 'Débloquez le niveau précédent'
        : Object.entries(st.cost).map(([k, q]) => `<span class="item-inline" data-item-tip="${k}">${renderItemIcon(k, 14)}<span>${(ITEMS[k]?.sym || k)} ${getGlobalHubCount(k)}/${q}</span></span>`).join('<span style="opacity:.4;margin:0 4px;">·</span>');
      return `<div class="upg-card ${cls}">
        <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:11.5px;">
          <b>Niv. ${st.lvl}</b><span style="color:${done ? 'var(--ok)' : 'var(--text-2)'}">${done ? 'ACQUIS' : ''}</span>
        </div>
        <div style="font-weight:700;font-size:12.5px;">${st.label}</div>
        ${st.desc ? `<div style="font-size:11px;color:var(--text-1);line-height:1.3;">${st.desc}</div>` : ''}
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-1);">${costStr}</div>
        <button class="btn ${canAfford ? 'ok' : ''}" ${!canAfford ? 'disabled' : ''} data-upg-rail="${rail.id}" data-upg-lvl="${st.lvl}">
          ${done ? 'Actif' : 'Améliorer'}
        </button>
      </div>`;
    }).join('');

    return `<div class="upg-rail">
      <div class="upg-rail-head">
        <div><b style="font-size:13px;">${rail.name}</b> <span style="color:var(--text-1);margin-left:8px;">${rail.desc}</span></div>
        <span class="tn-sym">Niveau ${curLvl} / 5</span>
      </div>
      <div class="upg-steps">${cards}</div>
    </div>`;
  }).join('');
}

export function buyUpgrade(railId, lvl) {
  const rail = UPGRADE_RAILS.find(r => r.id === railId);
  const st = rail?.steps.find(s => s.lvl === lvl);
  if (!st || (State.upgrades[railId] || 0) + 1 !== lvl) return;
  for (const [k, q] of Object.entries(st.cost)) if (getGlobalHubCount(k) < q) return;
  spendGlobal(st.cost);
  State.upgrades[railId] = lvl;
  st.apply({ State, Sim });
  renderDock();
  renderUpgrades();
  if (onHudRefresh) onHudRefresh();
  SFX.play('tech');
  toast(`Amélioration acquise : ${rail.name} — ${st.label}`);
}

export function buyInfiniteUpgrade(id) {
  if (!State.unlockedTech.j8) return;
  const def = INFINITE_UPGRADES.find(x => x.id === id);
  if (!def) return;
  if (!State.infiniteUpgrades) State.infiniteUpgrades = {};
  const nextLvl = (State.infiniteUpgrades[id] || 0) + 1;
  const cost = getInfiniteUpgradeCost(def, nextLvl);
  for (const [k, q] of Object.entries(cost)) if (getGlobalHubCount(k) < q) return;
  spendGlobal(cost);
  State.infiniteUpgrades[id] = nextLvl;
  def.apply({ State, Sim });
  renderDock();
  renderUpgrades();
  if (onHudRefresh) onHudRefresh();
  SFX.play('tech');
  toast(`Recherche Infinie : ${def.name} Niv. ${nextLvl} !`);
}

export function renderAchievements() {
  const view = document.getElementById('achievements-view');
  if (!view) return;
  const doneMap = State.achievements || {};
  const doneCount = ACHIEVEMENTS.filter(a => doneMap[a.id]).length;
  const pct = Math.round((doneCount / ACHIEVEMENTS.length) * 100);
  view.innerHTML = `
    <div class="ach-header">
      <div>
        <div style="font-weight:700;font-size:15px;">Succès & Défis de l'Empire</div>
        <div style="font-size:12px;color:var(--text-1);margin-top:2px;">Accomplis des jalons industriels, énergétiques et cosmiques au fil de ta partie.</div>
      </div>
      <div style="text-align:right;min-width:130px;">
        <div style="font-family:var(--font-mono);font-size:14px;font-weight:700;color:var(--ok);">${doneCount} / ${ACHIEVEMENTS.length} (${pct}%)</div>
        <div class="bar-bg" style="margin-top:4px;"><div class="bar-fill" style="width:${pct}%;background:var(--ok)"></div></div>
      </div>
    </div>
    <div class="ach-grid">
      ${ACHIEVEMENTS.map(a => {
        const done = Boolean(doneMap[a.id]);
        return `<div class="ach-card ${done ? 'done' : ''}">
          <div class="ach-top">
            <span>${a.cat}</span>
            <span class="ach-status">${done ? '✓ DÉBLOQUÉ' : 'VERROUILLÉ'}</span>
          </div>
          <div class="ach-title">${a.title}</div>
          <div class="ach-desc">${a.desc}</div>
        </div>`;
      }).join('')}
    </div>
  `;
}

export function showPtSummary(sym) {
  const el = PTABLE_CELLS.find(x => x.sym === sym);
  if (!el) return;
  const unl = isPtCellUnlocked(el, State.unlockedTech);
  document.getElementById('pt-summary').innerHTML = unl
    ? `<b>${el.name} (${el.sym})</b> · Famille : ${el.fam} · Ère ${el.era} · Statut : <b style="color:var(--ok)">Accessible</b>`
    : `<b>Élément inconnu (?)</b> · Ère ${el.era} · Statut : <b style="color:var(--text-2)">Non découvert (recherchez dans l'arbre technologique)</b>`;
}

export function renderPeriodicTable() {
  const hub = Sim.getHub();
  const map = new Map();
  PTABLE_CELLS.forEach(c => map.set(`${c.r},${c.c}`, c));
  let cells = '';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 10; c++) {
      const el = map.get(`${r},${c}`);
      if (!el) { cells += `<div class="pt-empty"></div>`; continue; }
      const unl = isPtCellUnlocked(el, State.unlockedTech);
      const qty = (unl && el.item) ? getGlobalHubCount(el.item) : null;
      cells += `<div class="pt-cell ${unl ? '' : 'locked'}" data-pt-sym="${el.sym}">
        <div class="pt-z">${unl ? (el.z === 999 ? '∞' : el.z) : '?'} · Ère ${el.era}</div>
        <div class="pt-sym">${unl ? el.sym : '?'}</div>
        <div class="pt-name">${unl ? el.name : 'Inconnu'}</div>
        ${qty !== null ? `<div class="pt-stock">Hub: ${qty}</div>` : `<div class="pt-z">${unl ? el.fam : 'Verrouillé'}</div>`}
      </div>`;
    }
  }
  document.getElementById('ptable-view').innerHTML = `
    <div class="pt-grid">${cells}</div>
    <div id="pt-summary">Survolez ou cliquez sur un élément pour consulter sa famille chimique et son statut.</div>
  `;
}

export function initProgressionModal(refreshHud) {
  onHudRefresh = refreshHud;

  document.getElementById('tab-tree').onclick = () => switchTechTab('tree');
  document.getElementById('tab-upgrades').onclick = () => switchTechTab('upgrades');
  document.getElementById('tab-ptable').onclick = () => switchTechTab('ptable');
  document.getElementById('tab-codex').onclick = () => switchTechTab('codex');
  document.getElementById('tab-tutorials').onclick = () => switchTechTab('tutorials');
  const tabAch = document.getElementById('tab-achievements');
  if (tabAch) tabAch.onclick = () => switchTechTab('achievements');

  const vp = document.getElementById('tech-viewport');
  vp.addEventListener('mousedown', e => {
    if (e.target.closest('.tech-node, #tech-route-bar, #tech-route-banner')) return;
    TechCam.drag = true;
    TechCam.lx = e.clientX;
    TechCam.ly = e.clientY;
  });
  window.addEventListener('mousemove', e => {
    if (!TechCam.drag) return;
    TechCam.x += e.clientX - TechCam.lx;
    TechCam.y += e.clientY - TechCam.ly;
    TechCam.lx = e.clientX;
    TechCam.ly = e.clientY;
    applyTechTransform();
  });
  window.addEventListener('mouseup', () => { TechCam.drag = false; });
  vp.addEventListener('wheel', e => {
    e.preventDefault();
    TechCam.zoom = Math.max(0.28, Math.min(1.35, TechCam.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    applyTechTransform();
  }, { passive: false });

  document.getElementById('tech-route-bar')?.addEventListener('click', e => {
    const routeBtn = e.target.closest('[data-tech-route]');
    if (routeBtn) { focusTechRoute(routeBtn.dataset.techRoute); return; }
    const camBtn = e.target.closest('[data-tech-cam]');
    if (camBtn) {
      if (camBtn.dataset.techCam === 'fit') fitTechTreeOverview();
      else if (camBtn.dataset.techCam === 'next') focusNextMainTech();
    }
  });

  document.getElementById('tech-nodes').addEventListener('click', e => {
    const node = e.target.closest('[data-tech-id]');
    if (node) selectTech(node.dataset.techId);
  });

  document.getElementById('tech-detail').addEventListener('click', e => {
    const routeBtn = e.target.closest('[data-tech-route]');
    if (routeBtn) { focusTechRoute(routeBtn.dataset.techRoute); return; }
    const jumpBtn = e.target.closest('[data-jump-tech]');
    if (jumpBtn) {
      State.selectedTechId = jumpBtn.dataset.jumpTech;
      focusTechNode(jumpBtn.dataset.jumpTech);
      renderTechTree();
      return;
    }
    const pinBtn = e.target.closest('[data-pin-tech]');
    if (pinBtn) { pinTech(pinBtn.dataset.pinTech); return; }
    const unpinBtn = e.target.closest('[data-unpin-tech]');
    if (unpinBtn) { unpinTech(); return; }
    const valBtn = e.target.closest('[data-validate-tech]');
    if (valBtn && !valBtn.disabled) validateTech(valBtn.dataset.validateTech);
  });

  document.getElementById('upgrades-view').addEventListener('click', e => {
    const infBtn = e.target.closest('[data-inf-upg]');
    if (infBtn && !infBtn.disabled) { buyInfiniteUpgrade(infBtn.dataset.infUpg); return; }
    const btn = e.target.closest('[data-upg-rail]');
    if (btn && !btn.disabled) buyUpgrade(btn.dataset.upgRail, Number(btn.dataset.upgLvl));
  });

  const ptView = document.getElementById('ptable-view');
  ptView.addEventListener('click', e => {
    const cell = e.target.closest('[data-pt-sym]');
    if (cell) showPtSummary(cell.dataset.ptSym);
  });
  ptView.addEventListener('mouseover', e => {
    const cell = e.target.closest('[data-pt-sym]');
    if (cell) showPtSummary(cell.dataset.ptSym);
  });
}
