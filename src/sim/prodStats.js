/* Rolling 60-Second Production & Consumption Telemetry (per Planet & Global Empire) */

const BUCKETS = 60;

export function createProdStats() {
  return {
    curSec: 0,
    prod: {}, // itemId -> Int32Array/Array(60)
    cons: {}  // itemId -> Int32Array/Array(60)
  };
}

function advanceBuckets(stats, sec) {
  if (!stats) return;
  if (stats.curSec === 0) {
    stats.curSec = sec;
    return;
  }
  const diff = sec - stats.curSec;
  if (diff <= 0) return;
  const clearCount = Math.min(BUCKETS, diff);
  for (const map of [stats.prod, stats.cons]) {
    for (const arr of Object.values(map)) {
      for (let i = 1; i <= clearCount; i++) {
        arr[(stats.curSec + i) % BUCKETS] = 0;
      }
    }
  }
  stats.curSec = sec;
}

function getBucketArr(map, itemId) {
  if (!map[itemId]) map[itemId] = new Array(BUCKETS).fill(0);
  return map[itemId];
}

export function stepProdStats(stats, simSec) {
  advanceBuckets(stats, Math.floor(simSec));
}

export function recordProd(stats, itemId, qty, simSec) {
  if (!stats || !itemId || !qty) return;
  const sec = Math.floor(simSec);
  advanceBuckets(stats, sec);
  const arr = getBucketArr(stats.prod, itemId);
  arr[sec % BUCKETS] += qty;
}

export function recordCons(stats, itemId, qty, simSec) {
  if (!stats || !itemId || !qty) return;
  const sec = Math.floor(simSec);
  advanceBuckets(stats, sec);
  const arr = getBucketArr(stats.cons, itemId);
  arr[sec % BUCKETS] += qty;
}

/**
 * Computes per-minute rates and 12-point sparkline (each point = 5s window)
 * for one planet's stats or an array of planets (Global Empire).
 */
export function summarizeProdStats(statsList, simSec) {
  const sec = Math.floor(simSec);
  const itemSet = new Set();
  for (const st of statsList) {
    if (!st) continue;
    advanceBuckets(st, sec);
    for (const k of Object.keys(st.prod)) itemSet.add(k);
    for (const k of Object.keys(st.cons)) itemSet.add(k);
  }

  const rows = [];
  for (const itemId of itemSet) {
    let prodTotal = 0;
    let consTotal = 0;
    const sparkProd = new Array(12).fill(0);
    const sparkCons = new Array(12).fill(0);

    for (const st of statsList) {
      if (!st) continue;
      const pArr = st.prod[itemId];
      const cArr = st.cons[itemId];
      for (let ago = 0; ago < BUCKETS; ago++) {
        const idx = ((sec - ago) % BUCKETS + BUCKETS) % BUCKETS;
        const bin = 11 - Math.floor(ago / 5);
        if (pArr) {
          prodTotal += pArr[idx];
          sparkProd[bin] += pArr[idx];
        }
        if (cArr) {
          consTotal += cArr[idx];
          sparkCons[bin] += cArr[idx];
        }
      }
    }

    if (prodTotal === 0 && consTotal === 0) continue;
    rows.push({
      itemId,
      prodPerMin: prodTotal,
      consPerMin: consTotal,
      netPerMin: prodTotal - consTotal,
      sparkProd,
      sparkCons
    });
  }

  rows.sort((a, b) => (b.prodPerMin + b.consPerMin) - (a.prodPerMin + a.consPerMin));
  return rows;
}
