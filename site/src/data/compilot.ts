// Data for the COMPILOT figure replicas (anchor paper, PACT '25, arXiv:2511.00592).
// Exact values are used where the paper/figures label them (Fig. 19 percentages, the
// headline geomeans, RQ3 rates). Fig. 7 and Fig. 8 are read off the paper's vector figures.
// The trajectories, token curve and heatmap are RECONSTRUCTIONS of the figures' shapes,
// generated deterministically so SSR and client agree. The page must say so next to each
// of them (SourceNote in routes/index.tsx).

export const COMPILOT_STATS = {
  geomean: 2.66, // single-run, COMPILOT@30
  geomeanBest5: 3.54, // best-of-5
  vsPluto: 2.94, // geomean over Pluto (SOTA polyhedral optimizer)
  beatsPluto: "119 / 150",
  over100x: ">100×",
  wrongUnderRandom: 17.6, // % of "passing", faster LLM transforms that were actually wrong (RQ7)
  models: 8, // LLMs evaluated — none of them Anthropic
  benchmarks: 30,
  instances: 150, // 30 kernels x 5 sizes
  runnablePct: 36.1, // RQ3 avg
  invalidPct: 31.4,
  illegalPct: 32.5,
};

// loop transformation repertoire (the LLM's action space)
export const TRANSFORMATIONS = [
  "Fusion", "Interchange", "Parallelize", "2D Tiling", "3D Tiling",
  "Unrolling", "Skewing", "Shifting", "Reversal",
];

// the five feedback categories the compiler returns to the agent
export const FEEDBACK = [
  { label: "Invalid", tone: "bad" },
  { label: "Illegal", tone: "bad" },
  { label: "Solver failure", tone: "warn" },
  { label: "Compiler crash", tone: "warn" },
  { label: "Successful execution", tone: "good" },
] as const;

// ---- size palette (matches the paper's MINI..XLARGE coloring) ----
export const SIZES = ["MINI", "SMALL", "MEDIUM", "LARGE", "XLARGE"] as const;
export const SIZE_COLORS = ["#a3e635", "#f472b6", "#a78bfa", "#fb923c", "#2dd4bf"];

// ---- deterministic PRNG so the reconstructed charts are stable across SSR/client ----
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Fig. 7 — COMPILOT@30 median speedup per benchmark (log scale, by size) ----
// [median, 95% CI low, 95% CI high] for MINI..XLARGE, read from the bar geometry of the
// figure's SVG on arXiv. Check: the geomean of the 150 medians is 2.66, the paper's headline.
// (trmm XLARGE is 193 in the figure but 183 in the paper's text.)
type Bar = [median: number, lo: number, hi: number];
const FIG7: Record<string, Bar[]> = {
  "2mm": [[1.13, 1.04, 1.14], [3.96, 3.11, 4.64], [20.1, 18.7, 21.2], [55.6, 20.2, 181], [160, 89.7, 208]],
  "3mm": [[1, 1, 1], [2.13, 2.13, 2.47], [13.4, 12.8, 14.2], [186, 184, 241], [28.8, 21.4, 249]],
  adi: [[1.36, 1.24, 1.45], [1.49, 1.37, 1.49], [7.2, 6.1, 7.24], [17.5, 16.7, 18.5], [14.9, 8.22, 17.3]],
  atax: [[1.58, 1.58, 1.58], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1.48, 1.45, 1.58]],
  bicg: [[1, 1, 1], [1, 1, 1], [1.03, 1.03, 1.03], [1.17, 1.16, 1.17], [1.16, 1.04, 1.23]],
  cholesky: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
  correlation: [[1, 1, 1], [2.1, 1.93, 2.1], [9.76, 9.23, 10.8], [21.6, 21.3, 169], [339, 211, 454]],
  covariance: [[1.29, 1.29, 1.31], [2.56, 2.1, 2.66], [9.76, 9.43, 10.5], [21.4, 21.4, 260], [414, 22.3, 806]],
  deriche: [[1, 1, 1], [1.11, 1.05, 1.12], [1, 1, 1], [1.03, 1.02, 1.03], [1, 1, 1.01]],
  doitgen: [[1.6, 1.5, 1.69], [1.03, 1, 1.12], [2.28, 2.16, 2.45], [1.23, 1.23, 1.25], [1.22, 1.2, 1.26]],
  durbin: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
  fdtd: [[1, 1, 1.01], [1.03, 1, 1.06], [1.11, 1.06, 1.13], [2.23, 1.08, 2.59], [3.6, 1.98, 3.75]],
  floyd: [[1.04, 1.03, 1.05], [1.67, 1.67, 1.67], [2.24, 2.24, 2.29], [1.21, 1.21, 1.52], [1.11, 1.09, 1.23]],
  gemm: [[1.09, 1.06, 1.1], [1.24, 1.11, 1.33], [7.73, 7.42, 7.93], [17.9, 17.2, 20.8], [31.4, 27.8, 35.8]],
  gemver: [[1.42, 1.32, 1.55], [1.24, 1.11, 1.37], [1.28, 1.24, 1.51], [12, 11.4, 13.3], [17.7, 17.2, 18.6]],
  gesummv: [[1.21, 1.1, 1.21], [1, 1, 1], [1.2, 1.1, 1.27], [4.12, 3.85, 4.22], [4.55, 4.55, 4.55]],
  gramschmidt: [[1.39, 1.2, 1.39], [1.31, 1.21, 1.54], [1.46, 1.3, 1.46], [4.47, 1.81, 12], [1.91, 1.9, 2.61]],
  heat3d: [[1, 1, 1.01], [1.16, 1.1, 1.16], [1.02, 1.02, 1.03], [3.61, 3.16, 4.46], [4.01, 1.41, 4.75]],
  jacobi1d: [[1.13, 1.01, 1.37], [1.1, 1.09, 1.12], [1.2, 1.2, 1.2], [1.43, 1.21, 1.48], [1.22, 1, 1.23]],
  jacobi2d: [[1.06, 1.06, 1.06], [1.05, 1.02, 1.08], [1.14, 1.02, 1.41], [1.34, 1.2, 1.54], [2.31, 1.24, 3.87]],
  lu: [[1, 1, 1.01], [1.03, 1, 1.07], [1.18, 1.02, 1.27], [1.59, 1.56, 1.67], [1.68, 1.63, 1.74]],
  ludcmp: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
  mvt: [[1.29, 1.18, 1.41], [1.41, 1.29, 1.63], [4.52, 4.05, 4.9], [50.5, 46.3, 53.5], [46.7, 45.4, 48.4]],
  nussinov: [[1, 1, 1], [1, 1, 1], [1.14, 1.13, 1.14], [1.01, 1.01, 1.01], [1.03, 1.03, 1.03]],
  seidel2d: [[2.25, 2.07, 2.36], [2.42, 2.2, 2.42], [2.52, 2.42, 2.55], [2.65, 2.65, 2.65], [2.69, 2.69, 2.69]],
  symm: [[1, 1, 1.2], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1.02, 1.01, 1.02]],
  syr2k: [[1.02, 1, 1.05], [3.46, 3.43, 3.54], [23.1, 14.4, 26], [103, 20.3, 167], [238, 197, 272]],
  syrk: [[1.51, 1.32, 1.55], [2.52, 2.17, 2.81], [18.4, 18.4, 18.8], [93.1, 18.3, 100], [168, 156, 372]],
  trisolv: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
  trmm: [[1.23, 1.22, 1.29], [1, 1, 1], [3.61, 2.9, 3.85], [78.3, 52.8, 118], [193, 143, 218]],
};

export type BenchBar = { name: string; bars: Bar[] };
export const SPEEDUP_BARS: BenchBar[] = Object.entries(FIG7).map(([name, bars]) => ({ name, bars }));

// ---- Fig. 8 (left) — geometric mean aggregated by input size, read off the figure ----
export const GEOMEAN_BY_SIZE = [
  { size: "MINI", value: 1.16 },
  { size: "SMALL", value: 1.36 },
  { size: "MEDIUM", value: 2.47 },
  { size: "LARGE", value: 5.07 },
  { size: "XLARGE", value: 6.75 },
];

// ---- Fig. 19 — schedule viability over dialogue iterations (EXACT labeled %s) ----
export type ViabilityPoint = { t: number; runnable: number; illegal: number; invalid: number };
export const SCHEDULE_VIABILITY: ViabilityPoint[] = [
  { t: 1, runnable: 32.4, illegal: 50.1, invalid: 17.4 },
  { t: 5, runnable: 35.7, illegal: 40.4, invalid: 23.9 },
  { t: 10, runnable: 36.2, illegal: 36.6, invalid: 27.1 },
  { t: 15, runnable: 36.4, illegal: 35.1, invalid: 28.5 },
  { t: 20, runnable: 36.4, illegal: 33.9, invalid: 29.8 },
  { t: 30, runnable: 36.1, illegal: 32.9, invalid: 31.0 },
];
export const VIABILITY_COLORS = {
  runnable: "#34d399", // green
  illegal: "#fb923c", // orange
  invalid: "#e879b9", // pink/magenta
};

// ---- Fig. 21 — 40 individual run trajectories on gramschmidt_LARGE (T=0..30) ----
function buildTrajectories(): number[][] {
  const rnd = mulberry32(42);
  const STEPS = 31;
  const runs: number[][] = [];
  for (let i = 0; i < 40; i++) {
    const target = 1 + Math.pow(rnd(), 2.4) * 21; // skew low; a few climb toward ~22
    const arr: number[] = [];
    let v = 1;
    for (let t = 0; t < STEPS; t++) {
      if (t > 1 && v < target && rnd() < 0.16) {
        const gap = target - v;
        v = Math.min(target, v + gap * (0.35 + rnd() * 0.55));
      }
      arr.push(v);
    }
    runs.push(arr);
  }
  return runs;
}
export const TRAJECTORIES = buildTrajectories();
export const TRAJECTORY_MAX = 22;

// ---- Fig. 9 — cumulative token consumption vs iterations T (super-linear) ----
export const TOKEN_CURVE = Array.from({ length: 31 }, (_, t) => ({
  t,
  tokens: Math.round(200000 * Math.pow(t / 30, 1.7)),
}));

// ---- Fig. 16 — heatmap of COMPILOT_K@T (best-of-K after T iterations) ----
function buildHeatmap() {
  const ts = Array.from({ length: 30 }, (_, i) => i + 1);
  const ks = Array.from({ length: 10 }, (_, i) => i + 1);
  const grid = ks.map((k) =>
    ts.map((t) => {
      const tg = 1 - Math.exp(-t / 9); // grows with iterations, saturating
      const kg = Math.log(k + 1) / Math.log(11); // grows with runs
      return 0.67 * tg + 0.33 * kg;
    })
  );
  // the paper's own values at K=1, T=1 and at K=10, T=30 (the legend prints them)
  const min = 1.42;
  const max = 3.75;
  const lo = grid[0][0];
  const hi = grid[ks.length - 1][ts.length - 1];
  for (const row of grid) row.forEach((v, i) => { row[i] = min + ((v - lo) / (hi - lo)) * (max - min); });
  return { ts, ks, grid, min, max };
}
export const HEATMAP = buildHeatmap();
