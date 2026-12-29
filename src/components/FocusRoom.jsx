import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, AudioLines, ChevronDown, ChevronUp, CloudRain, Coffee, Lock, LockOpen, Pause,
  PencilLine, Play, RotateCcw, Square, Target, Volume2, VolumeX, Waves, Wind, X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { timerLabel } from '../store/sceneFocus';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import { playChime, useCountdown } from './ui';
import { WarmDial, WarmSegmented, WarmSlider } from './ui/Warm';
import FloatingNotes from '../motion/FloatingNotes';
import '../styles/focus.css';

const DURATIONS = [15, 25, 45, 60];
const MODES = [
  { value: 'down', label: '倒计时' },
  { value: 'up', label: '正计时' },
  { value: 'listen', label: '只听声音' },
];
const QUICK = [
  { name: '沉静专注', Icon: Target, sounds: { whiteNoise: .55, pinkNoise: .25 } },
  { name: '安眠雨夜', Icon: CloudRain, sounds: { rain: .5, crickets: .25 } },
  { name: '安抚焦虑', Icon: Wind, sounds: { stream: .5, wind: .35 } },
  { name: '海边放空', Icon: Waves, sounds: { waves: .6 } },
];

function useIdle(enabled) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let timeout;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setIdle(true), 3000);
    };
    const events = ['mousemove', 'pointerdown', 'touchmove', 'keydown', 'focusin'];
    wake();
    events.forEach(type => window.addEventListener(type, wake, { passive: true }));
    return () => {
      window.clearTimeout(timeout);
      events.forEach(type => window.removeEventListener(type, wake));
    };
  }, [enabled]);
  return enabled && idle;
}

// Keep elapsed time across pauses, including time spent in a background tab.
function useStopwatch() {
  const [started, setStarted] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const elapsed = useRef(0);
  useEffect(() => {
    if (started === null) return;
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [started]);
  return {
    running: started !== null, seconds,
    start() { setStarted(Date.now() - elapsed.current); },
    pause() {
      elapsed.current = Date.now() - started;
      setSeconds(Math.floor(elapsed.current / 1000));
      setStarted(null);
    },
    reset() { setStarted(null); elapsed.current = 0; setSeconds(0); },
  };
}

function Intention({ editing, setEditing }) {
  const [text, setText] = useState('');
  if (!editing) return (
    <button className={text ? 'fr-intention' : 'fr-intention fr-aux'}
      onClick={() => setEditing(true)} aria-label="编辑专注意图" title={text}>
      <PencilLine className="fr-aux" size={15} />
      <span>{text || '写下此刻想安放的念头…'}</span>
    </button>
  );
  return (
    <input className="fr-intention" aria-label="此刻专注意图" placeholder="写下此刻想安放的念头…"
      maxLength={32} autoFocus defaultValue={text}
      onBlur={event => { setText(event.target.value.trim()); setEditing(false); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') event.target.value = text;
        if (event.key === 'Escape' || event.key === 'Enter') event.target.blur();
      }} />
  );
}

export default function FocusRoom({ onExit, timer }) {
  const { period, beijingTime, beijingClock, state } = useApp();
  const { playing, volumes, play, stopAll, setVolume, masterVol, setMaster, ensure } = useSoundEngine();
  const [mode, setMode] = useState('down');
  const [pinned, setPinned] = useState(false);
  const [editing, setEditing] = useState(false);
  const [hasBreak, setHasBreak] = useState(false);
  const pausedSounds = useRef(QUICK[0].sounds);

  // Only the shared scene countdown records a focus session. Rest has its own clock.
  const rest = useCountdown(300, { onComplete: () => playChime('done') });
  const stopwatch = useStopwatch();
  const countingUp = mode === 'up';
  const listening = mode === 'listen';
  const resting = mode === 'down' && hasBreak;
  const clock = countingUp ? stopwatch : resting ? rest : timer;
  const finished = mode === 'down' && clock.finished;
  const seconds = countingUp ? stopwatch.seconds : clock.left;
  const duration = resting ? 300 : timer.minutes * 60;
  const progress = countingUp ? seconds % 60 / 60 : 1 - seconds / duration;
  const idle = useIdle(!listening && clock.running && !pinned && !editing);

  const tracks = Object.keys(playing);
  const hasSound = tracks.length > 0;
  const running = listening ? hasSound : clock.running;
  const presets = QUICK.map(preset => {
    const available = Object.entries(preset.sounds).filter(([id]) => SOUNDS[id].free || state.plan !== 'free');
    const active = hasSound && tracks.length === available.length &&
      available.every(([id, level]) => playing[id] && volumes[id] === level);
    return { ...preset, available, active, locked: available.length !== Object.keys(preset.sounds).length };
  });

  function apply(sounds) {
    stopAll();
    for (const [id, level] of Object.entries(sounds)) {
      setVolume(id, level);
      play(id);
    }
  }
  function stop() {
    if (hasSound) pausedSounds.current = Object.fromEntries(tracks.map(id => [id, volumes[id] ?? .5]));
    stopAll();
  }

  function changeMode(next) {
    if (mode === next) return;
    if (!listening && clock.running) clock.pause();
    setMode(next);
  }
  function reset() {
    clock.reset();
    if (resting) setHasBreak(false);
  }
  function changeDuration(value) {
    changeMode('down');
    if (hasBreak) rest.reset();
    setHasBreak(false);
    timer.setMinutes(value);
  }
  function stepDuration(delta) {
    const i = DURATIONS.indexOf(timer.minutes);
    const next = DURATIONS[Math.min(DURATIONS.length - 1, Math.max(0, i < 0 ? 1 : i + delta))];
    if (next !== timer.minutes || mode !== 'down' || resting) changeDuration(next);
  }
  function startRest() {
    ensure();
    timer.reset();
    setHasBreak(true);
    rest.reset();
    rest.start();
  }
  function toggle() {
    if (listening) {
      if (hasSound) stop();
      else apply(pausedSounds.current);
    } else if (clock.running) {
      clock.pause();
    } else {
      ensure();
      if (finished) {
        setHasBreak(false);
        timer.start();
      } else clock.start();
    }
  }

  const shortcut = useEffectEvent(event => {
    if (event.defaultPrevented || event.isComposing || event.target.type === 'text' ||
        event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape') onExit();
    else if (event.code === 'Space' || event.key === ' ') {
      if (!event.repeat) toggle();
    } else if (event.key === 'ArrowUp') stepDuration(1);
    else if (event.key === 'ArrowDown') stepDuration(-1);
    else if (event.key === 's' || event.key === 'S') stop();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const paused = !running && !finished && (countingUp ? seconds > 0 : seconds < duration);
  const status = paused ? '已暂停' : resting ? (finished ? '小憩结束' : '小憩片刻')
    : finished ? '静心完成' : countingUp ? '正计时' : running ? '静心陪伴中' : timer.minutes + ' 分钟静心';
  const action = listening ? (running ? '暂停声景' : '播放声景')
    : running ? '暂停' : resting ? '继续小憩' : paused ? '继续静心' : '开始静心';
  const pinText = pinned ? '恢复自动隐退' : '锁定常显';
  const LockIcon = pinned ? Lock : LockOpen;

  return (
    <div className="focus-room warm-ui" data-idle={idle} role="dialog" aria-modal="true" aria-label="专注室">
      <FloatingNotes count={18} />
      <header className="fr-top fr-aux">
        <div className="fr-brand">
          <i aria-hidden="true" />
          <div><p>FOCUS ROOM</p><h1>声途 · 专注室</h1></div>
          <time aria-label={'北京时间 ' + beijingTime}>
            {beijingClock.getUTCMonth() + 1} 月 {beijingClock.getUTCDate()} 日 · {period.label} {beijingTime}
          </time>
        </div>
        <div className="fr-tools">
          <button className="warm-btn warm-icon-btn" aria-label={pinText} title={pinText}
            aria-pressed={pinned} onClick={() => setPinned(!pinned)}><LockIcon size={17} /></button>
          <button className="warm-btn" aria-label="退出专注室（Esc）" onClick={onExit}><X size={17} />退出</button>
        </div>
      </header>

      <main className="fr-center">
        <div className="fr-aux fr-modes">
          <WarmSegmented label="静心模式" options={MODES} value={mode} onChange={changeMode} />
        </div>
        <Intention editing={editing} setEditing={setEditing} />
        <div className="fr-stage">
          <div className="fr-dial" data-finished={finished}>
            <WarmDial progress={progress} running={running} ticks={!listening} listening={listening}>
              {listening ? <>
                <AudioLines className="fr-waves" size={40} />
                <p className="fr-state">{presets.find(p => p.active)?.name || (hasSound ? '声景播放中' : '只听声音')}</p>
              </> : <>
                <time className="fr-digits" role="timer">{timerLabel(seconds)}</time>
                <p className="fr-state">{status}</p>
              </>}
            </WarmDial>
          </div>

          <aside className="fr-rail fr-aux" aria-label="时长和音量">
            {mode === 'down' && !resting && (
              <div className="fr-length fr-glass" role="group" aria-label="专注时长（分钟）">
                <button aria-label="增加时长" onClick={() => stepDuration(1)}><ChevronUp size={17} /></button>
                {DURATIONS.map(d => (
                  <button key={d} aria-pressed={timer.minutes === d}
                    aria-label={d + ' 分钟'} onClick={() => changeDuration(d)}>{d}</button>
                ))}
                <button aria-label="减少时长" onClick={() => stepDuration(-1)}><ChevronDown size={17} /></button>
              </div>
            )}
            <div className="fr-volume fr-glass" title={'总音量 ' + Math.round(masterVol * 100) + '%'}>
              {masterVol ? <Volume2 size={17} /> : <VolumeX size={17} />}
              <div><WarmSlider label="总音量" value={masterVol} onChange={setMaster} vertical /></div>
            </div>
          </aside>
        </div>

        {finished ? (
          <div className="fr-complete fr-glass" role="status">
            <p>今日已专注 {timer.stats.focus} 次</p>
            <div className="fr-actions">
              <button className="warm-btn warm-primary" onClick={toggle}><RotateCcw size={16} />再专注一轮</button>
              <button className="warm-btn" onClick={startRest}><Coffee size={16} />小憩 5 分钟</button>
            </div>
          </div>
        ) : (
          <div className="fr-aux fr-bottom">
            <div className="fr-actions">
              <button className={running ? 'warm-btn' : 'warm-btn warm-primary'} onClick={toggle}>
                {running ? <Pause size={17} /> : <Play size={17} />}{action}
              </button>
              {!listening && <button className="warm-btn warm-icon-btn" onClick={reset}
                title={resting ? '结束小憩' : '重置'} aria-label={resting ? '结束小憩' : '重置'}>
                <RotateCcw size={17} />
              </button>}
            </div>
            <p>{listening ? '选择下方声景，让声音陪伴此刻。' : '也可以只听声音，不必计时。'}</p>
          </div>
        )}
      </main>

      <footer className="fr-footer fr-aux">
        <div className="fr-sounds fr-glass" role="group" aria-label="声景预设">
          {presets.map(({ name, Icon, available, locked, active }) => (
            <button key={name} aria-pressed={active} onClick={() => apply(Object.fromEntries(available))}
              disabled={!available.length} title={locked ? (available.length ? '仅播放免费音轨' : '会员专享') : name}>
              <Icon size={17} />{name}
              {locked && <Lock className="fr-lock" size={10} />}
            </button>
          ))}
          <button onClick={stop} disabled={!hasSound}><Square size={15} />停止</button>
        </div>
        <div className="fr-meta">
          <span>今日已专注 {timer.stats.focus} 次</span>
          <p>
            <span><kbd>Space</kbd> 开始 / 暂停</span>
            <span><kbd><ArrowUp size={13} /><ArrowDown size={13} /></kbd> 时长</span>
            <span><kbd>S</kbd> 停止声音</span>
            <span><kbd>Esc</kbd> 退出</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
