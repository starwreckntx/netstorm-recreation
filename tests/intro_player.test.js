// Intro overlay policy — first visit, ?intro=1, ?nointro=1, and localStorage.
// Headless-safe (no DOM). Run via the Node polyfill of scripts/gate.py verify.

import { shouldShowIntro, markIntroSeen, INTRO_SEEN_KEY } from '../src/ui/IntroPlayer.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[INTRO ASSERTION FAILED] ${message}`);
  }
}

function mockWin({ search = '', store = {} } = {}) {
  const data = { ...store };
  return {
    location: { search },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); },
    },
    _store: data,
  };
}

assert(shouldShowIntro(null) === false, 'missing window must not show the intro');
assert(shouldShowIntro(mockWin()) === true, 'first visit (empty storage) must show the intro');
assert(shouldShowIntro(mockWin({ search: '' })) === true, 'empty query still shows on first visit');

assert(
  shouldShowIntro(mockWin({ search: '?nointro=1' })) === false,
  '?nointro=1 must skip even on a first visit'
);
assert(
  shouldShowIntro(mockWin({ search: '?intro=1', store: { [INTRO_SEEN_KEY]: '1' } })) === true,
  '?intro=1 must force the intro even after it has been seen'
);
assert(
  shouldShowIntro(mockWin({ search: '?intro=1&nointro=1', store: { [INTRO_SEEN_KEY]: '1' } })) === false,
  '?nointro=1 wins when both flags are present'
);
assert(
  shouldShowIntro(mockWin({ search: '?intro=0' })) === true,
  '?intro=0 is not a force flag; first visit still shows'
);
assert(
  shouldShowIntro(mockWin({ search: '?nointro=0' })) === true,
  '?nointro=0 is ignored; first visit still shows'
);

const seen = mockWin();
assert(markIntroSeen(seen) === true, 'markIntroSeen should write to storage');
assert(seen._store[INTRO_SEEN_KEY] === '1', 'storage key must be set to 1');
assert(shouldShowIntro(seen) === false, 'a seen visit without flags must not show the intro');
assert(
  shouldShowIntro(mockWin({ search: '?intro=1', store: { [INTRO_SEEN_KEY]: '1' } })) === true,
  'forced replay still works after markIntroSeen'
);

if (typeof print === 'function') {
  print('✓ Intro player first-visit / query-flag policy tests passed.');
}
