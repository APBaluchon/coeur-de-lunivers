import { ITEMS } from '../data/items.js?v=97';
import { State } from '../core/state.js?v=97';
import {
  ensureContractsState, getContractProgress, claimContract, rerollContract
} from '../sim/contracts.js?v=97';
import {
  MEGAPROJECT_DEFS, getMegaProjectPhaseStatus, fundNextMegaProjectPhase
} from '../sim/megaprojects.js?v=97';
import { renderItemIcon } from './itemIcon.js?v=97';
import { morphInnerHtml } from './domMorph.js?v=97';
import { toast, closeModals } from './hud.js?v=97';
import { SFX } from '../audio/sfx.js?v=97';

let activeTab = 'contracts'; // 'contracts' | 'megaprojects'

function bindContractsClicks(body) {
  if (!body || body.dataset.ctBound) return;
  body.dataset.ctBound = '1';
  body.addEventListener('click', ev => {
    const tabBtn = ev.target.closest('[data-ct-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.ctTab === 'megaprojects' ? 'megaprojects' : 'contracts';
      SFX.play('click');
      renderContractsModal();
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
      <button type="button" class="btn ${activeTab === 'contracts' ? 'active' : ''}" data-ct-tab="contracts" style="flex:1;justify-content:center;">Contrats Galactiques</button>
      <button type="button" class="btn ${activeTab === 'megaprojects' ? 'active' : ''}" data-ct-tab="megaprojects" style="flex:1;justify-content:center;">Méga-Projets (Merveilles)</button>
    </div>`;
  const html = activeTab === 'megaprojects'
    ? `${tabsHtml}${renderMegaProjectsHtml()}`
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
