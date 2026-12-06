// Nested random-effects meta-analysis in JavaScript: metafor's rma.mv(yi, vi, mods, random = ~ 1 | a / b / c, method = "REML", test = "t",
// dfs = "contain") for independent sampling errors (V diagonal), as a review with several outcomes per trial fits it (outcomes in trials, or
// outcomes in trials in classes). M = diag(vi) + Σ σ²ₗ Zₗ Zₗᵀ, where Zₗ marks the rows of each group of level l (a group is its own label and
// those of every level above it). The restricted likelihood is maximised by Fisher scoring with step-halving, each σ² kept at or above zero,
// to the optimum (metafor stops nlminb near it, so the two agree to its tolerance). Coefficients by generalised least squares; the model's
// covariance (XᵀM⁻¹X)⁻¹; t tests on the containment df. M is returned for the cluster-robust variance (lib/meta-cr2.mjs).
// With `V` (a k × k sampling covariance, non-zero only within the groups of the outermost level) it is rma.mv(yi, V, …): the correlated and
// hierarchical effects (CHE) working model of Pustejovsky & Tipton 2022 (Prev Sci 23:425) when V = cheCovariance(vi, trial, ρ) and the levels
// are trial / outcome; app/test/meta-che.test.mjs checks it and its CR2 against native metafor and clubSandwich (bench/che/oracle.R).
// app/test/meta-multilevel.test.mjs checks it against vendored metafor 5.0-1 in WebR (bench/multilevel/oracle.mjs). Pure.
import { pt2, qt975 } from './meta-general.mjs';
import { pchisqUpper } from './describe.mjs';

// ---- dense linear algebra, small (k up to a few hundred) ------------------------------------------------------------------------
// a plain loop: Array.from with a callback and fill cost eleven times as much for the small blocks the fits make by the million (28 Nov 2026)
export const zeros = (n, m = n) => { const out = new Array(n); for (let i = 0; i < n; i++) { const r = new Array(m); for (let j = 0; j < m; j++) r[j] = 0; out[i] = r; } return out; };
export const ident = n => zeros(n).map((r, i) => { r[i] = 1; return r; });
export const transpose = A => A[0].map((_, j) => A.map(r => r[j]));
export function mul(A, B) {
  const n = A.length, m = B[0].length, q = B.length, out = zeros(n, m);
  for (let i = 0; i < n; i++) { const Ai = A[i], Oi = out[i]; for (let t = 0; t < q; t++) { const a = Ai[t]; if (!a) continue; const Bt = B[t]; for (let j = 0; j < m; j++) Oi[j] += a * Bt[j]; } }
  return out;
}
// plain loops, the same products summed in the same order as the reduce they replace (28 Nov 2026: the closures were a fifth of the fit)
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export const mulVec = (A, x) => { const out = new Array(A.length); for (let i = 0; i < A.length; i++) out[i] = dot(A[i], x); return out; };
/** Upper Cholesky factor U (UᵀU = A), or null when A is not positive definite. */
export function cholU(A) {
  const L = cholLT(A); if (!L) return null;
  const n = A.length, U = zeros(n);
  for (let j = 0; j < n; j++) for (let i = j; i < n; i++) U[j][i] = L[i * n + j];
  return U;
}
// Uᵀ as a flat row-major array (L[i·n + k] = U[k][i]), so every inner product runs along rows; the same products in the same order as the
// textbook loops over U's columns, so the factor is the same to the bit (28 Nov 2026: arrays of arrays read down columns were the cost).
function cholLT(A) {
  const n = A.length, L = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    const jo = j * n;
    let s = A[j][j]; for (let k = 0; k < j; k++) s -= L[jo + k] * L[jo + k];
    if (!(s > 0)) return null;
    const d = Math.sqrt(s); L[jo + j] = d;
    const Aj = A[j];
    for (let i = j + 1; i < n; i++) { const io = i * n; let t = Aj[i]; for (let k = 0; k < j; k++) t -= L[jo + k] * L[io + k]; L[io + j] = t / d; }
  }
  return L;
}
/** The inverse of a symmetric positive definite matrix and its log determinant, or null. */
export function invSPD(A) {
  if (A.length === 1) {   // the same operations as below for one row, without the factor arrays (the fits invert one-row groups by the thousand)
    const s = A[0][0]; if (!(s > 0)) return null;
    const d = Math.sqrt(s), u = 1 / d;
    return { inv: [[u * u]], logDet: 2 * Math.log(d) };
  }
  const L = cholLT(A); if (!L) return null;
  const n = A.length, U = new Float64Array(n * n), Ui = new Float64Array(n * n), UiT = new Float64Array(n * n);   // U, and U⁻¹ by rows and by columns
  for (let i = 0; i < n; i++) for (let k = i; k < n; k++) U[i * n + k] = L[k * n + i];
  for (let i = n - 1; i >= 0; i--) {
    const io = i * n, uii = U[io + i]; Ui[io + i] = UiT[io + i] = 1 / uii;
    for (let j = i + 1; j < n; j++) { const jo = j * n; let s = 0; for (let k = i + 1; k <= j; k++) s += U[io + k] * UiT[jo + k]; Ui[io + j] = UiT[jo + i] = -s / uii; }
  }
  const inv = zeros(n);
  for (let i = 0; i < n; i++) { const io = i * n; for (let j = i; j < n; j++) { const jo = j * n; let s = 0; for (let k = j; k < n; k++) s += Ui[io + k] * Ui[jo + k]; inv[i][j] = inv[j][i] = s; } }
  let logDet = 0; for (let i = 0; i < n; i++) logDet += 2 * Math.log(L[i * n + i]);
  return { inv, logDet };
}
/** The diagonal blocks of a symmetric matrix: the row sets joined by its non-zero off-diagonal entries (connected components), each sorted. */
export function blocksOf(A) {
  const n = A.length, up = Array.from({ length: n }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const r = A[i]; for (let j = i + 1; j < n; j++) if (r[j] !== 0) { const a = find(i), b = find(j); if (a !== b) up[b] = a; } }
  const by = new Map(); for (let i = 0; i < n; i++) { const r = find(i); if (!by.has(r)) by.set(r, []); by.get(r).push(i); }
  return [...by.values()];
}
/** invSPD of a block-diagonal matrix, one block at a time (a k × k inverse costs Σ nᵦ³, not k³): { inv (k × k), logDet, blocks }, or null. */
export function blockInvSPD(A, blocks = blocksOf(A)) {
  const n = A.length, inv = zeros(n); let logDet = 0;
  for (const rows of blocks) {
    const r = invSPD(rows.map(a => rows.map(c => A[a][c]))); if (!r) return null;
    logDet += r.logDet;
    rows.forEach((a, x) => { const out = inv[a], ri = r.inv[x]; rows.forEach((c, y) => { out[c] = ri[y]; }); });
  }
  return { inv, logDet, blocks };
}
/** Eigen decomposition of a symmetric matrix: { values, vectors } (vectors as columns). Cyclic Jacobi rotations up to 12 rows; above, the
 *  Householder reduction to tridiagonal form and the implicit QL iterations (EISPACK tred2 and tql2, as JAMA has them), about 10 n³ against
 *  Jacobi's 5 n³ a sweep for several sweeps: 28 Nov 2026, CR2 clusters of a hundred rows and more made Jacobi most of the Sham review's
 *  syntheses table. Both give the eigenpairs to rounding; what the callers use (B^-½, a determinant) does not depend on their order or signs. */
export const eigenSym = S => (S.length > 12 ? eigenSymQL(S) : eigenSymJacobi(S));
/** eigenSym by cyclic Jacobi rotations. */
export function eigenSymJacobi(S) {
  const n = S.length, A = S.map(r => r.slice()), V = ident(n);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  return { values: A.map((r, i) => r[i]), vectors: V };
}
/** eigenSym by Householder tridiagonalization and implicit QL (tred2, tql2): { values (unsorted), vectors (as columns) }. JAMA's V is held
 *  transposed in one flat array, T[b·n + a] = V[a][b], so the loops that run down V's columns (the rotations of tql2, most of the cost) run
 *  along memory; the same operations in the same order, so the same numbers to the bit (28 Nov 2026). */
export function eigenSymQL(S) {
  const n = S.length, T = new Float64Array(n * n), d = new Float64Array(n), e = new Float64Array(n);
  for (let a = 0; a < n; a++) { const r = S[a]; for (let b = 0; b < n; b++) T[b * n + a] = r[b]; }
  for (let j = 0; j < n; j++) d[j] = T[j * n + n - 1];
  // tred2
  for (let i = n - 1; i > 0; i--) {
    let scale = 0, h = 0;
    const io = i * n;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) { d[j] = T[j * n + i - 1]; T[j * n + i] = 0; T[io + j] = 0; }
    } else {
      for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      let f = d[i - 1], g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        const jo = j * n;
        f = d[j]; T[io + j] = f; g = e[j] + T[jo + j] * f;
        for (let k = j + 1; k <= i - 1; k++) { g += T[jo + k] * d[k]; e[k] += T[jo + k] * f; }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        const jo = j * n;
        f = d[j]; g = e[j];
        for (let k = j; k <= i - 1; k++) T[jo + k] -= (f * e[k] + g * d[k]);
        d[j] = T[jo + i - 1]; T[jo + i] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    const io = i * n, i1 = (i + 1) * n;
    T[io + n - 1] = T[io + i]; T[io + i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = T[i1 + k] / h;
      for (let j = 0; j <= i; j++) {
        const jo = j * n;
        let g = 0;
        for (let k = 0; k <= i; k++) g += T[i1 + k] * T[jo + k];
        for (let k = 0; k <= i; k++) T[jo + k] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) T[i1 + k] = 0;
  }
  for (let j = 0; j < n; j++) { d[j] = T[j * n + n - 1]; T[j * n + n - 1] = 0; }
  T[(n - 1) * n + n - 1] = 1; e[0] = 0;
  // tql2
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0, tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n && Math.abs(e[m]) > eps * tst1) m++;
    if (m > l) {
      for (let iter = 0; ; iter++) {
        if (iter > 300) throw new Error('eigenSymQL: no convergence');
        let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1]; let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;
        p = d[m];
        let c = 1, c2 = c, c3 = c, el1 = e[l + 1], s = 0, s2 = 0;
        for (let i = m - 1; i >= l; i--) {
          c3 = c2; c2 = c; s2 = s;
          g = c * e[i]; h = c * p; r = Math.hypot(p, e[i]);
          e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          const io = i * n, i1 = io + n;
          for (let k = 0; k < n; k++) { h = T[i1 + k]; T[i1 + k] = s * T[io + k] + c * h; T[io + k] = c * T[io + k] - s * h; }
        }
        p = -s * s2 * c3 * el1 * e[l] / dl1;
        e[l] = s * p; d[l] = c * p;
        if (!(Math.abs(e[l]) > eps * tst1)) break;
      }
    }
    d[l] += f; e[l] = 0;
  }
  const vectors = new Array(n);
  for (let a = 0; a < n; a++) { const r = new Array(n); for (let b = 0; b < n; b++) r[b] = T[b * n + a]; vectors[a] = r; }
  return { values: Array.from(d), vectors };
}

// ---- the model -----------------------------------------------------------------------------------------------------------------
/** Group index per row for each level: a group is the row's label at that level joined with every label above it. */
export function nestedGroups(levels) {
  return levels.map((_, l) => {
    const keys = levels[0].map((__, i) => levels.slice(0, l + 1).map(lv => String(lv[i])).join('\u0001'));
    const index = new Map();
    const of = keys.map(key => {
      if (!index.has(key)) index.set(key, index.size);
      return index.get(key);
    });
    return { ids: [...index.keys()], of };
  });
}
const marginal = (vi, groups, s2, V = null) => {
  const k = vi.length, M = V ? V.map(r => r.slice()) : zeros(k);
  if (!V) for (let i = 0; i < k; i++) M[i][i] = vi[i];
  groups.forEach((g, l) => { if (!s2[l]) return; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (g.of[i] === g.of[j]) M[i][j] += s2[l]; });
  return M;
};
// M is block diagonal by the groups of the outermost level, and every group of a level lies in one such block. So the restricted likelihood,
// its score and its Fisher information are made block by block, with P = W − WX F XᵀW (F = (XᵀWX)⁻¹) used only through its parts:
// Zₗᵀ P Zₘ = Aₗₘ − Bₗ F Bₘᵀ, Aₗₘ = Zₗᵀ W Zₘ (block diagonal), Bₗ = Zₗᵀ W X. No k × k matrix is formed (23 Nov 2026: at k = 546, the Sham
// review's primary set, the dense P, its products by each level and the double sums of the information took 0.6 to 1 s a fit, and the 44
// resampling tasks of 999 refits each a day of computing).
/** The blocks of the outermost level: { rows, loc: [per level, each row's group in the block], n: [per level, the block's group count], gid }. */
function blockLayout(groups, V) {
  const outer = groups[0], blocks = outer.ids.map(() => []);
  outer.of.forEach((b, i) => blocks[b].push(i));
  return blocks.map(rows => {
    const loc = [], n = [], gid = [];
    for (const g of groups) {
      const ix = new Map(), l = rows.map(i => { if (!ix.has(g.of[i])) ix.set(g.of[i], ix.size); return ix.get(g.of[i]); });
      loc.push(l); n.push(ix.size); gid.push([...ix.keys()]);
    }
    const block = { rows, loc, n, gid };
    block.depth = baseLevel(block, V);
    return block;
  });
}
/** The deepest level whose groups hold every covariance of V within block b (V's non-zero off-diagonals), or the innermost without V. */
function baseLevel(b, V) {
  const { rows, loc } = b, nb = rows.length;
  if (!V) return loc.length - 1;
  for (let d = loc.length - 1; d > 0; d--) {
    const g = loc[d]; let within = true;
    for (let a = 0; a < nb && within; a++) { const r = V[rows[a]]; for (let c = 0; c < nb; c++) if (c !== a && r[rows[c]] !== 0 && g[a] !== g[c]) { within = false; break; } }
    if (within) return d;
  }
  return 0;
}
/**
 * M⁻¹ of one outermost block and its log determinant, or null when M is not positive definite. M = V (or diag vi) + Σ σ²ₗ Zₗ Zₗᵀ is
 * nested: each group of level d (the deepest whose groups hold V's covariances) is inverted whole, and each level above adds σ²ₗ 11ᵀ to
 * the block diagonal of its groups' inverses, which Sherman–Morrison inverts in nᵍ² (B + σ² 11ᵀ)⁻¹ = B⁻¹ − σ² B⁻¹1 1ᵀB⁻¹ / (1 + σ² 1ᵀB⁻¹1),
 * log det(B + σ² 11ᵀ) = log det B + log(1 + σ² 1ᵀB⁻¹1). 28 Nov 2026: a dense inverse of each block in every step of the REML iterations
 * (blocks of 302 rows when classes are the outer level) was most of the Sham review's multilevel fitting.
 */
function nestedInverse(b, vi, s2, V) {
  const { rows, loc } = b, nb = rows.length, L = loc.length, d = b.depth;
  // With one independent observation per outcome, the deepest inverse is
  // diagonal. Apply the trial intercept directly to those scalar inverses.
  if (d === L - 1 && L <= 2 && b.n[d] === nb) {
    const inv = zeros(nb), weights = new Array(nb);
    let logDet = 0, total = 0;
    for (let i = 0; i < nb; i++) {
      const variance = vi[rows[i]] + s2[d];
      if (!(variance > 0)) return null;
      const root = Math.sqrt(variance), reciprocal = 1 / root;
      const weight = reciprocal * reciprocal;
      weights[i] = inv[i][i] = weight;
      total += weight;
      logDet += 2 * Math.log(root);
    }
    if (d === 1 && s2[0]) {
      const den = 1 + s2[0] * total;
      if (!(den > 0)) return null;
      const factor = s2[0] / den;
      for (let i = 0; i < nb; i++) {
        const adjust = factor * weights[i];
        for (let j = 0; j < nb; j++) inv[i][j] -= adjust * weights[j];
      }
      logDet += Math.log(den);
    }
    return { inv, logDet };
  }
  // the groups of level d, each { pos: positions in the block, inv: over pos, logDet }
  const byGroup = new Map();
  for (let a = 0; a < nb; a++) { const g = loc[d][a]; if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(a); }
  let groups = [];
  for (const pos of byGroup.values()) {
    const n = pos.length, M = zeros(n);
    for (let u = 0; u < n; u++) {
      const a = pos[u];
      if (V) for (let v = 0; v < n; v++) M[u][v] = V[rows[a]][rows[pos[v]]]; else M[u][u] = vi[rows[a]];
      for (let v = 0; v < n; v++) for (let l = d; l < L; l++) if (s2[l] && loc[l][a] === loc[l][pos[v]]) M[u][v] += s2[l];
    }
    const r = invSPD(M); if (!r) return null;
    groups.push({ pos, inv: r.inv, logDet: r.logDet });
  }
  for (let l = d - 1; l >= 0; l--) {
    const up = new Map();
    for (const g of groups) { const k = loc[l][g.pos[0]]; if (!up.has(k)) up.set(k, []); up.get(k).push(g); }
    groups = [...up.values()].map(children => {
      const pos = children.flatMap(c => c.pos), n = pos.length, inv = zeros(n), u = new Array(n).fill(0);
      let logDet = 0, o = 0;
      for (const c of children) {
        const m = c.pos.length; logDet += c.logDet;
        for (let x = 0; x < m; x++) { const src = c.inv[x], dst = inv[o + x]; let s = 0; for (let y = 0; y < m; y++) { dst[o + y] = src[y]; s += src[y]; } u[o + x] = s; }
        o += m;
      }
      const s = s2[l];
      if (s) {
        const t = u.reduce((acc, x) => acc + x, 0), den = 1 + s * t, f = s / den;
        if (!(den > 0)) return null;
        for (let x = 0; x < n; x++) { const r = inv[x], ux = f * u[x]; for (let y = 0; y < n; y++) r[y] -= ux * u[y]; }
        logDet += Math.log(den);
      }
      return { pos, inv, logDet };
    });
    if (groups.some(g => !g)) return null;
  }
  const [g] = groups, gp = g.pos, gn = gp.length;
  if (gp.every((position, index) => position === index)) return { inv: g.inv, logDet: g.logDet };
  const out = zeros(nb);
  for (let x = 0; x < gn; x++) { const src = g.inv[x], dst = out[gp[x]]; for (let y = 0; y < gn; y++) dst[gp[y]] = src[y]; }
  return { inv: out, logDet: g.logDet };
}
/** The restricted log likelihood at s2 and what the score needs: { ll, Py, vb, WX, Wb (each block's M⁻¹) }, or null. */
function restricted(y, vi, X, layout, s2, V = null) {
  const k = y.length, p = X[0].length, WX = new Array(k), Wy = new Array(k), Wb = [];
  let logDet = 0;
  for (const b of layout) {
    const { rows } = b, nb = rows.length;
    const inv = nestedInverse(b, vi, s2, V); if (!inv) return null;
    logDet += inv.logDet; Wb.push(inv.inv);
    for (let a = 0; a < nb; a++) {
      if (p === 1) {
        const weights = inv.inv[a];
        let wy = 0, wx = 0;
        for (let c = 0; c < nb; c++) {
          const row = rows[c], weight = weights[c];
          wy += weight * y[row];
          wx += weight * X[row][0];
        }
        WX[rows[a]] = [wx]; Wy[rows[a]] = wy;
        continue;
      }
      const w = inv.inv[a], wx = new Array(p).fill(0); let wy = 0;
      for (let c = 0; c < nb; c++) { const r = rows[c], x = X[r], wc = w[c]; wy += wc * y[r]; for (let j = 0; j < p; j++) wx[j] += wc * x[j]; }
      WX[rows[a]] = wx; Wy[rows[a]] = wy;
    }
  }
  const XtWX = zeros(p), XtWy = new Array(p).fill(0);
  for (let i = 0; i < k; i++) { const x = X[i], wx = WX[i]; for (let a = 0; a < p; a++) { XtWy[a] += x[a] * Wy[i]; for (let c = 0; c < p; c++) XtWX[a][c] += x[a] * wx[c]; } }
  const F = invSPD(XtWX); if (!F) return null;
  const beta = mulVec(F.inv, XtWy), Py = Wy.map((w, i) => w - dot(WX[i], beta));
  return { Py, vb: F.inv, beta, WX, Wb, ll: -0.5 * (logDet + F.logDet + dot(y, Py)) };
}
const trProd = (A, B) => { let s = 0; for (let i = 0; i < A.length; i++) for (let j = 0; j < A.length; j++) s += A[i][j] * B[j][i]; return s; };
/** The REML score g and Fisher information I of the variance components at `cur` (restricted): gₗ = −½ tr(P ZₗZₗᵀ) + ½ ‖ZₗᵀPy‖², Iₗₘ = ½ ‖ZₗᵀPZₘ‖². */
function information(cur, groups, layout) {
  const L = groups.length, p = cur.vb.length, F = cur.vb;
  const B = groups.map(g => { const out = g.ids.map(() => new Array(p).fill(0)); g.of.forEach((a, i) => { const r = out[a], w = cur.WX[i]; for (let j = 0; j < p; j++) r[j] += w[j]; }); return out; });
  const BF = B.map(b => b.map(r => mulVec(F, r))), BtB = B.map(b => { const o = zeros(p); for (const r of b) for (let a = 0; a < p; a++) for (let c = 0; c < p; c++) o[a][c] += r[a] * r[c]; return o; });
  const FBtB = BtB.map(m => mul(F, m));
  const u = groups.map(g => { const s = new Array(g.ids.length).fill(0); g.of.forEach((a, i) => { s[a] += cur.Py[i]; }); return s; });
  const normA = zeros(L), cross = zeros(L), trA = new Array(L).fill(0);
  layout.forEach((b, bi) => {
    const W = cur.Wb[bi], nb = b.rows.length;
    for (let l = 0; l < L; l++) for (let m = l; m < L; m++) {
      // Groups are numbered in row order. When both levels have one group per
      // observation, the block of Zₗᵀ W Zₘ is W itself.
      const left = b.loc[l], right = b.loc[m], columns = b.n[m];
      let A = W;
      if (b.n[l] !== nb || columns !== nb) {
        A = zeros(b.n[l], columns);
        for (let a = 0; a < nb; a++) {
          const target = A[left[a]], weights = W[a];
          if (columns === 1) {
            let total = target[0];
            for (let c = 0; c < nb; c++) total += weights[c];
            target[0] = total;
          } else if (columns === nb) {
            for (let c = 0; c < nb; c++) target[c] += weights[c];
          } else {
            for (let c = 0; c < nb; c++) target[right[c]] += weights[c];
          }
        }
      }
      let na = 0, cr = 0;
      for (let x = 0; x < A.length; x++) {
        const bf = BF[l][b.gid[l][x]], row = A[x], ids = b.gid[m], terms = B[m];
        for (let y = 0; y < ids.length; y++) {
          const v = row[y]; if (!v) continue;
          na += v * v;
          cr += v * dot(bf, terms[ids[y]]);
        }
      }
      normA[l][m] += na; cross[l][m] += cr;
      if (l === m) for (let x = 0; x < b.n[l]; x++) trA[l] += A[x][x];
    }
  });
  const g = groups.map((_, l) => -0.5 * (trA[l] - FBtB[l].reduce((s, r, i) => s + r[i], 0)) + 0.5 * dot(u[l], u[l]));
  const I = zeros(L);
  for (let l = 0; l < L; l++) for (let m = l; m < L; m++) I[l][m] = I[m][l] = 0.5 * (normA[l][m] - 2 * cross[l][m] + trProd(FBtB[l], FBtB[m]));
  return { g, I };
}

/**
 * fitMultilevel({ yi, vi, levels: [labels of the outer level, …, of the inner level], X? }): { beta, vb, se, df, tval, pval, ci_lb, ci_ub,
 * sigma2, logLik (REML, metafor's constant), QE, QEp, M, X, yi, vi, k, p, levels: [groups per level], iterations } or null when the fit
 * fails. A level whose groups are each one row of the level above holds the same variance as it; σ² of a level with one group is fixed at 0,
 * as metafor fixes it.
 */
export function fitMultilevel({ yi, vi, V = null, levels, X = null, maxIter = 1000 }) {
  const k = yi.length, D = X || yi.map(() => [1]), p = D[0].length;
  if (V) vi = V.map((r, i) => r[i]);
  if (!k || vi.length !== k || !vi.every(v => v > 0) || k <= p) return null;
  if (V && !withinOuter(V, nestedGroups(levels)[0].of)) throw new Error('fitMultilevel: V has a covariance between rows of different outermost groups');
  // a level whose groups are those of the level above (one outcome per trial) is not separately identified: it is fitted as one level and the
  // variance shared equally, where metafor's optimiser ends on that flat ridge from its equal start
  const all = nestedGroups(levels), keep = all.map((g, l) => l === 0 || g.ids.length !== all[l - 1].ids.length);
  const share = []; all.forEach((g, l) => { if (keep[l]) share.push(1); else share[share.length - 1]++; });
  if (share.some(n => n > 1)) {
    const f = fitMultilevel({ yi, vi, V, levels: levels.filter((_, l) => keep[l]), X, maxIter });
    if (!f) return null;
    return { ...f, sigma2: f.sigma2.flatMap((x, i) => new Array(share[i]).fill(x / share[i])), levels: all.map(g => g.ids.length), shared: share };
  }
  const L = levels.length, groups = all, fixed = groups.map(g => g.ids.length === 1), layout = blockLayout(groups, V);
  // Fisher scoring from a start, with step halving: { s2, cur, it }, or null when the information is singular
  // `near`: a fit already found; scoring stops (null) once it comes within 1e-6 of its σ² (relative to the largest), the same maximum
  const score = (start, near = null) => {
    let s2 = start, cur = restricted(yi, vi, D, layout, s2, V), it = 0;
    if (!cur) return null;
    for (; it < maxIter; it++) {
      const { g, I: F } = information(cur, groups, layout);
      const free = groups.map((_, l) => l).filter(l => !fixed[l] && !(s2[l] <= 0 && g[l] <= 0));
      if (!free.length) break;
      const Fi = invSPD(free.map(a => free.map(b => F[a][b])));
      if (!Fi) return null;
      const step = mulVec(Fi.inv, free.map(l => g[l]));
      let t = 1, next = null;
      for (let h = 0; h < 60; h++, t /= 2) {
        const cand = s2.slice(); free.forEach((l, a) => { cand[l] = Math.max(0, s2[l] + t * step[a]); });
        const c = restricted(yi, vi, D, layout, cand, V);
        if (c && c.ll >= cur.ll - 1e-14) { next = { cand, c }; break; }
      }
      if (!next) break;
      const moved = Math.max(...next.cand.map((x, l) => Math.abs(x - s2[l])));
      s2 = next.cand; cur = next.c;
      if (near && Math.max(...s2.map((x, l) => Math.abs(x - near[l]))) <= 1e-6 * Math.max(1e-6, ...near)) return null;
      if (moved <= 1e-12 * Math.max(1e-6, ...s2)) break;
    }
    return { s2, cur, it };
  };
  const first = score(groups.map((g, l) => (fixed[l] ? 0 : 0.1)));
  if (!first) return null;
  // The restricted likelihood of two or more variance levels can have more than one maximum: with one extreme outcome of a large sampling
  // variance (Sham's trials of up to 4 blinded weeks, Mansano 2023's NPRS) one maximum puts the spread between trials, the other within them,
  // and scoring from the equal start found the lower (log-likelihood −28.804 against metafor's −28.737; 28 Nov 2026). So each free level other
  // than the one the fit gave the most variance is also started holding the whole spread of the estimates (one more start for two levels),
  // stopped as soon as it reaches the first fit's maximum, and the highest maximum is kept. The first fit stays unless another start's is
  // higher by more than 1e-8, so a likelihood with one maximum gives every number as before.
  let best = first;
  const free0 = groups.map((_, l) => l).filter(l => !fixed[l]);
  if (free0.length >= 2) {
    const m = yi.reduce((a, b) => a + b, 0) / k, spread = Math.max(1e-4, yi.reduce((a, y) => a + (y - m) ** 2, 0) / Math.max(1, k - 1));
    const top = free0.reduce((a, l) => (first.s2[l] > first.s2[a] ? l : a), free0[0]);
    for (const l of free0) {
      if (l === top) continue;
      const alt = score(groups.map((_, j) => (fixed[j] ? 0 : j === l ? spread : 1e-4 * spread)), first.s2);
      if (alt && alt.cur.ll > best.cur.ll + 1e-8) best = alt;
    }
  }
  const { s2, cur, it } = best;
  const { vb, beta } = cur, se = vb.map((r, i) => Math.sqrt(r[i]));
  // containment df (metafor dfs = "contain"): a coefficient constant within the groups of a level is tested on that level's groups less p
  const df = D[0].map((_, j) => {
    for (let l = 0; l < L; l++) {
      const val = new Map(); let constant = true;
      for (let i = 0; i < k; i++) { const gi = groups[l].of[i]; if (!val.has(gi)) val.set(gi, D[i][j]); else if (val.get(gi) !== D[i][j]) { constant = false; break; } }
      if (constant) return groups[l].ids.length - p;
    }
    return k - p;
  });
  const tval = beta.map((b, j) => b / se[j]);
  // QE: the residual heterogeneity test from the sampling (co)variances alone, (y − Xb)ᵀ V⁻¹ (y − Xb) with b by V⁻¹-weighted least squares
  let QE = NaN;
  if (!V) {
    const w0 = vi.map(v => 1 / v), Xw = D.map((r, i) => r.map(x => x * w0[i])), F0 = invSPD(mul(transpose(D), Xw));
    const b0 = F0 ? mulVec(F0.inv, mulVec(transpose(Xw), yi)) : null;
    if (b0) QE = yi.reduce((s, y, i) => s + w0[i] * (y - dot(D[i], b0)) ** 2, 0);
  } else {
    const Vi = blockInvSPD(V)?.inv, ViX = Vi && mul(Vi, D), F0 = Vi && invSPD(mul(transpose(D), ViX));
    if (F0) { const b0 = mulVec(F0.inv, mulVec(transpose(ViX), yi)), e = yi.map((y, i) => y - dot(D[i], b0)); QE = dot(e, mulVec(Vi, e)); }
  }
  const XtX = invSPD(mul(transpose(D), D));
  const logLik = cur.ll - 0.5 * (k - p) * Math.log(2 * Math.PI) + (XtX ? 0.5 * XtX.logDet : 0);   // metafor's REML constant: + ½ log|XᵀX|
  return { beta, vb, se, df, tval, pval: tval.map((t, j) => pt2(t, df[j])), ci_lb: beta.map((b, j) => b - qt975(df[j]) * se[j]),
    ci_ub: beta.map((b, j) => b + qt975(df[j]) * se[j]), sigma2: s2, logLik, QE, QEp: pchisqUpper(QE, k - p), QEdf: k - p, X: D, yi, vi, k, p,
    levels: groups.map(g => g.ids.length), iterations: it,
    // the marginal covariance (k × k), made when it is read: the cluster-robust variance reads it, a permutation's refit does not
    ...(V ? { V } : {}),
    get M() { const v = marginal(vi, groups, s2, V); Object.defineProperty(this, 'M', { value: v, enumerable: true }); return v; } };
}

/** True when every non-zero off-diagonal of V joins two rows of the same outermost group (`of`: each row's group). */
function withinOuter(V, of) {
  for (let i = 0; i < V.length; i++) for (let j = 0; j < V.length; j++) if (i !== j && V[i][j] !== 0 && of[i] !== of[j]) return false;
  return true;
}
/**
 * The CHE working sampling covariance: V_ii = vᵢ, V_ij = ρ √(vᵢ vⱼ) for two rows of one cluster, 0 otherwise, as clubSandwich's
 * impute_covariance_matrix(vi, cluster, r = ρ) and metafor's vcalc(vi, cluster, rho = ρ) make it for a constant correlation.
 */
export function cheCovariance(vi, cluster, rho) {
  if (!(rho > -1 && rho < 1)) throw new Error('cheCovariance: ρ must lie between −1 and 1');
  const c = cluster.map(String);
  return vi.map((a, i) => vi.map((b, j) => (i === j ? a : c[i] === c[j] ? rho * Math.sqrt(a * b) : 0)));
}
/** The model's prediction of the mean effect (intercept-only fit): estimate, CI and PI on the t of the containment df, as predict() gives them. */
export function predictMean(fit) {
  const t = qt975(fit.df[0]), tot = fit.sigma2.reduce((s, x) => s + x, 0), se = fit.se[0];
  return { pred: fit.beta[0], se, ci_lb: fit.beta[0] - t * se, ci_ub: fit.beta[0] + t * se, pi_lb: fit.beta[0] - t * Math.sqrt(se * se + tot), pi_ub: fit.beta[0] + t * Math.sqrt(se * se + tot) };
}
/** Likelihood-ratio test of two REML fits with the same fixed effects (anova(full, reduced, refit = FALSE)). */
export function lrt(full, reduced) {
  const LRT = Math.max(0, 2 * (full.logLik - reduced.logLik)), df = full.sigma2.length - reduced.sigma2.length;
  return { LRT, df, p: pchisqUpper(LRT, df) };
}
