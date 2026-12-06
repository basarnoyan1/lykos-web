// Extensions use base R and the survival package already shipped with the app.
import { rs } from './survival.mjs';

export const additionalMethods = [
  { id: 'fine-gray', label: 'Fine–Gray competing-risk regression', packages: ['survival'], outcome: 'category', cluster: true, time: true, predictors: true },
  { id: 'multinomial', label: 'Multinomial logistic regression', packages: [], outcome: 'category', predictors: true },
  { id: 'mi-linear', label: 'Multiple imputation (continuous outcome)', packages: [], outcome: 'number', predictors: true },
];
export function validateAdditional(method, rows, inputs, o) {
  const levels = new Set(rows.map(r => String(r[inputs.outcome])));
  if (method === 'fine-gray') {
    if (new Set(rows.map(r => r[inputs.cluster])).size !== rows.length) throw new Error('Use one row per participant');
    if (inputs.predictors.includes(inputs.time)) throw new Error('Follow-up time cannot also be a predictor');
    if (levels.size < 3 || o.censorLevel === o.eventLevel || !levels.has(o.censorLevel) || !levels.has(o.eventLevel)) throw new Error('Choose distinct observed censoring and target levels, with a competing event present');
  }
  if (method === 'multinomial' && (levels.size < 3 || !levels.has(o.reference))) throw new Error('Choose a reference from at least three observed outcome levels');
  if (method === 'mi-linear') {
    const m = Number(o.imputations ?? 20), seed = Number(o.seed ?? 12345);
    if (!Number.isInteger(m) || m < 2 || m > 200 || !Number.isInteger(seed) || seed < 0 || seed > 2147483646) throw new Error('Choose 2–200 imputations and a nonnegative integer seed below 2147483647');
    if (!rows.some(r => r[inputs.outcome] == null)) throw new Error('No missing outcome among rows with complete predictors');
  }
}
export function additionalScript(p, v, predictors) {
  const i = p.inputs, o = p.options, y = v(i.outcome), rhs = predictors.join(' + ');
  if (p.method === 'fine-gray') return {
    description: 'Fine–Gray proportional subdistribution hazards model. Weighted Cox fit with Efron ties and participant-cluster robust intervals. Target: ' + o.eventLevel + '. Censored: ' + o.censorLevel + '.',
    body: [`d$event <- relevel(factor(d$${y}), ref=${rs(o.censorLevel)})`,
      `.rank(~ ${rhs}); fg <- .w(survival::finegray(Surv(${v(i.time)}, event) ~ ${rhs} + ${v(i.cluster)}, data=d, etype=${rs(o.eventLevel)}))`,
      `fit <- .w(survival::coxph(Surv(fgstart, fgstop, fgstatus) ~ ${rhs}, data=fg, weights=fgwt, cluster=${v(i.cluster)}, ties="efron"))`,
      `res <- list(coefficients=.coef(coef(fit), vcov(fit)), events=sum(d$event == ${rs(o.eventLevel)}))`],
  };
  if (p.method === 'multinomial') return {
    description: 'Baseline-category multinomial logistic regression, maximum likelihood with model-based Wald intervals. Outcome reference: ' + o.reference + '.',
    body: [`y <- relevel(factor(d$${y}), ref=${rs(o.reference)}); .rank(~ ${rhs}); X <- model.matrix(~ ${rhs}, d)`,
      'k <- nlevels(y)-1L; h <- ncol(X); Y <- model.matrix(~y-1)[,-1,drop=FALSE]',
      'probs <- function(b) { z <- cbind(0,X %*% matrix(b,h,k)); z <- z-apply(z,1,max); z-log(rowSums(exp(z))) }',
      'obj <- function(b) -sum(probs(b)[cbind(seq_along(y),as.integer(y))])',
      'grad <- function(b) as.vector(crossprod(X,exp(probs(b)[,-1,drop=FALSE])-Y))',
      'fit <- optim(numeric(h*k),obj,grad,method="BFGS",control=list(reltol=1e-13,maxit=1000))',
      'P <- exp(probs(fit$par)); if (fit$convergence != 0 || max(abs(grad(fit$par))) > 1e-4 || any(P < 1e-12)) stop("Unstable multinomial fit; check scaling and separation")',
      'H <- do.call(rbind,lapply(seq_len(k), function(j) do.call(cbind,lapply(seq_len(k), function(l) crossprod(X, X * (P[,j+1]*((j==l)-P[,l+1])))))))',
      'b <- setNames(fit$par,seq_along(fit$par)); cf <- .coef(b,solve(H)); cf$term <- rep(colnames(X),k); cf$outcome <- rep(levels(y)[-1],each=h)',
      'res <- list(coefficients=cf,logLik=-fit$value)'],
  };
  const count = Number(o.imputations ?? 20), seed = Number(o.seed ?? 12345);
  return {
    description: 'Bayesian normal-regression imputation of missing continuous outcomes under missing at random, conditional on complete predictors. Rubin pooling with Barnard–Rubin degrees of freedom. Imputations: ' + count + '. Seed: ' + seed + '.',
    body: [`set.seed(${seed}); M <- ${count}; X <- model.matrix(~ ${rhs},d); y <- d$${y}; obs <- !is.na(y); A <- X[obs,,drop=FALSE]`,
      'base <- lm.fit(A,y[obs]); df <- base$df.residual; if (base$rank < ncol(A) || df < 2) stop("Insufficient observed outcomes or a singular imputation model")',
      'sse <- sum(base$residuals^2); if (sse <= 0) stop("Zero observed residual variance"); L <- chol(chol2inv(chol(crossprod(A)))); C <- chol2inv(chol(crossprod(X)))',
      'B <- U <- matrix(0,ncol(X),M); dfcom <- nrow(X)-ncol(X)',
      'for (j in seq_len(M)) { sig <- sqrt(sse/rchisq(1,df)); beta <- base$coefficients + sig*as.vector(t(L)%*%rnorm(ncol(X))); z <- y; z[!obs] <- X[!obs,,drop=FALSE]%*%beta + rnorm(sum(!obs),sd=sig); fit <- lm.fit(X,z); B[,j] <- fit$coefficients; U[,j] <- diag(C)*sum(fit$residuals^2)/dfcom }',
      'est <- rowMeans(B); within <- rowMeans(U); between <- apply(B,1,var); total <- within+(1+1/M)*between; se <- sqrt(total); lambda <- (1+1/M)*between/total',
      'vobs <- (dfcom+1)/(dfcom+3)*dfcom*(1-lambda); nu <- 1/(lambda^2/(M-1)+1/vobs); if (any(!is.finite(nu) | nu<=0)) stop("Unestimable pooled variance"); margin <- qt(.975,nu)*se',
      'cf <- data.frame(term=colnames(X),estimate=est,se=se,df=nu,lo=est-margin,hi=est+margin,p=2*pt(-abs(est/se),nu)); res <- list(coefficients=cf,imputed=sum(!obs),imputations=M,seed=' + seed + ')'],
  };
}
