// A change synthesis as a runnable R package (Research_Coverage §10 item 7, step 7): every pooled model the synthesis fitted
// (lib/change-synthesis.mjs robustPool, through its `onPool` hook) written as data, its rows and its options, with one R script that fits
// each again with metafor and clubSandwich and compares every number with Lykos's. The script is the model the Methods state, written
// for R and not translated from Lykos's code:
//   - multilevel random effects by REML (BFGS to a relative tolerance of 1e-14, nlminb when it fails), outcomes within trials (rma.mv, random = ~ 1 | trial/es), or within trials within classes
//     (~ 1 | class/trial/es) for a class-level pool; a trial with one row each when the outcome level could not be fitted;
//   - the CHE working model when a set names a within-trial ρ (metafor vcalc);
//   - cluster-robust CR2 standard errors by trial (by class for a class-level pool) with Satterthwaite degrees of freedom;
//   - the 95% prediction interval: estimate ± t(df) × √(SE² + the sum of the variance components).
// Pure: the synthesis and the run's outputs in, the files' text out. tools/lykos-r-package.mjs writes them and runs R.

const csvCell = x => {
  if (x == null || (typeof x === 'number' && !Number.isFinite(x))) return 'NA';
  if (typeof x === 'number') return String(x);
  const t = String(x);
  return /[",\n\r]/.test(t) || t === 'NA' || t === '' ? `"${t.replace(/"/g, '""')}"` : t;
};
const csv = (cols, rows) => [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n') + '\n';
export const COMPARED = Object.freeze(['est', 'se', 'df', 'ci_lo', 'ci_hi', 'p', 'pi_lo', 'pi_hi', 'sigma2_class', 'sigma2_trial', 'sigma2_outcome']);

/**
 * The models a synthesis fitted, each once: `pools` as the `onPool` hook gives them ({ rows, o, result }); `outputs` the run's outputs
 * ({ id, values }), so each model is named by the outputs that print it (estimate, outcomes and df the same to the last bit). A model
 * not pooled (fewer trials than the plan's minimum) or whose robust variance could not be computed is left out, and counted.
 * `{ models: [{ id, outputs, struct, che, rows: [{ trial, class, key, y, v }], lykos }], skipped }`
 */
export function rModels(pools, outputs = []) {
  const seen = new Map(), models = [], skipped = { notPooled: 0, noRobust: 0 };
  for (const { rows: x, o = {}, result: r } of pools) {
    if (r?.est == null) { skipped.notPooled++; continue; }
    if (r.se == null) { skipped.noRobust++; continue; }
    const y = o.y || 'yi', v = o.v || 'vi', rows = x.filter(q => q[y] != null && Number.isFinite(q[y]) && q[v] > 0)
      .map(q => ({ trial: String(q.trial), class: q.indication_class == null ? '' : String(q.indication_class), key: q.key ?? `${q.trial}|${q.arm ?? ''}|${q.outcome_slot ?? ''}`, y: q[y], v: q[v] }));
    const struct = String(r.structure || 'trial').startsWith('class') ? 'class' : /outcome level dropped/.test(r.structure) ? 'trial-only' : 'trial';
    const sig = `${struct}|${o.che ?? ''}|${rows.map(q => `${q.trial}\u0001${q.y}\u0001${q.v}`).join('\u0002')}`;
    if (seen.has(sig)) continue;
    const names = outputs.filter(out => out.values?.estimate === r.est && out.values?.outcomes === r.k_outcomes && (out.values?.df == null || out.values.df === r.df)).map(out => out.id);
    const m = { id: `m${models.length + 1}`, outputs: names, struct, che: o.che ?? null, rows, lykos: Object.fromEntries(COMPARED.map(k => [k, r[k] ?? null])) };
    seen.set(sig, m); models.push(m);
  }
  return { models, skipped };
}

/** The package's files: { 'data/rows.csv', 'data/models.csv', 'run_analysis.R', 'README.md' } (text). */
export function rPackageFiles({ models, skipped }, { run = null, project = '', at = new Date().toISOString() } = {}) {
  const rows = models.flatMap(m => m.rows.map(q => ({ model: m.id, ...q })));
  const mrows = models.map(m => ({ model: m.id, outputs: m.outputs.join(' '), struct: m.struct, che: m.che, k_rows: m.rows.length, ...Object.fromEntries(COMPARED.map(k => [`lykos_${k}`, m.lykos[k]])) }));
  const named = models.filter(m => m.outputs.length).length;
  return {
    'data/rows.csv': csv(['model', 'trial', 'class', 'key', 'y', 'v'], rows),
    'data/models.csv': csv(['model', 'outputs', 'struct', 'che', 'k_rows', ...COMPARED.map(k => `lykos_${k}`)], mrows),
    'run_analysis.R': R_SCRIPT,
    'README.md': `# ${project || 'Change synthesis'}: the pooled models in R

Written by Lykos ${at.slice(0, 10)}${run ? ` from run ${run.id} (input hash ${run.inputHash})` : ''}: ${models.length} pooled models (${named} printed by an output of the run), ${rows.length} rows. ${skipped.notPooled} models were not pooled (fewer trials than the plan's minimum) and ${skipped.noRobust} had no robust variance; they are not here.

Run from this folder:

    Rscript --vanilla run_analysis.R [output folder]

It needs metafor and clubSandwich (\`install.packages(c("metafor", "clubSandwich"))\`) and writes \`results.csv\` (each model's numbers from R beside Lykos's, and the largest difference) and \`sessionInfo.txt\`; it prints the largest difference over all models and exits 1 when one is above 1e-6 (relative to the number's size above 1), unless Lykos's variance components give the higher REML log-likelihood (R's optimiser stopped short of the optimum, as at a variance on its bound of 0).

- \`data/rows.csv\`: each model's rows: \`trial\` (the cluster), \`class\` (the class of a class-level pool), \`key\` (the outcome and arm), \`y\` the effect size and \`v\` its sampling variance, exactly as Lykos pooled them.
- \`data/models.csv\`: each model's structure (\`trial\`: outcomes in trials; \`class\`: in trials in classes; \`trial-only\`: one level, the outcome level not fitted), the CHE working ρ when it has one, the run's outputs that print it, and Lykos's unrounded numbers.

The model (the Methods, written for R): multilevel random effects by REML (\`metafor::rma.mv\`); CR2 cluster-robust standard errors by trial, by class for a class-level pool, with Satterthwaite degrees of freedom (\`clubSandwich::coef_test\`, \`conf_int\`); the 95% prediction interval is the estimate ± t(df) × √(SE² + Σσ²). Not here: subgroup and moderator tests, meta-regressions, responder models, resampling (bootstrap, permutations) and the Bayesian pool, which are other models.
`,
  };
}

const R_SCRIPT = `# The pooled models of a Lykos change synthesis, fitted again in R (README.md). Written by Lykos; the model is the Methods', not a
# translation of Lykos's code. Usage: Rscript --vanilla run_analysis.R [output folder]
suppressMessages({ library(metafor); library(clubSandwich) })
invisible(suppressWarnings(Sys.setlocale("LC_ALL", "en_US.UTF-8")))
args <- commandArgs(TRUE); out <- if (length(args)) args[1] else "results"
dir.create(out, showWarnings = FALSE, recursive = TRUE)
rows <- read.csv("data/rows.csv", stringsAsFactors = FALSE, na.strings = "NA", encoding = "UTF-8")
models <- read.csv("data/models.csv", stringsAsFactors = FALSE, na.strings = "NA", encoding = "UTF-8")
keys <- c("est", "se", "df", "ci_lo", "ci_hi", "p", "pi_lo", "pi_hi", "sigma2_class", "sigma2_trial", "sigma2_outcome")

fit_one <- function(m) {
  s <- rows[rows$model == m$model, ]
  s$es <- seq_len(nrow(s))
  V <- if (is.na(m$che)) s$v else vcalc(s$v, cluster = s$trial, obs = s$es, rho = m$che)   # the CHE working model: rho between outcomes of a trial
  random <- switch(m$struct, class = ~ 1 | class/trial/es, trial = ~ 1 | trial/es, "trial-only" = ~ 1 | trial)
  # the REML optimum, closely: at metafor's default (nlminb) the variance components of a flat likelihood stop about 1e-6 short of it,
  # which moves df and sigma2 by that much; BFGS to a relative tolerance of 1e-14 reaches a higher log-likelihood (Sham, 30 Nov 2026), and
  # nlminb is the fallback when it fails
  fit <- tryCatch(rma.mv(s$y, V, random = random, data = s, method = "REML", control = list(optimizer = "optim", optmethod = "BFGS", reltol = 1e-14)),
                  error = function(e) rma.mv(s$y, V, random = random, data = s, method = "REML"))
  # the REML log-likelihood at Lykos's variance components, for a model whose numbers differ: when it is not lower than R's own, Lykos's
  # fit is the (higher) optimum, as at a variance on its bound of 0, which R's optimiser approaches but does not reach
  s2l <- unlist(m[c("lykos_sigma2_class", "lykos_sigma2_trial", "lykos_sigma2_outcome")]); s2l <- s2l[!is.na(s2l)]
  ll_lykos <- tryCatch(as.numeric(logLik(rma.mv(s$y, V, random = random, data = s, method = "REML", sigma2 = s2l))), error = function(e) NA_real_)
  cl <- if (m$struct == "class") s$class else s$trial
  ct <- coef_test(fit, vcov = "CR2", cluster = cl, test = "Satterthwaite")
  ci <- conf_int(fit, vcov = "CR2", cluster = cl, test = "Satterthwaite", level = 0.95)
  est <- ct$beta[1]; se <- ct$SE[1]; df <- ct$df_Satt[1]; tq <- qt(0.975, df); pse <- sqrt(se^2 + sum(fit$sigma2))
  s2 <- fit$sigma2
  c(est = est, se = se, df = df, ci_lo = ci$CI_L[1], ci_hi = ci$CI_U[1], p = ct$p_Satt[1], pi_lo = est - tq * pse, pi_hi = est + tq * pse,
    sigma2_class = if (m$struct == "class") s2[1] else NA, sigma2_trial = if (m$struct == "class") s2[2] else s2[1],
    sigma2_outcome = if (m$struct == "class") s2[3] else if (length(s2) > 1) s2[2] else NA, ll_r = as.numeric(logLik(fit)), ll_lykos = ll_lykos)
}

res <- do.call(rbind, lapply(seq_len(nrow(models)), function(i) {
  m <- models[i, ]
  f <- tryCatch(fit_one(m), error = function(e) { message(m$model, ": ", conditionMessage(e)); setNames(rep(NA_real_, length(keys) + 2), c(keys, "ll_r", "ll_lykos")) })
  r <- f[keys]; l <- unlist(m[paste0("lykos_", keys)])
  d <- abs(r - l) / pmax(1, abs(l)); d[is.na(r) & is.na(l)] <- 0; d[is.na(d)] <- Inf   # a number on one side only
  higher <- max(d) > 1e-6 && !is.na(f["ll_lykos"]) && f["ll_lykos"] >= f["ll_r"]
  data.frame(model = m$model, outputs = m$outputs, struct = m$struct, che = m$che, k_rows = m$k_rows,
             t(setNames(r, paste0("r_", keys))), t(setNames(l, paste0("lykos_", keys))), max_diff = max(d), worst = keys[which.max(d)],
             ll_r = f["ll_r"], ll_lykos = f["ll_lykos"], lykos_higher_optimum = higher, check.names = FALSE)
}))
write.csv(res, file.path(out, "results.csv"), row.names = FALSE)
writeLines(capture.output(sessionInfo()), file.path(out, "sessionInfo.txt"))
worst <- res[which.max(res$max_diff), ]
off <- res$max_diff > 1e-6 & !res$lykos_higher_optimum
cat(sprintf("%d models; largest difference %.3g (%s, %s of %s); above 1e-6: %d, of which Lykos's fit has the higher REML log-likelihood: %d\\n",
            nrow(res), worst$max_diff, worst$model, worst$worst, ifelse(is.na(worst$outputs) | worst$outputs == "", "an unnamed pool", worst$outputs),
            sum(res$max_diff > 1e-6), sum(res$lykos_higher_optimum)))
quit(status = if (any(off)) 1 else 0)
`;
