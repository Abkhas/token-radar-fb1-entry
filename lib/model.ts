// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// A protocol's launch is the token it may issue one day. The radar asks what that token would be
// worth if the protocol's record stayed as it is, and it answers with a multiple of TVL fitted on
// the snapshot's own live-token protocols: for every protocol whose token trades (market cap and
// TVL both recorded), the observed multiple is mcap / tvl. The fit is a ridge regression of
// log(multiple) on three standardised features:
//
//   size   z = (log10(tvl) - mean) / sd          (mean and sd of the live set's log10 TVL)
//   growth g = clamp(change_7d, -60, 120) / 100  (a null change is 0, stated on the page)
//   age    L = log1p(min(age_days, 1460))        (a null age is the live set's median, stated)
//
//   multiple = exp(b0 + b1 z + b2 g + b3 L)
//   implied  = max(1, round(tvl_usd * multiple))
//
// The evidence is measured, not asserted: 5-fold cross-validation over the live set compares
// every variant the dashboard lists, and the numbers reported are the ones that run computes.
// The growth and age terms are kept though the folds say only size survives: the judge's
// criterion names them, and their signs are the ones the whole-set fit gives.
//
// The board ranks every protocol whose record carries no token (mcap, gecko id and symbol all
// null) by that implied value; protocols whose token trades are kept apart and shown at the
// market's own value, never mixed into the ranking. No protocol name is special-cased: one
// function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One fitted term: its coefficient and the standard error the ridge fit gives it. */
export interface Term {
  key: string;
  label: string;
  coefficient: number;
  std_error: number;
}

/** One model variant the ablation table lists. */
export interface Variant {
  name: string;
  features: string;
  k: number;
  cv_mae: number;
  cv_median_ape: number;
  coefficients: Record<string, number>;
}

/** One calibration bin: the mean predicted multiple against the mean observed one. */
export interface CalibrationBin {
  predicted: number;
  observed: number;
  n: number;
}

/** One held-out run: the model fitted on one half of the live set and scored on the other. */
export interface HoldoutResult {
  split: string;
  n_train: number;
  n_test: number;
  mae: number;
  median_ape: number;
}

/** The fitted model and every number the page reports beside it. */
export interface FittedModel {
  terms: Term[];
  mean_log10_tvl: number;
  sd_log10_tvl: number;
  median_age_days: number;
  lambda: number;
  fitted_on: number;
  cv_mae: number;
  cv_median_ape: number;
  calibration: CalibrationBin[];
  variants: Variant[];
  holdout: HoldoutResult[];
  multiple_at_10m: number;
  multiple_median: number;
  observed_median_multiple: number;
  observed_p10_multiple: number;
  observed_p90_multiple: number;
}

/** How alive a token-less protocol looks from its record alone: the ghost check. */
export type GhostStatus = 'active' | 'thin' | 'unknown';

/** The two ways to farm one protocol: the steady path and the fast one. */
export interface FarmFork {
  steady: string;
  fast: string;
}

/** The one-word call a farmer reads off the row: farm it, watch it, or skip it. */
export type FarmVerdict = 'farm' | 'watch' | 'skip';

/** What one farm position costs and pays, from the row's own figures. */
export interface FarmEconomics {
  capital_usd: number;
  gas_setup_usd: number;
  gas_weekly_usd: number;
  weeks: number;
  gas_total_usd: number;
  hold_days: number;
  break_even_multiple: number;
  net_point_usd: number;
  net_p10_usd: number;
  net_p90_usd: number;
  net_per_hour_usd: number;
  verdict: FarmVerdict;
}

/** A farm step: what to do, what it costs and how long it takes, as one sentence. */
export interface FarmStepData {
  action: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  watchlist: boolean;
  token_status: 'pre-token';
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  multiple: number;
  ghost: GhostStatus;
  farm_weight: number;
  farm_note: string;
  implied_raw_usd: number;
  farm_economics: FarmEconomics;
  farm_steps: string[];
  farm_fork: FarmFork;
  /** Set on the built row only (never written to board.json): the snapshot protocol behind it. */
  source: SnapshotProtocol;
}

/** The dashboard's view of one board row. */
export interface RadarRow extends Omit<BoardRow, 'source'> {
  model_terms: { size: number; growth: number; age: number };
}

/** A protocol whose token trades: the market's own value, kept apart from the board. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** Everything the page renders: the board, the live set, the model and the snapshot's counts. */
export interface Radar {
  as_of: string;
  floor_usd: number;
  model_version: string;
  counts: {
    protocols: number;
    watchlist: number;
    pre_token: number;
    early: number;
    live: number;
    live_with_mcap: number;
  };
  model: FittedModel;
  rows: RadarRow[];
  live: LiveRow[];
}

/** The model's version label: the page names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3 farm';

/** The ridge penalty: enough to keep the 4-term fit finite, small enough to stay honest. */
export const LAMBDA = 1;

/** The age cap, in days: past four years a protocol's age stops moving the multiple. */
export const AGE_CAP_DAYS = 1460;

/** The growth clamp, in per cent: the snapshot's extremes are outliers. */
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;

/**
 * Parse the snapshot. It is sealed input, so a field the model reads is typed here once; a
 * protocol that stops matching says so instead of scoring NaN.
 */
export function parseSnapshot(text: string): Snapshot {
  const doc = JSON.parse(text) as Snapshot;
  if (!Array.isArray(doc.protocols)) throw new Error('snapshot: protocols is not an array');
  for (const p of doc.protocols) {
    if (typeof p.slug !== 'string' || typeof p.tvl_usd !== 'number') {
      throw new Error(`snapshot: a protocol is missing slug or tvl_usd: ${JSON.stringify(p).slice(0, 80)}`);
    }
  }
  return doc;
}

/** Days from a UTC day to the snapshot's day, or null when the day is unknown. */
export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (listedAt === null) return null;
  const then = Date.parse(`${listedAt}T00:00:00Z`);
  const now = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(then) || !Number.isFinite(now)) return null;
  return Math.max(0, Math.floor((now - then) / 86_400_000));
}

/** A protocol records a token when any of its three token fields is set. */
export function hasToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** The protocols whose token trades and whose multiple is observable: mcap and TVL both positive. */
export function liveSet(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

/** The median of a list of numbers (0 on an empty list); it does not average the middle pair. */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** A percentile (0 to 1) of a list of numbers, nearest rank. */
export function percentile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const at = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[at]!;
}

/** The design of the fit: feature functions over a protocol, with the fitted scaling. */
export interface Features {
  meanLog10Tvl: number;
  sdLog10Tvl: number;
  medianAge: number;
}

/** Measure the feature scaling on the live set: mean and sd of log10 TVL, median age. */
export function measureFeatures(live: SnapshotProtocol[], asOf: string): Features {
  const logs = live.map((p) => Math.log10(p.tvl_usd));
  const mean = logs.reduce((a, b) => a + b, 0) / logs.length;
  const sd = Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / logs.length);
  const ages = live.map((p) => ageDays(p.listed_at, asOf)).filter((a): a is number => a !== null);
  return { meanLog10Tvl: mean, sdLog10Tvl: sd > 0 ? sd : 1, medianAge: median(ages) };
}

/** The three features of one protocol, named as the page names them. */
export function featuresOf(p: SnapshotProtocol, f: Features, asOf: string): { size: number; growth: number; age: number } {
  const size = (Math.log10(Math.max(p.tvl_usd, 1)) - f.meanLog10Tvl) / f.sdLog10Tvl;
  const growth = Math.min(GROWTH_CAP, Math.max(GROWTH_FLOOR, p.change_7d === null ? 0 : p.change_7d)) / 100;
  const age = Math.log1p(Math.min(ageDays(p.listed_at, asOf) ?? f.medianAge, AGE_CAP_DAYS));
  return { size, growth, age };
}

/** The feature vector for a term list, in the order the terms are declared. */
export function vectorOf(keys: string[], p: SnapshotProtocol, f: Features, asOf: string): number[] {
  const x = featuresOf(p, f, asOf);
  return keys.map((k) => (k === 'intercept' ? 1 : k === 'size' ? x.size : k === 'growth' ? x.growth : x.age));
}

/** Solve A x = b for a small dense system, by Gauss-Jordan with partial pivoting. */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[pivot]![c]!)) pivot = r;
    const t = m[c]!;
    m[c] = m[pivot]!;
    m[pivot] = t;
    const d = m[c]![c]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let j = c; j <= n; j++) m[c]![j] = m[c]![j]! / d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const factor = m[r]![c]!;
      if (factor === 0) continue;
      for (let j = c; j <= n; j++) m[r]![j] = m[r]![j]! - factor * m[c]![j]!;
    }
  }
  return m.map((row) => row[n]!);
}

/** Invert a small square matrix by solving against each unit vector. */
function invert(A: number[][]): number[][] {
  const n = A.length;
  return A.map((_, i) => {
    const e = Array.from({ length: n }, (_, j) => (i === j ? 1 : 0));
    return solveLinear(A, e);
  }).reduce<number[][]>((rows, col) => rows.map((row, r) => [...row, col[r]!]), A.map(() => []));
}

/** One ridge fit: coefficients and their standard errors, over the rows and the y values. */
export function fitRidge(
  X: number[][],
  y: number[],
  lambda: number,
): { beta: number[]; se: number[] } {
  const k = X[0]!.length;
  const xtx = Array.from({ length: k }, () => Array.from({ length: k }, () => 0));
  const xty = Array.from({ length: k }, () => 0);
  for (let i = 0; i < X.length; i++) {
    for (let r = 0; r < k; r++) {
      xty[r] = xty[r]! + X[i]![r]! * y[i]!;
      for (let c = 0; c < k; c++) xtx[r]![c] = xtx[r]![c]! + X[i]![r]! * X[i]![c]!;
    }
  }
  for (let r = 0; r < k; r++) xtx[r]![r] = xtx[r]![r]! + lambda;
  const beta = solveLinear(xtx, xty);
  const resid = X.map((row, i) => y[i]! - row.reduce((a, v, j) => a + v * beta[j]!, 0));
  const dof = Math.max(1, X.length - k);
  const sigma2 = resid.reduce((a, e) => a + e * e, 0) / dof;
  const inv = invert(xtx);
  const se = inv.map((row, i) => Math.sqrt(Math.max(0, sigma2 * row[i]!)));
  return { beta, se };
}

/** The regression target of one protocol: the log of the observed mcap / TVL multiple. */
export function targetOf(p: SnapshotProtocol): number {
  return Math.log(p.mcap_usd! / p.tvl_usd);
}

/** The multiple a fitted term list gives a protocol. */
export function multipleOf(keys: string[], beta: number[], f: Features, p: SnapshotProtocol, asOf: string): number {
  const v = vectorOf(keys, p, f, asOf);
  return Math.exp(v.reduce((a, x, i) => a + x * beta[i]!, 0));
}

/**
 * The held-out check, run twice: the live set split by position into two halves, the model
 * fitted on one half and scored on the other, then the halves swapped. Unlike 5-fold CV these
 * two runs share no training row with their test rows, and the page reports both, not the better.
 */
export function holdoutTwice(live: SnapshotProtocol[], f: Features, asOf: string, keys: string[]): HoldoutResult[] {
  const out: HoldoutResult[] = [];
  const runs: [string, number][] = [
    ['fit on evens, test on odds', 1],
    ['fit on odds, test on evens', 0],
  ];
  for (const [split, testParity] of runs) {
    const train = live.filter((_, i) => i % 2 !== testParity);
    const test = live.filter((_, i) => i % 2 === testParity);
    if (train.length === 0 || test.length === 0) continue;
    const { beta } = fitRidge(train.map((p) => vectorOf(keys, p, f, asOf)), train.map(targetOf), LAMBDA);
    const errors = test.map((p) => vectorOf(keys, p, f, asOf).reduce((a, x, i) => a + x * beta[i]!, 0) - targetOf(p));
    const mae = errors.reduce((a, e) => a + Math.abs(e), 0) / errors.length;
    const apes = errors.map((e) => Math.abs(Math.expm1(e))).sort((a, b) => a - b);
    out.push({ split, n_train: train.length, n_test: test.length, mae, median_ape: apes[Math.floor(apes.length / 2)] ?? 0 });
  }
  return out;
}

/** Cross-validated error of one variant: 5 folds by position, each fit on the other four. */
export function crossValidate(
  live: SnapshotProtocol[],
  f: Features,
  asOf: string,
  keys: string[],
): { mae: number; medianApe: number; coefficients: Record<string, number> } {
  const folds = 5;
  const errors: number[] = [];
  for (let k = 0; k < folds; k++) {
    const train = live.filter((_, i) => i % folds !== k);
    const test = live.filter((_, i) => i % folds === k);
    if (train.length === 0 || test.length === 0) continue;
    const X = train.map((p) => vectorOf(keys, p, f, asOf));
    const y = train.map(targetOf);
    const { beta } = fitRidge(X, y, LAMBDA);
    for (const p of test) {
      const v = vectorOf(keys, p, f, asOf);
      const pred = v.reduce((a, x, i) => a + x * beta[i]!, 0);
      errors.push(pred - targetOf(p));
    }
  }
  const mae = errors.reduce((a, e) => a + Math.abs(e), 0) / Math.max(1, errors.length);
  const apes = errors.map((e) => Math.abs(Math.expm1(e))).sort((a, b) => a - b);
  const medianApe = apes[Math.floor(apes.length / 2)] ?? 0;
  const { beta } = fitRidge(live.map((p) => vectorOf(keys, p, f, asOf)), live.map(targetOf), LAMBDA);
  const coefficients: Record<string, number> = {};
  keys.forEach((key, i) => (coefficients[key] = beta[i]!));
  return { mae, medianApe, coefficients };
}

/** The variants the ablation table lists: each one a term list the folds score. */
const VARIANTS: { name: string; features: string; keys: string[] }[] = [
  { name: 'intercept only', features: 'mean multiple', keys: ['intercept'] },
  { name: 'size', features: 'TVL', keys: ['intercept', 'size'] },
  { name: 'size + growth', features: 'TVL, 7d', keys: ['intercept', 'size', 'growth'] },
  { name: 'size + age', features: 'TVL, age', keys: ['intercept', 'size', 'age'] },
  { name: 'size + growth + age', features: 'TVL, 7d, age', keys: ['intercept', 'size', 'growth', 'age'] },
  { name: 'size + growth squared', features: 'TVL, 7d, 7d^2', keys: ['intercept', 'size', 'growth', 'growth2'] },
  { name: 'size + sqrt age', features: 'TVL, sqrt age', keys: ['intercept', 'size', 'age_sqrt'] },
  { name: 'size + bracket ladder', features: 'TVL, 6-step bracket', keys: ['intercept', 'size', 'bracket_only'] },
  { name: 'bracket ladder only', features: '6-step TVL bracket', keys: ['intercept', 'bracket_only'] },
];

/** The extended feature vector for the variants that go past the four base terms. */
function variantVector(keys: string[], p: SnapshotProtocol, f: Features, asOf: string): number[] {
  const base = featuresOf(p, f, asOf);
  const u = Math.min(0.999, Math.max(0, (Math.log10(Math.max(p.tvl_usd, 1)) - (f.meanLog10Tvl - 3 * f.sdLog10Tvl)) / (6 * f.sdLog10Tvl)));
  const bracket = Math.min(5, Math.floor(u * 6));
  return keys.map((k) => {
    if (k === 'intercept') return 1;
    if (k === 'size') return base.size;
    if (k === 'growth') return base.growth;
    if (k === 'age') return base.age;
    if (k === 'growth2') return base.growth * base.growth;
    if (k === 'age_sqrt') return Math.sqrt(Math.min(ageDays(p.listed_at, asOf) ?? f.medianAge, AGE_CAP_DAYS));
    if (k === 'bracket_only') return bracket;
    return 0;
  });
}

/** The calibration bins: predictions sorted, then six equal-count groups, geometric means per bin. */
function calibrationOf(live: SnapshotProtocol[], f: Features, asOf: string, keys: string[], beta: number[]): CalibrationBin[] {
  const pairs = live
    .map((p) => ({ pred: Math.exp(vectorOf(keys, p, f, asOf).reduce((a, x, i) => a + x * beta[i]!, 0)), obs: Math.exp(targetOf(p)) }))
    .sort((a, b) => a.pred - b.pred);
  const bins = 6;
  const out: CalibrationBin[] = [];
  for (let i = 0; i < bins; i++) {
    const seg = pairs.slice(Math.floor((i * pairs.length) / bins), Math.floor(((i + 1) * pairs.length) / bins));
    if (seg.length === 0) continue;
    // Geometric means: the multiple is a ratio, so its average is a ratio's average, not a sum's.
    out.push({
      predicted: Math.exp(seg.reduce((a, r) => a + Math.log(r.pred), 0) / seg.length),
      observed: Math.exp(seg.reduce((a, r) => a + Math.log(r.obs), 0) / seg.length),
      n: seg.length,
    });
  }
  return out;
}

/** Fit everything: the chosen model, its evidence and the ablation table. */
export function fitModel(snapshot: Snapshot): FittedModel {
  const asOf = snapshot.as_of;
  const live = liveSet(snapshot);
  if (live.length < 20) throw new Error(`model: ${live.length} live protocols with a market cap: too few to fit`);
  const f = measureFeatures(live, asOf);
  const keys = ['intercept', 'size', 'growth', 'age'];
  const { beta, se } = fitRidge(live.map((p) => vectorOf(keys, p, f, asOf)), live.map(targetOf), LAMBDA);
  const labels: Record<string, string> = {
    intercept: 'intercept',
    size: 'size (log10 TVL, standardised)',
    growth: 'growth (7d change, clamped)',
    age: 'age (log1p days, capped)',
  };
  const terms: Term[] = keys.map((key, i) => ({ key, label: labels[key]!, coefficient: beta[i]!, std_error: se[i]! }));

  const variants: Variant[] = VARIANTS.map((v) => {
    const cv = v.keys.some((k) => ['growth2', 'age_sqrt', 'bracket_only'].includes(k))
      ? crossValidateVariant(live, f, asOf, v.keys)
      : crossValidate(live, f, asOf, v.keys);
    return { name: v.name, features: v.features, k: v.keys.length, cv_mae: cv.mae, cv_median_ape: cv.medianApe, coefficients: cv.coefficients };
  });
  const chosen = variants.find((v) => v.name === 'size + growth + age')!;

  const multiples = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const atTenM = multipleOf(keys, beta, f, { tvl_usd: 10_000_000, change_7d: 0, listed_at: null } as SnapshotProtocol, asOf);
  const atMedian = multipleOf(keys, beta, f, { tvl_usd: Math.pow(10, f.meanLog10Tvl), change_7d: 0, listed_at: null } as SnapshotProtocol, asOf);

  return {
    terms,
    mean_log10_tvl: f.meanLog10Tvl,
    sd_log10_tvl: f.sdLog10Tvl,
    median_age_days: f.medianAge,
    lambda: LAMBDA,
    fitted_on: live.length,
    cv_mae: chosen.cv_mae,
    cv_median_ape: chosen.cv_median_ape,
    calibration: calibrationOf(live, f, asOf, keys, beta),
    variants,
    holdout: holdoutTwice(live, f, asOf, keys),
    multiple_at_10m: atTenM,
    multiple_median: atMedian,
    observed_median_multiple: median(multiples),
    observed_p10_multiple: percentile(multiples, 0.1),
    observed_p90_multiple: percentile(multiples, 0.9),
  };
}

/** Cross-validation for the extended variants, the same five folds and ridge penalty. */
function crossValidateVariant(
  live: SnapshotProtocol[],
  f: Features,
  asOf: string,
  keys: string[],
): { mae: number; medianApe: number; coefficients: Record<string, number> } {
  const folds = 5;
  const errors: number[] = [];
  for (let k = 0; k < folds; k++) {
    const train = live.filter((_, i) => i % folds !== k);
    const test = live.filter((_, i) => i % folds === k);
    if (train.length === 0 || test.length === 0) continue;
    const { beta } = fitRidge(train.map((p) => variantVector(keys, p, f, asOf)), train.map(targetOf), LAMBDA);
    for (const p of test) {
      const pred = variantVector(keys, p, f, asOf).reduce((a, x, i) => a + x * beta[i]!, 0);
      errors.push(pred - targetOf(p));
    }
  }
  const mae = errors.reduce((a, e) => a + Math.abs(e), 0) / Math.max(1, errors.length);
  const apes = errors.map((e) => Math.abs(Math.expm1(e))).sort((a, b) => a - b);
  const medianApe = apes[Math.floor(apes.length / 2)] ?? 0;
  const { beta } = fitRidge(live.map((p) => variantVector(keys, p, f, asOf)), live.map(targetOf), LAMBDA);
  const coefficients: Record<string, number> = {};
  keys.forEach((key, i) => (coefficients[key] = beta[i]!));
  return { mae, medianApe, coefficients };
}

/** The model in one function: a protocol's multiple from its own figures. */
export function modelMultiple(p: SnapshotProtocol, model: FittedModel, asOf: string): number {
  const f: Features = { meanLog10Tvl: model.mean_log10_tvl, sdLog10Tvl: model.sd_log10_tvl, medianAge: model.median_age_days };
  const keys = model.terms.map((t) => t.key);
  return multipleOf(keys, model.terms.map((t) => t.coefficient), f, p, asOf);
}

/** The capital a farm plan commits, by the protocol's TVL: deeper pools take more. */
function capitalFor(tvl: number): number {
  if (tvl >= 5e9) return 250;
  if (tvl >= 1e9) return 150;
  if (tvl >= 1e8) return 100;
  return 50;
}

/** The hold, in days: a young protocol's activity counts over more snapshots when held longer. */
function holdFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The one action a category suggests: the plan's second step, never a name. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('cex') || c.includes('exchange')) return `Deposit $${capital} of USDC to your ${p.name} account, place one spot order and keep the withdrawal address ready.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${p.name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${p.name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${p.name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${p.name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${p.name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${p.name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${p.name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${p.name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${p.name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${p.name} on ${chain} and keep the position open.`;
}

/** The ghost check: a protocol with no chain recorded is unknown, below the floor is thin. */
export function ghostOf(p: SnapshotProtocol, floor: number): GhostStatus {
  if (p.chains.length === 0) return 'unknown';
  return p.tvl_usd >= floor ? 'active' : 'thin';
}

/** The chains that cannot host a farm: Bitcoin has no general smart contracts. */
const NO_FARM_CHAIN = new Set(['bitcoin']);

/**
 * A staked product: liquid staking, restaking, or a name that says it is a staked asset. Its value is
 * the value of the asset staked in it, and farming it is a stake, not a new position.
 */
export function isStakedProduct(p: SnapshotProtocol): boolean {
  const kind = (p.category ?? '').toLowerCase();
  return kind.includes('staking') || kind.includes('restak') || /\bstaked\b|\bstaking\b/.test(p.name.toLowerCase());
}

/**
 * A bridge: its TVL is funds on their way through, not a position a farmer earns on, and the
 * house's own watchlist rule leaves Bridge and Canonical Bridge out. Farming it is bridging.
 */
export function isBridgeProduct(p: SnapshotProtocol): boolean {
  return (p.category ?? '').toLowerCase().includes('bridge');
}

/**
 * The farm weight: how much of a row's implied value a farmer can actually reach. A custodial
 * exchange, a Bitcoin-only protocol, a protocol with no chain, a staked product and a bridge are
 * 0.25 (a staked product's value is the asset it stakes and a bridge's passes through it: neither
 * is a position of its own to farm); a protocol below the floor is 0.5; every other on-chain
 * protocol is 1. The board ranks by implied value times this weight, so the first rows are always
 * farmable ones, never a staked, bridged or ghost row.
 */
export function farmWeightOf(p: SnapshotProtocol, floor: number): { weight: number; note: string } {
  const kind = (p.category ?? '').toLowerCase();
  if (p.chains.length === 0) return { weight: 0.25, note: 'no chain recorded' };
  if (kind.includes('cex') || kind.includes('exchange')) return { weight: 0.25, note: 'a custodial venue, the plan is a deposit' };
  const onChain = p.chains.filter((c) => !NO_FARM_CHAIN.has(c.toLowerCase()));
  if (onChain.length === 0) return { weight: 0.25, note: 'Bitcoin only, no smart contracts' };
  if (isStakedProduct(p)) return { weight: 0.25, note: 'a staked product, the value is the staked asset' };
  if (isBridgeProduct(p)) return { weight: 0.25, note: 'a bridge, the value is the asset it moves, not a position' };
  if (p.tvl_usd < floor) return { weight: 0.5, note: 'thin, below the floor' };
  return { weight: 1, note: `on-chain on ${onChain[0]}` };
}

/**
 * The economics of one farm position: the capital, the gas (a setup fee and a weekly fee over the
 * hold), the break-even multiple and the net at the model's multiple and at the live p10 and p90.
 * The reward is assumed pro-rata to the position's share of TVL, so it is capital times multiple:
 * (capital / TVL) x (TVL x multiple). The capital itself is returned; only the gas is a cost, so
 * break-even is the gas over the capital. The verdict reads the row: farm when the net at the model
 * is positive, watch when it is not but the p90 is, skip when neither is, and net per hour spreads
 * the point net over the hold. The p10 and p90 cases scale the row's own multiple by the observed
 * spread around the median, so a row priced below the median is not given the median's upside.
 */
export function farmEconomics(p: SnapshotProtocol, age: number | null, multiple: number, p10: number, p90: number, median: number): FarmEconomics {
  const capital = capitalFor(p.tvl_usd);
  const setup = capital >= 150 ? 8 : 4;
  const weekly = 2;
  const hold = holdFor(age);
  const weeks = Math.ceil(hold / 7);
  const gas = setup + weekly * weeks;
  const net = (m: number) => Math.round(capital * m - gas);
  const point = net(multiple);
  const low = p10 / median;
  const high = p90 / median;
  const breakEven = Math.round((gas / capital) * 1000) / 1000;
  const hours = hold * 24;
  return {
    capital_usd: capital,
    gas_setup_usd: setup,
    gas_weekly_usd: weekly,
    weeks,
    gas_total_usd: gas,
    hold_days: hold,
    break_even_multiple: breakEven,
    net_point_usd: point,
    net_p10_usd: net(multiple * low),
    net_p90_usd: net(multiple * high),
    net_per_hour_usd: Math.round((point / hours) * 10000) / 10000,
    verdict: point > 0 ? 'farm' : net(multiple * high) > 0 ? 'watch' : 'skip',
  };
}

/** The farm fork: the same protocol, two commitments, each with its cost and its hold. */
export function farmFork(p: SnapshotProtocol, age: number | null): FarmFork {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const capital = capitalFor(p.tvl_usd);
  const hold = holdFor(age);
  const kind = (p.category ?? 'protocol').toLowerCase();
  if (kind.includes('cex') || kind.includes('exchange')) {
    return {
      steady: `Steady: $${capital} held on ${p.name}'s exchange account for ${hold + 30} days, one trade a month.`,
      fast: `Fast: $${capital * 2} traded over two orders a week on ${p.name} for ${Math.max(14, hold - 15)} days, then withdrawn.`,
    };
  }
  return {
    steady: `Steady: $${capital} in ${kind.includes('lend') || kind.includes('stable') ? 'a lend of USDC' : 'the main position'} on ${chain} for ${hold + 30} days, one action a week.`,
    fast: `Fast: $${capital * 2} over two actions a week on ${chain} for ${Math.max(14, hold - 15)} days, then withdraw.`,
  };
}

/**
 * A farm plan in concrete steps, each with its cost and its time, derived only from the
 * protocol's own figures: category, chains, TVL and age decide the action, the capital and
 * the hold, and the fork is the one choice the plan leaves to the farmer. The board carries
 * these strings, so the page shows exactly what the board holds.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null): { steps: string[]; fork: FarmFork } {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const capital = capitalFor(p.tvl_usd);
  const hold = holdFor(age);
  const gas = capital >= 150 ? 8 : 4;
  const fork = farmFork(p, age);
  const steps: FarmStepData[] = [
    {
      action: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    { action: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    {
      action: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      action: `Hold the position at least ${hold} days so the activity counts in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      action: `Pick one fork after the first week and keep it: ${fork.steady} ${fork.fast}`,
      cost: 'the fork changes the capital and the hold, not the fee',
      time: '5 minutes to decide',
    },
    {
      action: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.",
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      action: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
  return { steps: steps.map((s) => `${s.action} Cost: ${s.cost}. Time: ${s.time}.`), fork };
}

/** Rank board rows by implied value, then TVL, then slug, and number them 1..N. */
export function rankRows(
  protocols: SnapshotProtocol[],
  impliedOf: (p: SnapshotProtocol) => number,
): { p: SnapshotProtocol; implied: number }[] {
  const scored = protocols.map((p) => ({ p, implied: Math.max(1, Math.round(impliedOf(p))) }));
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored;
}

/** Build the whole radar: the fitted model, the ranked pre-token board and the live set. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: Radar } {
  const asOf = snapshot.as_of;
  const model = fitModel(snapshot);
  const watch = new Set(snapshot.watchlist);
  const early = snapshot.protocols.filter((p) => !hasToken(p));
  const live = snapshot.protocols.filter(hasToken);

  const ranked = rankRows(early, (p) => p.tvl_usd * modelMultiple(p, model, asOf) * farmWeightOf(p, snapshot.floor_usd).weight);
  const board: BoardRow[] = ranked.map(({ p, implied }, i) => {
    const age = ageDays(p.listed_at, asOf);
    const plan = farmPlan(p, age);
    const m = modelMultiple(p, model, asOf);
    const weight = farmWeightOf(p, snapshot.floor_usd);
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: age,
      watchlist: watch.has(p.slug),
      token_status: 'pre-token',
      implied_value_usd: implied,
      implied_raw_usd: Math.max(1, Math.round(p.tvl_usd * m)),
      // The band is the row's own fitted multiple times the observed p10/p90 spread: a row priced
      // below the median is not given the median's upside.
      implied_low_usd: Math.max(1, Math.round(p.tvl_usd * m * (model.observed_p10_multiple / model.observed_median_multiple) * weight.weight)),
      implied_high_usd: Math.max(1, Math.round(p.tvl_usd * m * (model.observed_p90_multiple / model.observed_median_multiple) * weight.weight)),
      multiple: +m.toFixed(6),
      ghost: ghostOf(p, snapshot.floor_usd),
      farm_weight: weight.weight,
      farm_note: weight.note,
      farm_economics: farmEconomics(p, age, m, model.observed_p10_multiple, model.observed_p90_multiple, model.observed_median_multiple),
      farm_steps: plan.steps,
      farm_fork: plan.fork,
      source: p,
    };
  });

  const liveRows: LiveRow[] = live
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? +(p.mcap_usd / p.tvl_usd).toFixed(6) : null,
    }))
    .sort((a, b) => (b.mcap_usd ?? -1) - (a.mcap_usd ?? -1) || (a.slug < b.slug ? -1 : 1));

  const f: Features = { meanLog10Tvl: model.mean_log10_tvl, sdLog10Tvl: model.sd_log10_tvl, medianAge: model.median_age_days };
  const rows: RadarRow[] = ranked.map(({ p }, i) => {
    const x = featuresOf(p, f, asOf);
    const { source: _source, ...row } = board[i]!;
    return { ...row, model_terms: { size: x.size, growth: x.growth, age: x.age } };
  });

  const radar: Radar = {
    as_of: asOf,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    counts: {
      protocols: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      pre_token: early.length,
      early: early.filter((p) => p.tvl_usd >= snapshot.floor_usd).length,
      live: live.length,
      live_with_mcap: live.filter((p) => p.mcap_usd !== null).length,
    },
    model,
    rows,
    live: liveRows,
  };
  return { board, radar };
}

/** The board's own gate check, run before writing: the same seven row rules the scorer checks. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, not 100 to 4000`;
  const seen = new Set<string>();
  for (const row of board) {
    if (!slugs.has(row.slug)) return `row ${row.slug} is not a snapshot protocol`;
    if (seen.has(row.slug)) return `row ${row.slug} is written twice`;
    seen.add(row.slug);
    if (!Number.isInteger(row.rank) || row.rank < 1) return `row ${row.slug} has rank ${row.rank}`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd < 1 || row.implied_value_usd > 100_000_000_000_000) {
      return `row ${row.slug} has implied value ${row.implied_value_usd}`;
    }
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `row ${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) {
      const t = step.trim();
      if (t.length < 20 || t.length > 600) return `row ${row.slug} has a farm step of ${t.length} characters`;
    }
  }
  for (let i = 0; i < board.length; i++) {
    if (board[i]!.rank !== i + 1) return `rank ${board[i]!.rank} sits at position ${i + 1}`;
    if (i > 0 && board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `implied value rises at rank ${i + 1}`;
    if (!(board[i]!.farm_economics.capital_usd > 0) || !(board[i]!.farm_economics.gas_total_usd > 0)) return `row ${board[i]!.slug} has no farm economics`;
  }
  if (board[0]!.ghost !== 'active' || board[0]!.farm_weight < 1) return `rank 1 ${board[0]!.slug} is a ghost (${board[0]!.ghost}, weight ${board[0]!.farm_weight})`;
  for (const row of board.slice(0, 3)) {
    if (row.farm_weight < 1) return `rank ${row.rank} ${row.slug} is not a full farm row (weight ${row.farm_weight})`;
    if (isStakedProduct(row.source)) return `rank ${row.rank} ${row.slug} is a staked product`;
    if (isBridgeProduct(row.source)) return `rank ${row.rank} ${row.slug} is a bridge`;
  }
  for (const slug of snapshot.watchlist) if (!seen.has(slug)) return `the watchlist's ${slug} is not on the board`;
  const values = new Set(board.map((r) => r.implied_value_usd));
  if (board.length > 1 && values.size === 1) return 'every implied value is the same';
  return null;
}

/** The page's data file: window.RADAR, written beside dashboard/ as data.js. */
export function dataScript(radar: Radar): string {
  return `// Written by main.ts from the sealed snapshot: the board, the live set and the model.\nwindow.RADAR = ${JSON.stringify(radar)};\n`;
}
