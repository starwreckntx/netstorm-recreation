/**
 * IntroPlayer — full-screen cinematic intro before the title screen.
 *
 * Presentation only: never touches ECS state or gameplay systems.
 * Safe to import from headless Node / jsc test bundles (no DOM at import time).
 *
 * Browsers block autoplay with sound, so the first visit shows a Click to start
 * control on the poster frame; a later "Watch intro" click can play immediately
 * because it is already a user gesture.
 */

export const INTRO_SEEN_KEY = 'driftspire.introSeen.v1';
export const INTRO_SRC = 'assets/video/driftspire-intro.mp4';

function paramsOf(win) {
  try {
    return new URLSearchParams((win && win.location && win.location.search) || '');
  } catch (e) {
    return new URLSearchParams();
  }
}

function flag(params, name) {
  return params.has(name) && params.get(name) !== '0';
}

function storageOf(win) {
  try {
    return win && win.localStorage ? win.localStorage : null;
  } catch (e) {
    return null;
  }
}

/** True when the intro should play before the title screen. */
export function shouldShowIntro(win) {
  if (!win) return false;
  const params = paramsOf(win);
  if (flag(params, 'nointro')) return false;
  if (flag(params, 'intro')) return true;
  const store = storageOf(win);
  try {
    if (store && store.getItem(INTRO_SEEN_KEY)) return false;
  } catch (e) { /* treat as unseen */ }
  return true;
}

export function markIntroSeen(win) {
  const store = storageOf(win);
  if (!store) return false;
  try {
    store.setItem(INTRO_SEEN_KEY, '1');
    return true;
  } catch (e) {
    return false;
  }
}

export function isIntroOpen(doc) {
  const overlay = doc && doc.getElementById('intro-overlay');
  if (!overlay) return false;
  if (overlay.classList.contains('hidden')) return false;
  const root = doc.documentElement;
  return Boolean(root && root.classList.contains('show-intro')) || !overlay.classList.contains('is-fading');
}

export function mountIntroPlayer({ doc, win } = {}) {
  if (!doc || !win) return null;
  const overlay = doc.getElementById('intro-overlay');
  const video = doc.getElementById('intro-video');
  const startPane = doc.getElementById('intro-start');
  const startBtn = doc.getElementById('btn-intro-start');
  const skipBtn = doc.getElementById('btn-intro-skip');
  if (!overlay || !video) return null;

  const root = doc.documentElement;
  let dismissed = false;
  let fadeTimer = null;

  const isOpen = () => !overlay.classList.contains('hidden') && !overlay.classList.contains('is-fading');

  const showStartPane = (visible) => {
    if (!startPane) return;
    startPane.classList.toggle('hidden', !visible);
  };

  const stopVideo = () => {
    try {
      video.pause();
      video.currentTime = 0;
    } catch (e) { /* ignore */ }
    video.removeAttribute('autoplay');
  };

  const finishHide = () => {
    overlay.classList.add('hidden');
    overlay.classList.remove('is-fading');
    root.classList.remove('show-intro');
    showStartPane(true);
    stopVideo();
    video.preload = 'none';
  };

  const dismiss = ({ remember = true } = {}) => {
    if (dismissed && overlay.classList.contains('hidden')) return;
    dismissed = true;
    if (remember) markIntroSeen(win);
    showStartPane(false);
    stopVideo();
    if (overlay.classList.contains('hidden')) {
      root.classList.remove('show-intro');
      return;
    }
    overlay.classList.add('is-fading');
    if (fadeTimer) win.clearTimeout(fadeTimer);
    fadeTimer = win.setTimeout(finishHide, 520);
  };

  const failToTitle = () => {
    dismiss({ remember: false });
  };

  const playWithSound = () => {
    video.muted = false;
    video.defaultMuted = false;
    video.volume = 1;
    showStartPane(false);
    const attempt = video.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => {
        showStartPane(false);
      }).catch(() => {
        // Autoplay with sound still blocked — keep the start control visible.
        showStartPane(true);
      });
    }
  };

  const prepareVideo = () => {
    if (!video.getAttribute('src') && !video.src) {
      video.src = INTRO_SRC;
    }
    video.preload = 'auto';
    video.muted = false;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
  };

  const show = ({ autoplay = false } = {}) => {
    dismissed = false;
    if (fadeTimer) {
      win.clearTimeout(fadeTimer);
      fadeTimer = null;
    }
    overlay.classList.remove('hidden', 'is-fading');
    root.classList.add('show-intro');
    showStartPane(!autoplay);
    prepareVideo();
    if (autoplay) playWithSound();
  };

  video.addEventListener('ended', () => dismiss({ remember: true }));
  video.addEventListener('error', failToTitle);

  startBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    playWithSound();
  });
  startPane?.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#btn-intro-skip')) return;
    playWithSound();
  });
  skipBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dismiss({ remember: true });
  });

  win.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    const key = e.key;
    if (key === 'Escape' || key === ' ' || key === 'Enter' || key === 'Spacebar') {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (key === 'Escape') {
        dismiss({ remember: true });
        return;
      }
      // Space / Enter: start if waiting, otherwise skip.
      if (startPane && !startPane.classList.contains('hidden') && video.paused) {
        playWithSound();
      } else {
        dismiss({ remember: true });
      }
    }
  }, true);

  doc.querySelectorAll('[data-open-intro]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      show({ autoplay: true });
    });
  });

  if (shouldShowIntro(win)) {
    show({ autoplay: false });
  } else {
    overlay.classList.add('hidden');
    root.classList.remove('show-intro');
    showStartPane(true);
  }

  return { show, dismiss, isOpen, playWithSound };
}
