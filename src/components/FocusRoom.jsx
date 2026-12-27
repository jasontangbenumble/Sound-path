import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import { RingProgress, useCountdown, playChime } from './ui';
import FloatingNotes from '../motion/FloatingNotes';
import { useSpotlight } from '../motion/use3d';

/* ============================================================
   专注室 · Focus Room（全屏沉浸模式）
   隐藏全部卡片与导航，只保留：
   · 场景全屏（由 SceneBackdrop 提供，本层透明）
   · 居中番茄计时 + 一行北京时间
   · 底部极简音景控制条
   · 右侧竖向药丸导轨（时长 / 音量）
   快捷键：F 进入 · Esc 退出 · 空格 开始/暂停 · ↑↓ 调时长 · S 停止全部声音
   ============================================================ */

const DURATIONS = [15, 25, 45, 60];

/* 快捷音景：兼顾「专注」与声途的核心——放松、安抚、助眠（权限规则与音乐模块一致） */
const QUICK = [
  { id: 'focus', name: '沉静专注', emoji: '🎯', sounds: { whiteNoise: 0.55, pinkNoise: 0.25 } },
  { id: 'sleep', name: '安眠雨夜', emoji: '🌧️', sounds: { rain: 0.5, crickets: 0.25 } },
  { id: 'calm', name: '安抚焦虑', emoji: '🫧', sounds: { stream: 0.5, wind: 0.35 } },
  { id: 'ocean', name: '海边放空', emoji: '🌊', sounds: { waves: 0.6 } },
];

export default function FocusRoom({ onExit }) {
  const { period, beijingTime, state, setFocusMode } = useApp();
  const { playing, toggle, stopAll, setVolume, masterVol, setMaster } = useSoundEngine();
  const isMember = state.plan !== 'free';
  const timerRef = useSpotlight();

  const [minutes, setMinutes] = useState(25);
  const [doneCount, setDoneCount] = useState(0);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef(null);

  const { left, running, start, pause, reset } = useCountdown(minutes * 60, {
    onComplete: () => {
      playChime('done');
      setDoneCount((c) => c + 1);
    },
  });

  const close = () => { setFocusMode(false); onExit?.(); };

  /* —— 控制栏自动隐藏（5 秒无操作后淡出，移入鼠标或按键唤醒） —— */
  useEffect(() => {
    const wake = () => {
      setIdle(false);
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setIdle(true), 5000);
    };
    wake();
    window.addEventListener('mousemove', wake, { passive: true });
    window.addEventListener('touchstart', wake, { passive: true });
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(idleTimer.current);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('touchstart', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  /* —— 快捷键 —— */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.code === 'Space') { e.preventDefault(); running ? pause() : start(); return; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const i = DURATIONS.indexOf(minutes);
        const next = e.key === 'ArrowUp'
          ? DURATIONS[Math.min(DURATIONS.length - 1, (i < 0 ? 1 : i + 1))]
          : DURATIONS[Math.max(0, (i < 0 ? 1 : i - 1))];
        setMinutes(next);
        reset(next * 60);
        return;
      }
      if (e.key === 's' || e.key === 'S') { stopAll(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, minutes, start, pause, reset, stopAll]);

  const applyQuick = (q) => {
    stopAll();
    Object.entries(q.sounds).forEach(([id, vol]) => {
      const meta = SOUNDS[id];
      if (!meta) return;
      if (!meta.free && !isMember) return;
      setVolume(id, vol);
      toggle(id);
    });
  };

  const playingCount = Object.keys(playing).length;
  const activeQuick = useMemo(
    () => QUICK.find((q) => Object.keys(q.sounds).every((id) => playing[id]))?.id || null,
    [playing]
  );

  const progress = 1 - left / (minutes * 60);
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');

  const today = new Date();
  const dateText = `${today.getMonth() + 1} 月 ${today.getDate()} 日`;

  const changeMinutes = (delta) => {
    const i = DURATIONS.indexOf(minutes);
    const base = i < 0 ? 1 : i;
    const next = DURATIONS[Math.min(DURATIONS.length - 1, Math.max(0, base + delta))];
    if (next === minutes) return;
    setMinutes(next);
    reset(next * 60);
  };

  return (
    <div className="focus-room" data-idle={idle ? 'true' : 'false'}
      role="dialog" aria-modal="true" aria-label="专注室">
      {/* 电影感压暗，保证文字可读 */}
      <div className="fr-shade" aria-hidden="true" />
      {/* 漂浮光点：极低密度的「声音在空气里」的景深暗示 */}
      <FloatingNotes count={14} />

      {/* 顶部：品牌 + 退出 */}
      <header className="fr-top">
        <div className="fr-brand">
          <span className="fr-brand-dot" aria-hidden="true" />
          <span>声途 · 专注室</span>
        </div>
        <div className="fr-top-right">
          <span className="fr-pill" role="status" aria-label={playingCount ? `正在播放 ${playingCount} 个音景` : '未播放音景'}>
            {playingCount ? `🔊 ${playingCount}` : '🔇'}
          </span>
          <button className="fr-exit" onClick={close} aria-label="退出专注室（Esc）">
            退出 <kbd>Esc</kbd>
          </button>
        </div>
      </header>

      {/* 中央：番茄计时为主角，北京时间降为一行信息 */}
      <main className="fr-center">
        <div className="fr-eyebrow">SOUND PATH · {period.label.toUpperCase()}</div>

        <div className="fr-timer spot-light" ref={timerRef}>
          <RingProgress size={304} stroke={10} progress={progress} color="rgba(255,255,255,0.96)">
            <div className="fr-timer-digits">{mm}:{ss}</div>
            <div className="fr-timer-state">
              {running ? '静心陪伴中…' : left === minutes * 60 ? `${minutes} 分钟静心` : '已暂停'}
            </div>
          </RingProgress>
        </div>

        <div className="fr-actions">
          {running ? (
            <button className="fr-btn fr-btn-ghost" onClick={pause}>❚❚ 暂停</button>
          ) : (
            <button className="fr-btn fr-btn-solid" onClick={start}>▶ 开始静心</button>
          )}
          <button className="fr-btn fr-btn-ghost" onClick={() => reset(minutes * 60)}>↺ 重置</button>
          {doneCount > 0 && <span className="fr-done">今日已完成 {doneCount} 次</span>}
        </div>

        <div className="fr-metaline" aria-label={`北京时间 ${beijingTime}`}>
          {beijingTime} · {dateText} · {period.label}
        </div>
        <p className="fr-note">睡不着的时候，也可以只听声音，不必计时。</p>
      </main>

      {/* 右侧竖向药丸导轨：时长 + 音量 */}
      <aside className="fr-rail">
        <div className="fr-rail-pill">
          <button className="fr-rail-arrow" onClick={() => changeMinutes(1)} aria-label="增加时长">▲</button>
          <div className="fr-rail-nums" role="group" aria-label="专注时长（分钟）">
            {DURATIONS.map((d) => (
              <button key={d} className="fr-rail-num" data-active={d === minutes ? 'true' : 'false'}
                onClick={() => { setMinutes(d); reset(d * 60); }}
                aria-pressed={d === minutes}>{d}</button>
            ))}
          </div>
          <button className="fr-rail-arrow" onClick={() => changeMinutes(-1)} aria-label="减少时长">▼</button>
        </div>

        <div className="fr-rail-volume">
          <span aria-hidden="true">🔈</span>
          <input
            type="range" min={0} max={1} step={0.02} value={masterVol}
            onChange={(e) => setMaster(parseFloat(e.target.value))}
            aria-label="总音量"
            className="fr-rail-slider"
          />
        </div>
      </aside>

      {/* 底部：极简音景控制条 */}
      <footer className="fr-bottom">
        <div className="fr-sounds">
          {QUICK.map((q) => {
            const locked = Object.keys(q.sounds).some((id) => SOUNDS[id] && !SOUNDS[id].free) && !isMember;
            return (
              <button key={q.id} className="fr-sound" data-active={activeQuick === q.id ? 'true' : 'false'}
                onClick={() => applyQuick(q)} aria-pressed={activeQuick === q.id}
                title={locked ? '包含会员音景' : q.name}>
                <span aria-hidden="true">{q.emoji}</span>
                <span className="fr-sound-name">{q.name}</span>
                {locked && <span className="fr-sound-lock" aria-hidden="true">🔒</span>}
              </button>
            );
          })}
          <button className="fr-sound fr-sound-stop" onClick={stopAll} disabled={!playingCount}>
            ⏹ 停止
          </button>
        </div>
        <div className="fr-hint">空格 开始/暂停 · ↑↓ 调时长 · S 停止声音 · Esc 退出</div>
      </footer>
    </div>
  );
}
