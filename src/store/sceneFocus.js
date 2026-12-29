import { useEffect, useState } from 'react';
import { playChime, useCountdown } from '../components/ui';

const COUNT_KEY = 'sound-path-tomato-today';
const DATE_KEY = 'sound-path-tomato-date';
const GOALS_KEY = 'sound-path-goals-v2';
const PLANS_KEY = 'sound-path-plans-v1';
const COMPLETED = 'sound-path:focus-complete';

// Match the plan calendar's local dates, even when the soundscape clock is
// following Beijing time or the listener has picked a different scene.
function dateKey() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

let unsaved = null;
function readCount(today) {
  if (unsaved?.day === today) return unsaved.count;
  try {
    const day = localStorage.getItem(DATE_KEY);
    if (day && day !== today) return 0;
    const count = Number(localStorage.getItem(COUNT_KEY));
    return Number.isSafeInteger(count) && count >= 0 ? count : 0;
  } catch { return 0; }
}

function saveCount(day, count) {
  try {
    localStorage.setItem(COUNT_KEY, String(count));
    localStorage.setItem(DATE_KEY, day);
    unsaved = null;
  } catch {
    // Private browsing or full storage should not prevent session feedback.
    unsaved = { day, count };
  }
}

export function recordFocusSession() {
  const today = dateKey();
  saveCount(today, readCount(today) + 1);
  window.dispatchEvent(new Event(COMPLETED));
}

function readStats(today = dateKey()) {
  const list = readJSON(GOALS_KEY)?.[today];
  const goals = Array.isArray(list) ? list : [];
  const plans = readJSON(PLANS_KEY);
  return {
    focus: readCount(today),
    done: goals.filter(g => g?.done).length,
    total: goals.length,
    plans: Array.isArray(plans) ? plans.filter(p => p?.start <= today && today <= p?.end).length : 0,
  };
}

// Shell owns this hook so closing the timer panel, visiting another tab or
// entering the focus room cannot restart or destroy an active countdown.
export function useSceneFocus(active) {
  const [minutes, selectMinutes] = useState(25);
  const [stats, setStats] = useState(readStats);
  const timer = useCountdown(minutes * 60, {
    onComplete() {
      recordFocusSession();
      playChime('done');
    },
  });

  useEffect(() => {
    let day = dateKey();
    function refresh() {
      day = dateKey();
      const next = readStats(day);
      // Associate the original undated number with today once, then roll
      // over at local midnight. Never rewrite the goal or plan databases.
      try {
        if (localStorage.getItem(DATE_KEY) !== day) saveCount(day, next.focus);
      } catch { /* Local storage is disabled. */ }
      setStats(next);
    }
    function onStorage(e) {
      if (!e.key || [COUNT_KEY, DATE_KEY, GOALS_KEY, PLANS_KEY].includes(e.key)) refresh();
    }
    refresh();
    const tick = window.setInterval(() => { if (dateKey() !== day) refresh(); }, 30000);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    window.addEventListener(COMPLETED, refresh);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(COMPLETED, refresh);
    };
  }, [active]);

  return {
    minutes, stats, left: timer.left, running: timer.running, finished: timer.finished,
    start() {
      if (timer.running) return;
      if (!timer.left) timer.reset();
      timer.start();
    },
    pause: timer.pause,
    reset: () => timer.reset(),
    setMinutes(value) {
      if (!Number.isInteger(value) || value < 1) return;
      selectMinutes(value);
      timer.reset(value * 60);
    },
  };
}

export function timerLabel(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, '0')).join(':');
}
