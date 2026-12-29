import { useEffect, useRef, useState } from 'react';
import { engine } from '../audio/engine';

/* —— 通用 hook：倒计时 —— */
export function useCountdown(seconds, { autoStart = false, onComplete } = {}) {
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(autoStart);
  const [finished, setFinished] = useState(false);
  const timerRef = useRef(null);
  const endRef = useRef(Date.now() + seconds * 1000);
  const remainRef = useRef(seconds);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!running) return;
    timerRef.current = setInterval(() => {
      const remain = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      remainRef.current = remain;
      setLeft(remain);
      if (remain <= 0) {
        clearInterval(timerRef.current);
        setRunning(false);
        setFinished(true);
        if (onCompleteRef.current) onCompleteRef.current();
      }
    }, 250);
    return () => clearInterval(timerRef.current);
  }, [running]);

  const start = () => {
    endRef.current = Date.now() + remainRef.current * 1000;
    setFinished(false);
    setRunning(true);
  };
  const pause = () => {
    setRunning(false);
    const remain = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
    remainRef.current = remain;
    setLeft(remain);
  };
  const reset = (s = seconds) => {
    setRunning(false);
    remainRef.current = s;
    setLeft(s);
    setFinished(false);
    endRef.current = Date.now() + s * 1000;
  };

  return { left, running, finished, start, pause, reset, setLeft };
}

// A single soft strike. Inharmonic overtones decay faster than the fundamental.
// The focus room unlocks the shared context on start. Respect its master volume.
export function playChime() {
  if (!engine.ensure()) return;
  const { ctx, master } = engine;
  const now = ctx.currentTime;
  for (const [frequency, level, decay] of [[294, .1, 5.4], [587.2, .041, 4], [880.7, .019, 2.8], [1317, .008, 1.5]]) {
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();
    osc.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(level, now + .045);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + decay);
    osc.connect(envelope).connect(master);
    osc.start(now);
    osc.stop(now + decay);
  }
}

/* —— 通用 hook：文件上传转 ObjectURL —— */
function safeParseAudioList() {
  try {
    const raw = JSON.parse(localStorage.getItem('sound-path-audio') || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.map(({ name, expired }) => ({ name, expired: !!expired })); // 无 url，标记失效
  } catch { return []; }
}

export function useUploadedAudio() {
  const [list, setList] = useState(safeParseAudioList);
  const urls = useRef(new Set());
  useEffect(() => {
    const active = urls.current;
    return () => active.forEach(url => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    try {
      // blob URL 无法持久化，刷新后条目标记为失效
      localStorage.setItem('sound-path-audio', JSON.stringify(list.map(({ name, url }) => ({ name, expired: !url }))));
    } catch { /* 存储不可用时忽略 */ }
  }, [list]);
  return {
    list,
    add(files) {
      const items = [...files].map((f) => ({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) }));
      items.forEach(item => urls.current.add(item.url));
      setList((prev) => [...items, ...prev]);
    },
    remove(item) {
      if (item.url) {
        urls.current.delete(item.url);
        URL.revokeObjectURL(item.url);
      }
      setList(prev => prev.filter(entry => entry !== item));
    },
  };
}
