export const DAY = 86400000;
export const MAX_INTERVAL = 36500;
export const DEFAULT_RETENTION = 0.9;

// Standard published FSRS-5 default parameters (MIT-licensed open specification).
export const FSRS5_W = Object.freeze([
  0.40255, 1.18385, 3.173, 15.69105,
  7.1949, 0.5345, 1.4604, 0.0046,
  1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698,
  0.2315, 2.9898,
  0.51655, 0.6621
]);

const DECAY = -0.5;
const FACTOR = 19 / 81;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function retrievability(elapsedDays, stability) {
  if (!Number.isFinite(stability) || stability <= 0) return 0;
  if (!Number.isFinite(elapsedDays) || elapsedDays <= 0) return 1;
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

export function nextInterval(stability, retention = DEFAULT_RETENTION, maxInterval = MAX_INTERVAL) {
  const safeRetention = clamp(retention, 0.7, 0.97);
  const raw = (Math.max(0.1, stability) / FACTOR) * (Math.pow(safeRetention, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, maxInterval);
}

export function initStability(rating) {
  return Math.max(0.1, FSRS5_W[rating - 1]);
}

export function initDifficulty(rating) {
  return clamp(FSRS5_W[4] - Math.exp(FSRS5_W[5] * (rating - 1)) + 1, 1, 10);
}

export function nextDifficulty(difficulty, rating) {
  const delta = -FSRS5_W[6] * (rating - 3);
  const damped = difficulty + delta * ((10 - difficulty) / 9);
  const meanReverted = FSRS5_W[7] * initDifficulty(4) + (1 - FSRS5_W[7]) * damped;
  return clamp(meanReverted, 1, 10);
}

export function shortTermStability(stability, rating) {
  return Math.max(0.1, stability * Math.exp(FSRS5_W[17] * (rating - 3 + FSRS5_W[18])));
}

export function recallStability(difficulty, stability, currentRetrievability, rating) {
  const hardPenalty = rating === 2 ? FSRS5_W[15] : 1;
  const easyBonus = rating === 4 ? FSRS5_W[16] : 1;
  const growth =
    Math.exp(FSRS5_W[8]) *
    (11 - difficulty) *
    Math.pow(stability, -FSRS5_W[9]) *
    (Math.exp(FSRS5_W[10] * (1 - currentRetrievability)) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, stability * (growth + 1));
}

export function forgetStability(difficulty, stability, currentRetrievability) {
  const postLapse =
    FSRS5_W[11] *
    Math.pow(difficulty, -FSRS5_W[12]) *
    (Math.pow(stability + 1, FSRS5_W[13]) - 1) *
    Math.exp(FSRS5_W[14] * (1 - currentRetrievability));
  return Math.max(0.1, Math.min(stability, postLapse));
}

function legacyStability(old) {
  if (Number.isFinite(old.stability) && old.stability > 0) return old.stability;
  if (Number.isFinite(old.interval) && old.interval > 0) return Math.max(0.4, old.interval);
  return initStability(3);
}

function legacyDifficulty(old) {
  if (Number.isFinite(old.difficulty) && old.difficulty >= 1 && old.difficulty <= 10) return old.difficulty;
  const ease = Number.isFinite(old.ease) ? old.ease : 2.5;
  return clamp(11 - ease * 2.4, 1, 10);
}

export function cardRetrievability(scheduleState, now = Date.now()) {
  if (!scheduleState || scheduleState.state === 'new') return 0;
  const stability = legacyStability(scheduleState);
  const elapsedDays = Number.isFinite(scheduleState.lastReview)
    ? Math.max(0, (now - scheduleState.lastReview) / DAY)
    : Math.max(0, scheduleState.interval || 0);
  return retrievability(elapsedDays, stability);
}

export function scheduleFsrs(old = {}, rating, now = Date.now(), retention = DEFAULT_RETENTION) {
  if (![1, 2, 3, 4].includes(rating)) throw Error('Invalid rating');
  const prior = old && typeof old === 'object' ? old : {};
  const priorState = prior.state || 'new';
  const isFresh = priorState === 'new' && !(prior.reps > 0);
  const elapsedDays = Number.isFinite(prior.lastReview)
    ? Math.max(0, (now - prior.lastReview) / DAY)
    : Math.max(0, prior.interval || 0);

  let stability;
  let difficulty;
  if (isFresh) {
    stability = initStability(rating);
    difficulty = initDifficulty(rating);
  } else {
    const prevS = legacyStability(prior);
    const prevD = legacyDifficulty(prior);
    difficulty = nextDifficulty(prevD, rating);
    if (priorState === 'learning' || priorState === 'relearning' || elapsedDays < 1) {
      stability = shortTermStability(prevS, rating);
    } else {
      const r = retrievability(elapsedDays, prevS);
      stability = rating === 1 ? forgetStability(prevD, prevS, r) : recallStability(prevD, prevS, r, rating);
    }
  }

  stability = Math.min(MAX_INTERVAL, Math.max(0.1, stability));
  const next = {
    ease: Number(clamp(3.2 - (difficulty - 1) * 0.2, 1.3, 100).toFixed(4)),
    interval: 0,
    reps: (prior.reps || 0) + 1,
    lapses: prior.lapses || 0,
    state: priorState,
    stability: Number(stability.toFixed(4)),
    difficulty: Number(difficulty.toFixed(4)),
    scheduler: 'fsrs5',
    lastReview: now
  };

  if (rating === 1) {
    if (prior.reps > 0) next.lapses += 1;
    next.state = priorState === 'review' ? 'relearning' : 'learning';
    next.step = 0;
    next.interval = 0;
    next.due = now + 60000;
  } else if (rating === 2) {
    if (priorState === 'review') {
      next.interval = nextInterval(stability, retention);
      next.state = 'review';
      next.due = now + next.interval * DAY;
    } else {
      next.state = priorState === 'relearning' ? 'relearning' : 'learning';
      next.step = 0;
      next.interval = 0;
      next.due = now + 600000;
    }
  } else if (rating === 3) {
    if (priorState === 'new' || ((priorState === 'learning' || priorState === 'relearning') && prior.step === 0)) {
      next.state = priorState === 'relearning' ? 'relearning' : 'learning';
      next.step = 1;
      next.interval = 0;
      next.due = now + 600000;
    } else {
      next.interval = nextInterval(stability, retention);
      next.state = 'review';
      next.due = now + next.interval * DAY;
    }
  } else {
    next.interval = Math.max(4, nextInterval(stability, retention));
    next.state = 'review';
    next.due = now + next.interval * DAY;
  }

  return next;
}
