import { FIXED_DT } from '../data/constants.js?v=117';
import { ITEMS } from '../data/items.js?v=117';
import { BUILDINGS } from '../data/buildings.js?v=117';
import { getBody, getSystem, getGalaxy, getGasGiants } from '../core/universeGen.js?v=117';
import { State } from '../core/state.js?v=117';
import { countInv, addInv, subInv } from './inventory.js?v=117';
import { ensureOrbitalLogistics, getOrbitalItemLimit } from './entities.js?v=117';
import { recordProd } from './prodStats.js?v=117';

export const CARGO_FUEL_ITEMS = ['h2cell', 'biofuel', 'fuel', 'isotope', 'fusion_core', 'antimatter'];
export const DEFAULT_BATCH_SIZE = 25;
export const BATCH_CHOICES = [10, 25, 50];
const ROUTE_WINDOW_SEC = 120;

export function getSpaceScope(fromBodyId, toBodyId) {
  const bA = getBody(fromBodyId);
  const bB = getBody(toBodyId);
  if (!bA || !bB) return 'system';
  if (bA.galaxyId !== bB.galaxyId) return 'universe';
  if (bA.systemId !== bB.systemId) return 'galaxy';
  return 'system';
}

export function getFlightDurationSec(fromBodyId, toBodyId) {
  const bA = getBody(fromBodyId);
  const bB = getBody(toBodyId);
  const scope = getSpaceScope(fromBodyId, toBodyId);
  let baseSec = 10;

  if (scope === 'system') {
    const dOrbit = Math.abs((bA?.orbitR ?? 0.35) - (bB?.orbitR ?? 0.65));
    const distAU = dOrbit * 4.2 + 0.55;
    baseSec = 6 + distAU * 4.5; // ~8.5s to 20s one-way
  } else if (scope === 'galaxy') {
    const sA = getSystem(bA?.systemId);
    const sB = getSystem(bB?.systemId);
    const dSys = (sA && sB) ? Math.hypot(sA.gx - sB.gx, sA.gy - sB.gy) : 0.45;
    baseSec = 18 + dSys * 36; // ~22s to 48s one-way
  } else {
    const gA = getGalaxy(bA?.galaxyId);
    const gB = getGalaxy(bB?.galaxyId);
    const dGal = (gA && gB) ? Math.hypot(gA.ux - gB.ux, gA.uy - gB.uy) : 0.5;
    baseSec = 45 + dGal * 55; // ~55s to 85s one-way
  }

  const speedBonus = Math.max(1, 1 + ((State.beltSpeedMult || 1) - 1) * 0.45);
  return Math.max(5, Math.round(baseSec / speedBonus));
}

export function getFuelOptionsForScope(scope) {
  if (scope === 'universe') {
    return [
      { item: 'antimatter', qty: 1 },
      { item: 'fusion_core', qty: 1 },
      { item: 'isotope', qty: 2 },
      { item: 'fuel', qty: 5 }
    ];
  }
  if (scope === 'galaxy') {
    return [
      { item: 'antimatter', qty: 1 },
      { item: 'fusion_core', qty: 1 },
      { item: 'isotope', qty: 1 },
      { item: 'fuel', qty: 3 }
    ];
  }
  return [
    { item: 'fusion_core', qty: 1 },
    { item: 'fuel', qty: 1 },
    { item: 'biofuel', qty: 1 },
    { item: 'h2cell', qty: 2 }
  ];
}

export function formatFuelRule(scope) {
  const opts = getFuelOptionsForScope(scope);
  return opts.map(o => `${o.qty} ${ITEMS[o.item]?.sym || o.item}`).join(' ou ');
}

export function hasFlightFuel(ent, scope) {
  if (!ent?.fuelInv) return false;
  const opts = getFuelOptionsForScope(scope);
  return opts.some(o => (ent.fuelInv[o.item] || 0) >= o.qty);
}

function consumeFlightFuel(ent, scope) {
  if (!ent?.fuelInv) return null;
  const opts = getFuelOptionsForScope(scope);
  for (const o of opts) {
    if ((ent.fuelInv[o.item] || 0) >= o.qty) {
      subInv(ent.fuelInv, o.item, o.qty);
      return { item: o.item, qty: o.qty };
    }
  }
  return null;
}

export function autoRefuelRelayFromOutInv(ent) {
  if (!ent || ent.type !== 'orbital_hub' || !ent.outInv) return 0;
  if (!ent.fuelInv) ent.fuelInv = {};
  const fuelCap = BUILDINGS.orbital_hub?.fuelCap || 60;
  let fuelRoom = Math.max(0, fuelCap - countInv(ent.fuelInv));
  if (fuelRoom <= 0) return 0;
  let moved = 0;
  for (const fk of CARGO_FUEL_ITEMS) {
    if (fuelRoom <= 0) break;
    const avail = ent.outInv[fk] || 0;
    if (avail <= 0) continue;
    const take = Math.min(avail, fuelRoom);
    subInv(ent.outInv, fk, take);
    addInv(ent.fuelInv, fk, take);
    fuelRoom -= take;
    moved += take;
  }
  return moved;
}

export function countBusyCargos(entId) {
  let n = 0;
  for (const f of (State.spaceFlights || [])) {
    if (f.homeEntId === entId) n++;
  }
  return n;
}

function getOrCreateRouteStat(fromBodyId, fromSystemId, fromGalaxyId, toBodyId, toSystemId, toGalaxyId, item) {
  const key = `${fromBodyId}->${toBodyId}:${item}`;
  if (!State.spaceRouteStats) State.spaceRouteStats = {};
  let st = State.spaceRouteStats[key];
  if (!st) {
    st = {
      key,
      fromBodyId,
      fromSystemId,
      fromGalaxyId: fromGalaxyId || 'gal_0',
      toBodyId,
      toSystemId,
      toGalaxyId: toGalaxyId || 'gal_0',
      item,
      scope: getSpaceScope(fromBodyId, toBodyId),
      oneWaySec: getFlightDurationSec(fromBodyId, toBodyId),
      totalDelivered: 0,
      tripsCompleted: 0,
      fuelSpent: {},
      recentDeliveries: [],
      lastTick: State.tick
    };
    State.spaceRouteStats[key] = st;
  } else {
    st.oneWaySec = getFlightDurationSec(fromBodyId, toBodyId);
    st.lastTick = State.tick;
  }

  let route = State.spaceRoutes.find(r => r.key === key);
  if (!route) {
    route = {
      key, fromBodyId, fromSystemId, fromGalaxyId: fromGalaxyId || 'gal_0',
      toBodyId, toSystemId, toGalaxyId: toGalaxyId || 'gal_0',
      item, lastTick: State.tick
    };
    State.spaceRoutes.push(route);
  } else {
    route.lastTick = State.tick;
  }
  return st;
}

function recordFuelOnRoute(st, fuelUsed) {
  if (!st || !fuelUsed) return;
  if (!st.fuelSpent) st.fuelSpent = {};
  st.fuelSpent[fuelUsed.item] = (st.fuelSpent[fuelUsed.item] || 0) + fuelUsed.qty;
}

function recordDeliveryOnRoute(st, qty, simSec) {
  if (!st || qty <= 0) return;
  st.totalDelivered = (st.totalDelivered || 0) + qty;
  st.tripsCompleted = (st.tripsCompleted || 0) + 1;
  if (!Array.isArray(st.recentDeliveries)) st.recentDeliveries = [];
  st.recentDeliveries.push({ t: simSec, qty });
  const cutoff = simSec - ROUTE_WINDOW_SEC;
  while (st.recentDeliveries.length > 0 && st.recentDeliveries[0].t < cutoff) {
    st.recentDeliveries.shift();
  }
  st.lastTick = State.tick;
}

function getRelaisEntity(planetId, entId) {
  const p = State.planets.get(planetId);
  if (!p) return null;
  const e = p.entities.get(entId);
  return (e && e.type === 'orbital_hub') ? e : null;
}

/**
 * Steps Gas Giant Orbital Collectors, in-flight Cargo Ships, and batch dispatching
 * across all colonized planets, star systems, and galaxies.
 */
export function updateSpaceLogistics(dt) {
  const simSec = State.tick * FIXED_DT;
  const gasGiants = getGasGiants();

  // 1. Gas Giant Orbital Collectors harvest continuously into orbital buffer
  for (const giant of gasGiants) {
    const count = State.gasCollectors[giant.id] || 0;
    if (count <= 0) continue;
    const rate = count * giant.harvestRatePerCollector;
    State.gasAccum[giant.id] = (State.gasAccum[giant.id] || 0) + rate * dt;
    const whole = Math.floor(State.gasAccum[giant.id]);
    if (whole > 0) {
      State.gasAccum[giant.id] -= whole;
      const curBuf = State.orbitalBuffer[giant.id] || 0;
      State.orbitalBuffer[giant.id] = Math.min(250, curBuf + whole);
      const homeP = State.planets.get(State.activePlanetId);
      if (homeP?.prodStats) recordProd(homeP.prodStats, giant.harvestItem, whole, simSec);
    }
  }

  if (!Array.isArray(State.spaceFlights)) State.spaceFlights = [];

  // 2. Advance active cargo flights
  for (let i = State.spaceFlights.length - 1; i >= 0; i--) {
    const f = State.spaceFlights[i];
    const dur = Math.max(4, f.durationSec || 10);
    f.progress += dt / dur;

    if (f.phase === 'outbound' && f.progress >= 1) {
      if (f.kind === 'planet_send') {
        const dst = getRelaisEntity(f.dstPlanetId, f.dstEntId);
        if (dst && f.carrying > 0) {
          addInv(dst.outInv, f.item, f.carrying);
          dst.active = true;
          const st = getOrCreateRouteStat(
            f.fromBodyId, f.fromSystemId, f.fromGalaxyId,
            f.toBodyId, f.toSystemId, f.toGalaxyId, f.item
          );
          recordDeliveryOnRoute(st, f.carrying, simSec);
        }
        f.carrying = 0;
        f.phase = 'returning';
        f.progress = 0;
      } else if (f.kind === 'planet_fetch') {
        const src = getRelaisEntity(f.srcPlanetId, f.srcEntId);
        let picked = 0;
        if (src) {
          picked = Math.min(f.qty, src.inv[f.item] || 0);
          if (picked > 0) subInv(src.inv, f.item, picked);
        }
        f.carrying = picked;
        f.phase = 'returning';
        f.progress = 0;
      } else if (f.kind === 'gas_fetch') {
        const avail = State.orbitalBuffer[f.fromBodyId] || 0;
        const picked = Math.min(f.qty, avail);
        if (picked > 0) State.orbitalBuffer[f.fromBodyId] = avail - picked;
        f.carrying = picked;
        f.phase = 'returning';
        f.progress = 0;
      }
    } else if (f.phase === 'returning' && f.progress >= 1) {
      if ((f.kind === 'planet_fetch' || f.kind === 'gas_fetch') && f.carrying > 0) {
        const dst = getRelaisEntity(f.dstPlanetId, f.dstEntId);
        if (dst) {
          addInv(dst.outInv, f.item, f.carrying);
          dst.active = true;
          const st = getOrCreateRouteStat(
            f.fromBodyId, f.fromSystemId, f.fromGalaxyId,
            f.toBodyId, f.toSystemId, f.toGalaxyId, f.item
          );
          recordDeliveryOnRoute(st, f.carrying, simSec);
        }
      }
      State.spaceFlights.splice(i, 1);
    }
  }

  // 3. Gather all Relais Orbitaux across colonized planets
  const allRelays = [];
  const senders = [];
  const receivers = [];
  for (const planet of State.planets.values()) {
    for (const e of planet.entities.values()) {
      if (e.type !== 'orbital_hub') continue;
      if (!e.fuelInv) e.fuelInv = {};
      if (e.cargoCount === undefined) e.cargoCount = 0;
      if (!e.orbitalBatch) e.orbitalBatch = BUILDINGS.orbital_hub?.batchSize || DEFAULT_BATCH_SIZE;
      autoRefuelRelayFromOutInv(e);
      const { send, recv } = ensureOrbitalLogistics(e);
      allRelays.push({ planet, ent: e });
      if (e.paused) {
        e.active = false;
        e.orbitalStatus = 'En pause (arrêté)';
        continue;
      }
      if (!e.powered || (planet.powerSat !== undefined && planet.powerSat < 0.35)) {
        e.active = false;
        e.orbitalStatus = 'Sous-alimenté (6 MW requis)';
        continue;
      }
      if (recv.length > 0) receivers.push({ planet, ent: e });
      if (send.length > 0) senders.push({ planet, ent: e });
    }
  }

  // Track reserved incoming room at receivers, reserved outgoing fetch at senders/gas giants, and busy cargos
  const busyByEnt = new Map();
  const incomingByDst = new Map();
  const incomingByDstItem = new Map();
  const fetchersBySrc = new Map();
  const pendingFetchBySrcItem = new Map();
  const pendingGasFetch = new Map();

  for (const f of State.spaceFlights) {
    busyByEnt.set(f.homeEntId, (busyByEnt.get(f.homeEntId) || 0) + 1);
    const addQty = f.phase === 'outbound'
      ? (f.kind === 'planet_send' ? f.carrying : f.qty)
      : f.carrying;
    if (addQty > 0 && f.dstEntId) {
      incomingByDst.set(f.dstEntId, (incomingByDst.get(f.dstEntId) || 0) + addQty);
      const dik = `${f.dstEntId}:${f.item}`;
      incomingByDstItem.set(dik, (incomingByDstItem.get(dik) || 0) + addQty);
    }
    if (f.phase === 'outbound' && f.kind === 'planet_fetch' && f.srcEntId) {
      const k = `${f.srcEntId}:${f.item}`;
      pendingFetchBySrcItem.set(k, (pendingFetchBySrcItem.get(k) || 0) + f.qty);
      fetchersBySrc.set(f.srcEntId, (fetchersBySrc.get(f.srcEntId) || 0) + 1);
    }
    if (f.phase === 'outbound' && f.kind === 'gas_fetch') {
      pendingGasFetch.set(f.fromBodyId, (pendingGasFetch.get(f.fromBodyId) || 0) + f.qty);
    }
  }

  const freeCargos = ent => Math.max(0, (ent.cargoCount || 0) - (busyByEnt.get(ent.id) || 0));
  const interstellar = Boolean(State.unlockedTech.j4);
  const intergalactic = Boolean(State.unlockedTech.j7);
  const def = BUILDINGS.orbital_hub;
  const maxCap = def?.capacity || 250;

  // 4. Dispatch new batch cargo flights (planet -> planet)
  for (const r of receivers) {
    const dst = r.ent;
    // Guard against legacy saves where orbitalCd accumulated upward unboundedly (+3/s)
    if (!Number.isFinite(dst.orbitalCd) || dst.orbitalCd > 2) dst.orbitalCd = 0;
    dst.orbitalCd = Math.max(0, dst.orbitalCd - dt);
    if (dst.orbitalCd > 0) continue;

    let dstRoom = maxCap - countInv(dst.outInv) - (incomingByDst.get(dst.id) || 0);
    if (dstRoom <= 0) continue;

    for (const s of senders) {
      if (s.planet.id === r.planet.id) continue;
      const scope = getSpaceScope(s.planet.id, r.planet.id);
      if (scope === 'galaxy' && !interstellar) continue;
      if (scope === 'universe' && !intergalactic) continue;

      const src = s.ent;
      const batchSize = Math.max(10, Math.min(src.orbitalBatch || DEFAULT_BATCH_SIZE, dst.orbitalBatch || DEFAULT_BATCH_SIZE));
      if (dstRoom < batchSize) continue;

      // Pick matching item with at least one full batch ready (respecting per-item recv limit!)
      const dstRecv = ensureOrbitalLogistics(dst).recv;
      const srcSend = ensureOrbitalLogistics(src).send;
      let pickItem = null;
      for (const item of dstRecv) {
        if (!srcSend.includes(item)) continue;
        const itemLimit = getOrbitalItemLimit(dst, 'recv', item);
        const dstHave = (dst.outInv?.[item] || 0) + (incomingByDstItem.get(`${dst.id}:${item}`) || 0);
        if (dstHave >= itemLimit) continue;
        const avail = (src.inv[item] || 0) - (pendingFetchBySrcItem.get(`${src.id}:${item}`) || 0);
        if (avail >= batchSize) {
          pickItem = item;
          break;
        }
      }
      if (!pickItem) continue;

      // Prefer launching from Sender (if it has a free cargo + fuel); fallback to Receiver fetching it!
      let launcher = null;
      let kind = null;
      if (freeCargos(src) > 0 && hasFlightFuel(src, scope)) {
        launcher = src;
        kind = 'planet_send';
      } else if (freeCargos(dst) > 0 && hasFlightFuel(dst, scope)) {
        launcher = dst;
        kind = 'planet_fetch';
      }
      if (!launcher) continue;

      const fuelUsed = consumeFlightFuel(launcher, scope);
      if (!fuelUsed) continue;

      const durationSec = getFlightDurationSec(s.planet.id, r.planet.id);
      if (kind === 'planet_send') {
        subInv(src.inv, pickItem, batchSize);
      } else {
        const fk = `${src.id}:${pickItem}`;
        pendingFetchBySrcItem.set(fk, (pendingFetchBySrcItem.get(fk) || 0) + batchSize);
        fetchersBySrc.set(src.id, (fetchersBySrc.get(src.id) || 0) + 1);
      }

      const flight = {
        id: State.nextId++,
        kind,
        homePlanetId: kind === 'planet_send' ? s.planet.id : r.planet.id,
        homeEntId: launcher.id,
        srcPlanetId: s.planet.id,
        srcEntId: src.id,
        dstPlanetId: r.planet.id,
        dstEntId: dst.id,
        fromBodyId: s.planet.id,
        fromSystemId: s.planet.systemId,
        fromGalaxyId: s.planet.galaxyId || 'gal_0',
        toBodyId: r.planet.id,
        toSystemId: r.planet.systemId,
        toGalaxyId: r.planet.galaxyId || 'gal_0',
        item: pickItem,
        qty: batchSize,
        carrying: kind === 'planet_send' ? batchSize : 0,
        phase: 'outbound',
        progress: 0,
        durationSec,
        scope,
        fuelUsed
      };
      State.spaceFlights.push(flight);
      busyByEnt.set(launcher.id, (busyByEnt.get(launcher.id) || 0) + 1);
      incomingByDst.set(dst.id, (incomingByDst.get(dst.id) || 0) + batchSize);
      incomingByDstItem.set(`${dst.id}:${pickItem}`, (incomingByDstItem.get(`${dst.id}:${pickItem}`) || 0) + batchSize);
      dstRoom -= batchSize;
      dst.orbitalCd = 0.6;
      src.active = true;
      dst.active = true;

      const st = getOrCreateRouteStat(
        s.planet.id, s.planet.systemId, s.planet.galaxyId || 'gal_0',
        r.planet.id, r.planet.systemId, r.planet.galaxyId || 'gal_0',
        pickItem
      );
      recordFuelOnRoute(st, fuelUsed);
      break;
    }

    // 5. Gas Giant pickup (Receiver sends its own cargo + fuel when a batch is ready in orbit)
    if (dst.orbitalCd <= 0 && freeCargos(dst) > 0) {
      const dstRecv = ensureOrbitalLogistics(dst).recv;
      const batchSize = Math.max(10, dst.orbitalBatch || DEFAULT_BATCH_SIZE);
      if (dstRoom >= batchSize) {
        for (const giant of gasGiants) {
          const scope = getSpaceScope(giant.id, r.planet.id);
          if (scope === 'galaxy' && !interstellar) continue;
          if (scope === 'universe' && !intergalactic) continue;
          if (!dstRecv.includes(giant.harvestItem)) continue;
          const itemLimit = getOrbitalItemLimit(dst, 'recv', giant.harvestItem);
          const dstHave = (dst.outInv?.[giant.harvestItem] || 0) + (incomingByDstItem.get(`${dst.id}:${giant.harvestItem}`) || 0);
          if (dstHave >= itemLimit) continue;
          const avail = (State.orbitalBuffer[giant.id] || 0) - (pendingGasFetch.get(giant.id) || 0);
          if (avail < batchSize) continue;
          if (!hasFlightFuel(dst, scope)) continue;

          const fuelUsed = consumeFlightFuel(dst, scope);
          if (!fuelUsed) continue;

          const durationSec = getFlightDurationSec(giant.id, r.planet.id);
          State.spaceFlights.push({
            id: State.nextId++,
            kind: 'gas_fetch',
            homePlanetId: r.planet.id,
            homeEntId: dst.id,
            srcPlanetId: null,
            srcEntId: null,
            dstPlanetId: r.planet.id,
            dstEntId: dst.id,
            fromBodyId: giant.id,
            fromSystemId: giant.systemId,
            fromGalaxyId: giant.galaxyId || 'gal_0',
            toBodyId: r.planet.id,
            toSystemId: r.planet.systemId,
            toGalaxyId: r.planet.galaxyId || 'gal_0',
            item: giant.harvestItem,
            qty: batchSize,
            carrying: 0,
            phase: 'outbound',
            progress: 0,
            durationSec,
            scope,
            fuelUsed
          });
          busyByEnt.set(dst.id, (busyByEnt.get(dst.id) || 0) + 1);
          incomingByDst.set(dst.id, (incomingByDst.get(dst.id) || 0) + batchSize);
          pendingGasFetch.set(giant.id, (pendingGasFetch.get(giant.id) || 0) + batchSize);
          dst.orbitalCd = 0.6;
          dst.active = true;

          const st = getOrCreateRouteStat(
            giant.id, giant.systemId, giant.galaxyId || 'gal_0',
            r.planet.id, r.planet.systemId, r.planet.galaxyId || 'gal_0',
            giant.harvestItem
          );
          recordFuelOnRoute(st, fuelUsed);
          break;
        }
      }
    }
  }

  // 6. Refresh live status strings on every powered Relais Orbital
  for (const { planet, ent } of allRelays) {
    if (ent.paused || !ent.powered || (planet.powerSat !== undefined && planet.powerSat < 0.35)) continue;
    const busy = busyByEnt.get(ent.id) || 0;
    const fetchingHere = fetchersBySrc.get(ent.id) || 0;
    const totalCargos = ent.cargoCount || 0;
    const fuelTotal = countInv(ent.fuelInv || {});
    const { send, recv } = ensureOrbitalLogistics(ent);
    const hasSend = send.length > 0;
    const hasRecv = recv.length > 0;
    const batchSize = ent.orbitalBatch || DEFAULT_BATCH_SIZE;
    ent.active = busy > 0 || fetchingHere > 0 || (hasRecv && (incomingByDst.get(ent.id) || 0) > 0);

    if (!hasSend && !hasRecv) {
      ent.orbitalStatus = 'Aucune ressource configurée';
    } else if (busy > 0) {
      ent.orbitalStatus = `En vol (${busy}/${totalCargos} cargos)`;
    } else if (fetchingHere > 0) {
      ent.orbitalStatus = `Collecte en cours (${fetchingHere} cargo${fetchingHere > 1 ? 's' : ''} en approche)`;
    } else if (hasRecv && (incomingByDst.get(ent.id) || 0) > 0) {
      ent.orbitalStatus = `Réception en approche (+${incomingByDst.get(ent.id)})`;
    } else if (hasRecv && countInv(ent.outInv) >= maxCap) {
      ent.orbitalStatus = 'Tampon réception plein';
    } else if (hasSend && !hasRecv && !send.some(k => (ent.inv[k] || 0) >= batchSize)) {
      const maxAvail = Math.max(0, ...send.map(k => ent.inv[k] || 0));
      ent.orbitalStatus = `Attente lot (${maxAvail}/${batchSize})`;
    } else if (totalCargos === 0 && hasSend && !hasRecv) {
      ent.orbitalStatus = 'Prêt (0 cargo ici — collecte possible par Relais réception)';
    } else if (fuelTotal === 0 && totalCargos > 0) {
      ent.orbitalStatus = 'Manque carburant (H₂ / Carb)';
    } else if (hasRecv) {
      // Explain clearly why a ready Receiver isn't currently launching
      const matchingSenders = [];
      for (const p of State.planets.values()) {
        if (p.id === planet.id) continue;
        for (const se of p.entities.values()) {
          if (se.type !== 'orbital_hub') continue;
          const sSend = ensureOrbitalLogistics(se).send;
          if (!sSend.some(k => recv.includes(k))) continue;
          matchingSenders.push({ p, se, overlap: sSend.filter(k => recv.includes(k)) });
        }
      }
      if (!matchingSenders.length) {
        const listTxt = recv.slice(0, 2).map(k => ITEMS[k]?.sym || k).join(', ');
        ent.orbitalStatus = hasSend
          ? `Envoi prêt · Aucun Relais Envoi externe pour ${listTxt}`
          : `Aucun Relais Envoi externe pour ${listTxt}`;
      } else {
        const poweredS = matchingSenders.filter(x => x.se.powered && (x.p.powerSat === undefined || x.p.powerSat >= 0.35));
        if (!poweredS.length) {
          ent.orbitalStatus = `Relais Envoi (${matchingSenders[0].p.name}) sous-alimenté`;
        } else {
          const s0 = poweredS[0];
          const bSz = Math.max(10, Math.min(s0.se.orbitalBatch || DEFAULT_BATCH_SIZE, batchSize));
          const haveS = Math.max(0, ...s0.overlap.map(k => s0.se.inv[k] || 0));
          if (haveS < bSz) {
            ent.orbitalStatus = `Attente lot sur ${s0.p.name} (${haveS}/${bSz})`;
          } else {
            const sc = getSpaceScope(s0.p.id, planet.id);
            if (sc === 'galaxy' && !interstellar) ent.orbitalStatus = 'Portée Galaxie requise (J4)';
            else if (sc === 'universe' && !intergalactic) ent.orbitalStatus = 'Portée Univers requise (J7)';
            else if (totalCargos === 0 && (s0.se.cargoCount || 0) === 0) ent.orbitalStatus = 'Aucun cargo (ni ici ni en Envoi)';
            else if (!hasFlightFuel(ent, sc) && !hasFlightFuel(s0.se, sc)) ent.orbitalStatus = `Carburant requis : ${formatFuelRule(sc)}`;
            else ent.orbitalStatus = 'Prêt à recevoir';
          }
        }
      }
    } else {
      ent.orbitalStatus = 'En attente de Relais réception';
    }
  }

  // Prune stale visual route markers (keep any route with active flights or recent activity)
  const activeRouteKeys = new Set(State.spaceFlights.map(f => `${f.fromBodyId}->${f.toBodyId}:${f.item}`));
  State.spaceRoutes = State.spaceRoutes.filter(r =>
    activeRouteKeys.has(r.key) || (State.tick - r.lastTick) < 1200
  );
}

/**
 * Returns live & historical statistics for every active or past interplanetary route.
 */
export function getSpaceRouteSummaries() {
  const simSec = State.tick * FIXED_DT;
  const cutoff = simSec - ROUTE_WINDOW_SEC;
  const flightsByKey = new Map();

  for (const f of (State.spaceFlights || [])) {
    const key = `${f.fromBodyId}->${f.toBodyId}:${f.item}`;
    if (!flightsByKey.has(key)) flightsByKey.set(key, []);
    flightsByKey.get(key).push(f);
  }

  const rows = [];
  const statsMap = State.spaceRouteStats || {};
  for (const st of Object.values(statsMap)) {
    const activeList = flightsByKey.get(st.key) || [];
    const recent = (st.recentDeliveries || []).filter(d => d.t >= cutoff);
    const recentSum = recent.reduce((acc, d) => acc + d.qty, 0);
    const windowMin = ROUTE_WINDOW_SEC / 60;
    const avgPerMin = Math.round(recentSum / windowMin);
    const oneWaySec = getFlightDurationSec(st.fromBodyId, st.toBodyId);
    const fromBody = getBody(st.fromBodyId);
    const toBody = getBody(st.toBodyId);
    const fuelParts = Object.entries(st.fuelSpent || {})
      .filter(([, q]) => q > 0)
      .map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`);

    rows.push({
      key: st.key,
      fromBodyId: st.fromBodyId,
      toBodyId: st.toBodyId,
      fromName: fromBody?.name || st.fromBodyId,
      toName: toBody?.name || st.toBodyId,
      item: st.item,
      scope: st.scope || getSpaceScope(st.fromBodyId, st.toBodyId),
      activeFlights: activeList.length,
      inTransitQty: activeList.reduce((acc, f) => acc + (f.carrying || (f.phase === 'outbound' ? f.qty : 0)), 0),
      oneWaySec,
      roundTripSec: oneWaySec * 2,
      avgPerMin,
      totalDelivered: st.totalDelivered || 0,
      tripsCompleted: st.tripsCompleted || 0,
      fuelSpentText: fuelParts.length ? fuelParts.join(' · ') : '—',
      fuelRuleText: formatFuelRule(st.scope || getSpaceScope(st.fromBodyId, st.toBodyId))
    });
  }

  rows.sort((a, b) => (b.activeFlights - a.activeFlights) || (b.avgPerMin - a.avgPerMin) || (b.totalDelivered - a.totalDelivered));
  return rows;
}
