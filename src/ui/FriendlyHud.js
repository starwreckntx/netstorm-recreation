/**
 * FriendlyHud — first-time-player UI layer (tooltips, how-to-play overlay,
 * plain-language tool hints, affordability state, developer-mode toggle).
 *
 * Presentation only: never touches ECS state or gameplay systems.
 * The module has no DOM access at import time, so it stays safe to bundle
 * into the headless jsc / Node test runs that import src/main.js.
 */

export const TOOL_HINTS = {
  bridge: { name: 'Bridge', hint: 'click next to an island edge or another bridge to place. R rotates, Tab picks the next piece.' },
  generator: { name: 'Generator', hint: 'click an island tile. It powers buildings around it.' },
  workshop: { name: 'Workshop', hint: 'click an island tile. It makes an extra Hauler.' },
  tower: { name: 'Tower', hint: 'click an island tile near a Generator. T changes what towers aim at.' },
  barricade: { name: 'Shield', hint: 'click an island tile near the buildings you want to protect.' },
  altar: { name: 'Altar', hint: 'click an island tile. Captured Wardens are bound here.' },
  outpost: { name: 'Outpost', hint: 'click a bridge or island tile to anchor long bridges and carry power.' },
  aerial: { name: 'Aircraft', hint: 'launched! Press 8 again to send another (costs shards).' },
  warden: { name: 'Move Warden', hint: 'click a tile to walk your Warden there.' },
  spell: { name: 'Spell', hint: 'click a tile near the rival Warden to cast.' },
  sculpt: { name: 'Shape land', hint: 'click tiles to edit the map. Click the button again to switch brush.' },
};

/** Plain-language copy for the tutorial coach, keyed by TutorialCoachSystem step id. */
export const FRIENDLY_TUTORIAL_COPY = {
  step_1_rotate_bridge: {
    short: 'Turn piece',
    title: 'Pick a bridge piece and turn it',
    instruction: 'Press 1 (or click Bridge), then press R or click Rotate to turn the piece.',
  },
  step_2_anchor_bridge: {
    short: 'Attach bridge',
    title: 'Attach a bridge to your island',
    instruction: 'Click an empty sky tile right next to your island’s edge. Head toward a glowing vent.',
  },
  step_3_build_power_and_tower: {
    short: 'Generator & tower',
    title: 'Build a Generator and a Tower',
    instruction: 'Place a Generator (2) on your island, then a Tower (4) next to it so it gets power.',
  },
  step_4_harvest_crystals: {
    short: 'Gather shards',
    title: 'Gather shards',
    instruction: 'Haulers collect shards from glowing vents on their own. You can also walk your Warden (P) to a vent.',
  },
  step_5_stun_and_bind: {
    short: 'Capture & bind',
    title: 'Stun, capture and bind the rival',
    instruction: 'Let your towers stun the enemy Warden, press C to capture it, then bind it at your Altar (6).',
  },
};

export function tutorialCopy(step) {
  if (!step) return { short: '', title: '', instruction: '' };
  const c = FRIENDLY_TUTORIAL_COPY[step.id];
  return c || {
    short: String(step.shortLabel || '').replace(/^\d+\.\s*/, ''),
    title: String(step.title || '').replace(/^Step \d+:\s*/i, ''),
    instruction: step.instruction || '',
  };
}

export const HELP_SEEN_KEY = 'driftspire.howtoSeen.v1';

export function describeTool(toolName) {
  return TOOL_HINTS[toolName] || { name: String(toolName || '').toUpperCase(), hint: '' };
}

/** Parse the first integer in a cost label such as "140 💎". Returns null for free tools. */
export function parseCost(text) {
  const m = /(\d+)/.exec(String(text || ''));
  return m ? Number(m[1]) : null;
}

export function mountFriendlyHud({ doc, win, gameFlow }) {
  if (!doc || !win) return null;
  const body = doc.body;
  const store = (() => {
    try { return win.localStorage; } catch (e) { return null; }
  })();

  // Developer mode: ?dev=1 shows gate/approval/pipeline controls.
  try {
    const params = new URLSearchParams(win.location.search || '');
    if (params.has('dev') && params.get('dev') !== '0') body.classList.add('dev-mode');
  } catch (e) { /* ignore */ }

  // ---- Tooltips -------------------------------------------------------
  const tip = doc.getElementById('ui-tooltip');
  let tipTarget = null;
  const coarse = win.matchMedia ? win.matchMedia('(pointer: coarse)').matches : false;
  const placeTip = (el) => {
    if (!tip || !el) return;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const vw = win.innerWidth;
    const vh = win.innerHeight;
    let left = r.left + r.width / 2 - tw / 2;
    let top = r.bottom + 8;
    // Side docks: show to the right of the element instead of covering neighbours
    if (el.closest && el.closest('#left-dock')) {
      left = r.right + 10;
      top = r.top + r.height / 2 - th / 2;
    }
    if (top + th > vh - 6) top = r.top - th - 8;
    left = Math.max(6, Math.min(left, vw - tw - 6));
    top = Math.max(6, Math.min(top, vh - th - 6));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };
  const showTip = (el) => {
    if (!tip || coarse) return;
    tipTarget = el;
    tip.innerHTML = el.getAttribute('data-tip');
    tip.classList.add('visible');
    placeTip(el);
  };
  const hideTip = () => {
    tipTarget = null;
    if (tip) tip.classList.remove('visible');
  };
  doc.addEventListener('mouseover', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
    if (el && el !== tipTarget) showTip(el);
    else if (!el && tipTarget) hideTip();
  });
  doc.addEventListener('focusin', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
    // Keyboard focus only; a mouse click should not leave a tooltip stuck open.
    let keyboardFocus = true;
    try { keyboardFocus = e.target.matches(':focus-visible'); } catch (err) { /* older browsers */ }
    if (el && keyboardFocus) showTip(el);
  });
  doc.addEventListener('focusout', hideTip);
  doc.addEventListener('mousedown', hideTip, true);
  win.addEventListener('scroll', hideTip, true);

  // ---- How-to-play overlay --------------------------------------------
  const howto = doc.getElementById('howto-modal');
  const isHelpOpen = () => Boolean(howto && !howto.classList.contains('hidden'));
  const openHelp = () => {
    if (!howto) return;
    hideTip();
    howto.classList.remove('hidden');
    const shell = howto.querySelector('.modal-shell');
    if (shell) shell.scrollTop = 0;
    const btn = howto.querySelector('[data-close-help]');
    if (btn) btn.focus({ preventScroll: true });
  };
  const closeHelp = () => {
    if (!howto) return;
    howto.classList.add('hidden');
    try { if (store) store.setItem(HELP_SEEN_KEY, '1'); } catch (e) { /* ignore */ }
  };
  doc.getElementById('btn-open-help')?.addEventListener('click', openHelp);
  doc.querySelectorAll('[data-open-help]').forEach((b) => b.addEventListener('click', () => {
    if (gameFlow && gameFlow.screen === 'title') gameFlow.resumePlaying();
    openHelp();
  }));
  doc.querySelectorAll('[data-close-help]').forEach((b) => b.addEventListener('click', closeHelp));
  howto?.addEventListener('click', (e) => { if (e.target === howto) closeHelp(); });
  win.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === '?' || e.key === 'F1') {
      e.preventDefault();
      if (isHelpOpen()) closeHelp(); else openHelp();
    } else if (e.key === 'Escape' && isHelpOpen()) {
      closeHelp();
    }
  });

  // First time the player reaches the battlefield, show the overlay once.
  const seen = () => {
    try { return Boolean(store && store.getItem(HELP_SEEN_KEY)); } catch (e) { return true; }
  };
  if (gameFlow && typeof gameFlow.onChange === 'function') {
    gameFlow.onChange((p) => {
      if (p && p.screen === 'playing' && !seen() && !isHelpOpen()) openHelp();
    });
  }

  // ---- Tool hint + affordability --------------------------------------
  const hintEl = doc.getElementById('active-tool-hint');
  const labelEl = doc.getElementById('active-tool-label');
  const onToolChanged = (toolName) => {
    const d = describeTool(toolName);
    if (labelEl) labelEl.textContent = d.name;
    for (const c of Array.from(body.classList)) if (c.indexOf('tool-') === 0) body.classList.remove(c);
    body.classList.add(`tool-${toolName}`);
    if (hintEl) hintEl.innerHTML = `<strong>${d.name}:</strong> ${d.hint}`;
  };
  const toolBtns = Array.from(doc.querySelectorAll('#tool-palette .tool-btn'));
  let lastShards = null;
  const updateAffordability = (shards) => {
    if (shards === lastShards) return;
    lastShards = shards;
    for (const btn of toolBtns) {
      const cost = parseCost(btn.querySelector('.tool-cost')?.textContent);
      const short = cost !== null && Number.isFinite(shards) && shards < cost;
      btn.classList.toggle('unaffordable', short);
      const costEl = btn.querySelector('.tool-cost');
      if (costEl) costEl.setAttribute('aria-label', short ? `${cost} shards — not enough yet` : `${cost === null ? 'free' : `${cost} shards`}`);
    }
  };
  // Cost labels for aircraft/spell change with faction; recheck next frame.
  const invalidateAffordability = () => { lastShards = null; };

  body.classList.add('tool-bridge');
  return { openHelp, closeHelp, isHelpOpen, onToolChanged, updateAffordability, invalidateAffordability };
}
