export const routes = ['harbour', 'marina', 'mouats-boardwalk', 'fulford', 'fulford-lineup', 'grand-banks-42'];
export const viewport = { width: 1920, height: 1080 };
export const rounds = 3;

function quantile(values, q) {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.ceil(q * ordered.length) - 1];
}
const median = values => quantile(values, 0.5);
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;

export function summarize({ rows, interactive, detail }) {
  if (rows.length < 118 || rows.length > 120) throw Error('Invalid sample count');
  const gaps = [];
  const pixels = [];
  for (const [i, row] of rows.entries()) {
    const { width, height, start, cpu, draws } = row;
    if (![width, height, start, cpu, draws].every(Number.isFinite) ||
        Math.min(width, height, draws) <= 0 || cpu < 0 || (i && start <= rows[i - 1].start))
      throw Error('Invalid motion sample');
    if (i) gaps.push(start - rows[i - 1].start);
    pixels.push(width * height / (viewport.width * viewport.height));
  }
  const metrics = {
    interactive, detail,
    cpu95: quantile(rows.map(row => row.cpu), .95),
    maxGap: Math.max(...gaps), gap95: quantile(gaps, .95), gap99: quantile(gaps, .99), meanGap: mean(gaps),
    over33: gaps.filter(ms => ms > 33.34).length,
    over50: gaps.filter(ms => ms > 50).length,
    meanDraws: mean(rows.map(row => row.draws)),
    lostPixels: 1 - mean(pixels), worstLoss: 1 - Math.min(...pixels),
  };
  if (!Object.values(metrics).every(Number.isFinite)) throw Error('Missing timing mark');
  return metrics;
}

// Require both a practical absolute change and a relative change within
// the SAME pair. Neither a different route nor an outlier can cancel it.
const tolerance = {
  interactive: [100, .20], detail: [300, .20],
  cpu95: [1.5, .15], meanGap: [1.5, .10], gap95: [4, .15], gap99: [10, .25],
  maxGap: [20, .35], over33: [4, 0], over50: [2, 0], meanDraws: [15, .15],
  lostPixels: [.02, 0], worstLoss: [.02, 0],
};

export function compare(pairs) {
  if (pairs.length !== rounds) throw Error('Incomplete comparison');
  const results = {};
  for (const key of Object.keys(pairs[0].base)) {
    const [absolute, relative] = tolerance[key];
    const base = pairs.map(p => p.base[key]);
    const candidate = pairs.map(p => p.candidate[key]);
    if (![...base, ...candidate].every(Number.isFinite)) throw Error('Missing metric ' + key);
    const worse = candidate.filter((value, i) => value - base[i] > Math.max(absolute, base[i] * relative));
    results[key] = { base: median(base), candidate: median(candidate), worse: worse.length };
  }
  // A single large interruption can fall above p99 on a 120-step run.
  // Mark the comparison inconclusive even if the reference was interrupted.
  results.maxGap.peak = Math.max(...pairs.flatMap(p => [p.base.maxGap, p.candidate.maxGap]));
  return results;
}

export function blockers(metrics) {
  const failed = Object.keys(metrics).filter(key => metrics[key].worse >= 2);
  if (metrics.maxGap.peak > 250) failed.push('interrupted (>250 ms)');
  return failed;
}
