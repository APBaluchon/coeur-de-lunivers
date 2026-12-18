import { ITEMS } from '../data/items.js?v=111';
import { State } from '../core/state.js?v=111';
import {
  ensureContractsState, getContractProgress, claimContract, rerollContract
} from '../sim/contracts.js?v=111';
import {
  MEGAPROJECT_DEFS, getMegaProjectPhaseStatus, fundNextMegaProjectPhase
} from '../sim/megaprojects.js?v=111';
import {
  ensurePlanetRaidState, computePlanetThreatLevel, FLANK_NAMES, RAID_TACTICS,
  MIL_UPGRADE_DEFS, getHostileCoreStock, getMilUpgradeCost, buyMilitaryUpgrade,
  isRaidsEnabled, toggleRaidsEnabled, triggerRaidNow, BIOME_ENEMY_INFO, getPlanetBiomeEnemyKind
} from '../sim/raids.js?v=111';
import { Cam } from '../render/camera.js?v=111';
import { renderItemIcon } from './itemIcon.js?v=111';
import { morphInnerHtml } from './domMorph.js?v=111';
import { toast, closeModals } from './hud.js?v=111';
import { SFX } from '../audio/sfx.js?v=111';

let activeTab = 'contracts'; // 'contracts' | 'megaprojects' | 'defense'

function bindContractsClicks(body) {
  if (!body || body.dataset.ctBound) return;
  body.dataset.ctBound = '1';
  body.addEventListener('click', ev => {
    const tabBtn = ev.target.closest('[data-ct-tab]');
    if (tabBtn) {
      const t = tabBtn.dataset.ctTab;
      activeTab = (t === 'megaprojects' || t === 'defense') ? t : 'contracts';
      SFX.play('click');
      renderContractsModal();
      return;
    }
    const togRaid = ev.target.closest('[data-def-toggle-raids]');
    if (togRaid) {
      const on = toggleRaidsEnabled();
      SFX.play('click');
      toast(on ? 'Raids activés.' : 'Raids mis en pause (mode calme).');
      renderContractsModal();
      return;
    }
    const launchRaid = ev.target.closest('[data-def-launch-raid]');
    if (launchRaid) {
      const res = triggerRaidNow();
      if (res.ok) { closeModals(); }
      else { SFX.play('error'); toast(res.error); }
      return;
    }
    const jumpOp = ev.target.closest('[data-def-jump-op]');
    if (jumpOp) {
      const [ox, oy] = jumpOp.dataset.defJumpOp.split(',').map(Number);
      Cam.x = ox; Cam.y = oy; Cam.zoom = Math.max(Cam.zoom, 1.25);
      State.searchPing = { x: ox, y: oy, label: 'Avant-Poste Pirate', t0: performance.now() };
      closeModals();
      SFX.play('click');
      return;
    }
    const milBtn = ev.target.closest('[data-mil-buy]');
    if (milBtn && !milBtn.disabled) {
      const res = buyMilitaryUpgrade(milBtn.dataset.milBuy);
      if (res.ok) {
        SFX.play('unlock');
        toast(`${res.def.name} Niv.${res.lvl} activé !`);
        renderContractsModal();
      } else {
        SFX.play('error');
        toast(res.error);
      }
      return;
    }
    const mpBtn = ev.target.closest('[data-mp-fund]');
    if (mpBtn && !mpBtn.disabled) {
      const res = fundNextMegaProjectPhase(mpBtn.dataset.mpFund);
      if (res.ok) {
        SFX.play('unlock');
        toast(`${res.def.name} — Phase ${res.phaseNum}/5 achevée : ${res.phase.bonus} !`);
        renderContractsModal();
      } else {
        SFX.play('error');
        toast(res.error || 'Ressources insuffisantes.');
      }
      return;
    }
    const claimBtn = ev.target.closest('[data-ct-claim]');
    if (claimBtn && !claimBtn.disabled) {
      const res = claimContract(claimBtn.dataset.ctClaim);
      if (res.ok) {
        SFX.play('unlock');
        toast(`Contrat validé ! +${res.score} pts (Bonus production : +${res.bonusPct}%)`);
        renderContractsModal();
      } else {
        SFX.play('error');
        toast(res.error || 'Contrat non prêt.');
      }
      return;
    }
    const rerollBtn = ev.target.closest('[data-ct-reroll]');
    if (rerollBtn) {
      rerollContract(rerollBtn.dataset.ctReroll);
      SFX.play('click');
      renderContractsModal();
    }
  });
}

function renderMegaProjectsHtml() {
  return `<div class="ct-list">${MEGAPROJECT_DEFS.map(def => {
    const st = getMegaProjectPhaseStatus(def.id);
    const pct = Math.round((st.done / st.total) * 100);
    const costHtml = st.nextPhase
      ? Object.entries(st.nextPhase.cost)
        .filter(([k]) => ITEMS[k])
        .map(([k, q]) => {
          const have = st.stock[k] || 0;
          const ok = have >= q;
          return `<span class="ct-rew-chip" style="border-color:${ok ? 'var(--ok)' : 'var(--border)'};color:${ok ? 'var(--ok)' : 'var(--text-1)'};">${renderItemIcon(k, 14)} ${have}/${q} ${ITEMS[k].sym}</span>`;
        }).join('')
      : '';
    return `
      <div class="ct-card ${st.canAfford ? 'ct-ready' : ''}" style="border-left:3px solid ${def.color};">
        <div class="ct-card-head">
          <div>
            <div class="ct-card-title" style="color:${def.color};">${def.name} <span style="color:var(--text-2);font-family:var(--font-mono);font-size:11.5px;">Phase ${st.done} / ${st.total}</span></div>
            <div class="ct-card-sub">${def.desc}</div>
          </div>
          <span class="ct-score-pill">${pct}%</span>
        </div>
        <div class="bar-bg" style="height:6px;margin:8px 0;">
          <div class="bar-fill" style="width:${pct}%;background:${def.color};"></div>
        </div>
        ${st.completed
          ? `<div style="font-size:12px;font-weight:700;color:var(--ok);">Merveille Galactique achevée — tous les bonus permanents sont actifs !</div>`
          : `<div style="font-size:11.5px;color:var(--text-1);margin-bottom:6px;">
              <b>Phase ${st.done + 1} — ${st.nextPhase.title}</b> · Bonus : <span style="color:var(--ok);">${st.nextPhase.bonus}</span>
            </div>
            <div class="ct-card-foot">
              <div class="ct-rewards">${costHtml}</div>
              <button type="button" class="btn ${st.canAfford ? 'ok' : ''}" data-mp-fund="${def.id}" ${st.canAfford ? '' : 'disabled'}>
                Financer Phase ${st.done + 1}
              </button>
            </div>`}
      </div>`;
  }).join('')}</div>`;
}

function renderDefenseHtml() {
  const raid = ensurePlanetRaidState();
  const threat = computePlanetThreatLevel();
  const enabled = isRaidsEnabled();
  const cores = getHostileCoreStock();
  const tac = RAID_TACTICS[raid?.tactic] || RAID_TACTICS.frontal;
  const timerStr = raid && raid.enemies.length > 0
    ? `RAID : ${(RAID_TACTICS[raid.activeTactic] || tac).name} (${raid.enemies.length})`
    : !enabled
      ? 'En pause'
      : `${Math.floor((raid?.timer || 0) / 60)}m ${String(Math.floor((raid?.timer || 0) % 60)).padStart(2, '0')}s · ${tac.name} (${FLANK_NAMES[raid?.flank || 0]})`;

  const outposts = raid?.outposts || [];
  const opHtml = outposts.map((op, i) => `
    <div class="bp-row">
      <div class="bp-row-main">
        <div class="bp-row-name" style="color:${op.destroyed ? 'var(--ok)' : '#ff5c6c'};">Avant-Poste Pirate #${i + 1} ${op.destroyed ? '(DÉTRUIT)' : `(${Math.ceil(op.hp)}/${op.maxHp} PV)`}</div>
        <div class="bp-row-meta">Flanc ${FLANK_NAMES[op.flank] || 'Nord'} · (${op.x}, ${op.y}) · Butin : +5 Noyaux Hostiles</div>
      </div>
      ${op.destroyed ? '' : `<button type="button" class="btn" data-def-jump-op="${op.x + 1.5},${op.y + 1.5}">Localiser</button>`}
    </div>`).join('');

  const milHtml = Object.values(MIL_UPGRADE_DEFS).map(u => {
    const lvl = State.milUpgrades?.[u.id] || 0;
    const cost = getMilUpgradeCost(u.id);
    const can = cores >= cost;
    return `
      <div class="ct-card ${can ? 'ct-ready' : ''}">
        <div class="ct-card-head">
          <div>
            <div class="ct-card-title">${u.name} <span style="color:var(--accent);font-family:var(--font-mono);font-size:11.5px;">Niv. ${lvl}</span></div>
            <div class="ct-card-sub">${u.desc}</div>
          </div>
          <button type="button" class="btn ${can ? 'ok' : ''}" data-mil-buy="${u.id}" ${can ? '' : 'disabled'}>
            ${renderItemIcon('hostile_core', 14)} ${cost} Noy.H
          </button>
        </div>
      </div>`;
  }).join('');

  const biomeEnemyKind = getPlanetBiomeEnemyKind();
  const biomeInfo = Object.values(BIOME_ENEMY_INFO).find(b => b.kind === biomeEnemyKind) || BIOME_ENEMY_INFO.temperate;

  return `
    <div class="ct-summary">
      <div class="ct-stat">
        <span class="ct-stat-lbl">Menace Planète</span>
        <span class="ct-stat-val" style="color:${threat.level >= 4 ? 'var(--crit)' : threat.level >= 2 ? 'var(--warn)' : 'var(--ok)'};">${threat.level} (${threat.label})</span>
      </div>
      <div class="ct-stat">
        <span class="ct-stat-lbl">Prochain Raid</span>
        <span class="ct-stat-val" style="font-size:13px;">${timerStr}</span>
      </div>
      <div class="ct-stat">
        <span class="ct-stat-lbl">Noyaux Hostiles</span>
        <span class="ct-stat-val" style="color:#ff5c6c;">${cores}</span>
        <span class="ct-stat-hint">Vagues repoussées : ${raid?.wavesCleared || 0}</span>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn ${enabled ? 'active' : ''}" data-def-toggle-raids="1" style="flex:1;justify-content:center;">Raids automatiques : ${enabled ? 'ACTIFS' : 'EN PAUSE'}</button>
      <button type="button" class="btn crit" data-def-launch-raid="1" style="flex:1;justify-content:center;">Lancer un Raid maintenant</button>
    </div>
    <div style="padding:8px 10px;background:var(--bg-0);border:1px solid ${biomeInfo.color};border-radius:5px;font-size:11.5px;">
      <div style="font-weight:700;color:${biomeInfo.color};margin-bottom:2px;">Ennemi signature de cette planète : ${biomeInfo.name}</div>
      <div style="color:var(--text-1);">${biomeInfo.trait}</div>
    </div>
    <div class="bp-section-title">Avant-Postes Pirates sur cette planète (${outposts.filter(o => !o.destroyed).length} actifs)</div>
    <div class="bp-list">${opHtml}</div>
    <div class="bp-section-title">Améliorations Militaires Permanentes (Noyaux Hostiles)</div>
    <div class="ct-list">${milHtml}</div>`;
}

export function renderContractsModal() {
  const body = document.getElementById('contracts-body');
  if (!body) return;
  const cs = ensureContractsState();
  const bonusPct = Math.round(((State.contractBonusMult || 1) - 1) * 100);
  const nextBonusIn = 3 - ((cs.completed || 0) % 3);

  const cardsHtml = cs.active.map(c => {
    const it = ITEMS[c.item];
    const prog = getContractProgress(c);
    const isRate = c.kind === 'rate';
    const title = isRate
      ? `Maintenir ${c.target}/min de ${it?.name || c.item}`
      : `Livrer ${c.target}× ${it?.name || c.item}`;
    const sub = isRate
      ? `Cadence actuelle : <b>${prog.current}/min</b> · Maintien : ${prog.sustainSec}/${prog.sustainReqSec} s`
      : `Stock disponible (Hub + Silos) : <b>${prog.current} / ${prog.target}</b>`;
    const rewHtml = Object.entries(c.reward || {})
      .filter(([k]) => ITEMS[k])
      .map(([k, q]) => `<span class="ct-rew-chip">${renderItemIcon(k, 14)} +${q} ${ITEMS[k].sym}</span>`)
      .join('');

    return `
      <div class="ct-card ${prog.ready ? 'ct-ready' : ''}">
        <div class="ct-card-head">
          <div class="ct-card-left">
            ${renderItemIcon(c.item, 24)}
            <div>
              <div class="ct-card-title">${title}</div>
              <div class="ct-card-sub">${sub}</div>
            </div>
          </div>
          <span class="ct-score-pill">+${c.score} pts</span>
        </div>
        <div class="bar-bg" style="height:6px;margin:8px 0;">
          <div class="bar-fill" style="width:${prog.pct}%;background:${prog.ready ? 'var(--ok)' : 'var(--accent)'};"></div>
        </div>
        <div class="ct-card-foot">
          <div class="ct-rewards">Récompense : ${rewHtml}</div>
          <div class="ct-actions">
            <button type="button" class="btn" data-ct-reroll="${c.id}" title="Remplacer ce contrat">Passer</button>
            <button type="button" class="btn ${prog.ready ? 'ok' : ''}" data-ct-claim="${c.id}" ${prog.ready ? '' : 'disabled'}>
              ${isRate ? 'Valider' : 'Livrer & Encaisser'}
            </button>
          </div>
        </div>
      </div>`;
  }).join('');

  bindContractsClicks(body);
  const tabsHtml = `
    <div style="display:flex;gap:6px;margin-bottom:2px;">
      <button type="button" class="btn ${activeTab === 'contracts' ? 'active' : ''}" data-ct-tab="contracts" style="flex:1;justify-content:center;">Contrats</button>
      <button type="button" class="btn ${activeTab === 'megaprojects' ? 'active' : ''}" data-ct-tab="megaprojects" style="flex:1;justify-content:center;">Méga-Projets</button>
      <button type="button" class="btn ${activeTab === 'defense' ? 'active' : ''}" data-ct-tab="defense" style="flex:1;justify-content:center;">Défense &amp; Menace</button>
    </div>`;
  const html = activeTab === 'megaprojects'
    ? `${tabsHtml}${renderMegaProjectsHtml()}`
    : activeTab === 'defense'
      ? `${tabsHtml}${renderDefenseHtml()}`
      : `${tabsHtml}
    <div class="ct-summary">
      <div class="ct-stat">
        <span class="ct-stat-lbl">Score Galactique</span>
        <span class="ct-stat-val">${(State.contractScore || 0).toLocaleString('fr-FR')} pts</span>
      </div>
      <div class="ct-stat">
        <span class="ct-stat-lbl">Contrats remplis</span>
        <span class="ct-stat-val">${cs.completed || 0}</span>
      </div>
      <div class="ct-stat">
        <span class="ct-stat-lbl">Bonus vitesse global</span>
        <span class="ct-stat-val" style="color:var(--ok);">+${bonusPct}%</span>
        <span class="ct-stat-hint">Prochain +2% dans ${nextBonusIn} contrat${nextBonusIn > 1 ? 's' : ''}</span>
      </div>
    </div>
    <div class="ct-list">${cardsHtml}</div>
  `;
  morphInnerHtml(body, html);
}

export function openContractsModal() {
  const el = document.getElementById('modal-contracts');
  if (!el) return;
  const open = el.classList.contains('open');
  closeModals();
  if (!open) {
    el.classList.add('open');
    renderContractsModal();
  }
}
