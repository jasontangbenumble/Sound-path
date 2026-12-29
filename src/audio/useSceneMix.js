import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { SOUNDS, useSoundEngine } from './engine';
import { PERIOD_SOUNDSCAPES } from '../store/AppContext';

const ORDER = ['waves', 'wind', 'rain', 'pinkNoise', 'fire', 'whiteNoise', 'stream', 'crickets'];

// Keep the original period recommendations and membership checks. Where an
// ambience isn't available, fill the missing part with a free companion.
const ALTERNATIVES = {
  dawn: ['whiteNoise'], afternoon: ['waves'], dusk: ['waves', 'rain'],
  night: ['pinkNoise'], midnight: ['pinkNoise'],
};

function defaultsFor(period, allowed) {
  const candidates = [...PERIOD_SOUNDSCAPES[period], ...(ALTERNATIVES[period] || [])];
  const ids = candidates.filter(id => allowed.includes(id)).slice(0, 2);
  return Object.fromEntries(ids.map((id, i) => [id, i ? .26 : SOUNDS[id].default]));
}

export default function useSceneMix(period, member, visible) {
  const engine = useSoundEngine();
  const ids = ORDER.filter(id => SOUNDS[id].free || member);
  const current = Object.keys(engine.playing);
  const [paused, setPaused] = useState(null);
  const preset = useRef(null);
  const previous = useRef(period);
  const lastVolume = useRef(.65);
  const defaults = defaultsFor(period, ids);
  const volume = id => engine.volumes[id] ?? (engine.playing[id] ? .5 : defaults[id] ?? SOUNDS[id].default);

  function apply(mix) {
    // Keep common tracks alive, ramping their gains through the existing engine.
    for (const id of current) if (!(id in mix)) engine.stop(id);
    for (const [id, level] of Object.entries(mix)) {
      engine.setVolume(id, level);
      engine.play(id);
    }
    setPaused(null);
  }

  function restore() {
    preset.current = defaults;
    for (const id of ids) if (!(id in defaults)) engine.setVolume(id, SOUNDS[id].default);
    apply(defaults);
  }

  // Preserve mixes edited here or in the music and focus rooms. Changing
  // periods should only replace the exact recommendation we started.
  const syncPeriod = useEffectEvent(() => {
    const prior = preset.current;
    if (!prior) return;
    if (!current.length) {
      setPaused(null);
      preset.current = null;
    } else if (visible && current.length === Object.keys(prior).length &&
               current.every(id => prior[id] === engine.volumes[id])) {
      restore();
    } else {
      preset.current = null;
    }
  });
  useEffect(() => {
    if (previous.current === period) return;
    previous.current = period;
    syncPeriod();
  }, [period]);

  function togglePlay() {
    if (current.length) {
      setPaused(Object.fromEntries(current.map(id => [id, volume(id)])));
      engine.stopAll();
    } else if (paused) {
      apply(Object.fromEntries(Object.entries(paused).filter(([id]) => ids.includes(id))));
    } else restore();
  }

  function setTrack(id, level) {
    if (!ids.includes(id)) return;
    preset.current = null;
    setPaused(null);
    if (level !== undefined) engine.setVolume(id, level);
    if (level === 0 || (level === undefined && engine.playing[id])) {
      engine.stop(id);
    } else {
      if (level === undefined) engine.setVolume(id, volume(id) || SOUNDS[id].default);
      engine.play(id);
    }
  }

  function toggleMute() {
    if (engine.masterVol > 0) {
      lastVolume.current = engine.masterVol;
      engine.setMaster(0);
    } else engine.setMaster(lastVolume.current);
  }

  // Shared sources keep their position in the engine's Map. Display the
  // primary track first even when only the gain balance has changed.
  const chosen = current.length ? current : Object.keys(paused || defaults);
  const recommended = Object.keys(defaults);
  const matches = chosen.length === recommended.length && recommended.every(id => chosen.includes(id));
  return {
    ids, current, volume, defaults, togglePlay, setTrack, toggleMute, restore,
    selected: matches ? recommended : chosen,
    master: engine.masterVol, setMaster: engine.setMaster,
  };
}
