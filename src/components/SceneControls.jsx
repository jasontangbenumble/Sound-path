import { useEffect, useRef } from 'react';
import {
  AudioLines, CloudRain, Flame, Minus, Moon, Music2, Pause, Play, RotateCcw, SlidersHorizontal,
  Timer, Volume1, Volume2, VolumeX, Waves, Wind, X,
} from 'lucide-react';
import { timerLabel } from '../store/sceneFocus';
import { SOUNDS } from '../audio/engine';
import { createHeroMeter } from '../audio/heroMeter';

const TRACK_ICONS = {
  waves: Waves, wind: Wind, rain: CloudRain, pinkNoise: AudioLines, fire: Flame,
  whiteNoise: Minus, stream: Music2, crickets: Moon,
};

function wave(time, level) {
  let d = '';
  for (let i = 0; i < 30; i++) {
    const shape = Math.sin(i * .49 + time) * .55 + Math.cos(i * .86 - time * .7) * .45;
    const envelope = Math.sin(i * Math.PI / 29);
    const amp = .9 + Math.abs(shape) * (5 + level * 10) * (.4 + envelope * .6);
    d += 'M' + (i * 4 + 1) + ' 15v' + amp.toFixed(1) + 'm0 -' + amp.toFixed(1) + 'v-' + amp.toFixed(1);
  }
  return d;
}
const resting = wave(0, 0);

function Waveform({ active }) {
  const path = useRef(null);
  useEffect(() => {
    const line = path.current;
    if (!active) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const meter = createHeroMeter();
    const player = line.closest('.sp-player');
    let id, last = 0;
    function draw(now) {
      if (document.hidden || motion.matches) return;
      if (now - last > 42) {
        last = now;
        const level = meter.read();
        line.setAttribute('d', wave(now / 470, level));
        player.style.setProperty('--sound', level.toFixed(2));
      }
      id = requestAnimationFrame(draw);
    }
    function update() {
      cancelAnimationFrame(id);
      if (document.hidden || motion.matches) line.setAttribute('d', resting);
      else id = requestAnimationFrame(draw);
    }
    update();
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(id);
      meter.dispose();
      player.style.removeProperty('--sound');
      line.setAttribute('d', resting);
      document.removeEventListener('visibilitychange', update);
      motion.removeEventListener('change', update);
    };
  }, [active]);

  return <svg className="sp-wave" viewBox="0 0 118 30" aria-hidden="true">
    <path ref={path} d={resting} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
  </svg>;
}

export function Player({ mix, open, disabled }) {
  const playing = mix.current.length > 0;
  const names = mix.selected.map(id => SOUNDS[id].name);
  const summary = names.length <= 2 ? names.join(' · ') : names[0] + ' 等 ' + names.length + ' 轨';
  return (
    <div className="sp-controls">
      <button className="sp-player sp-glass" onClick={mix.togglePlay} data-on={playing}
        aria-pressed={playing} aria-label={(playing ? '暂停声景' : '播放声景') + ' ' + names.join('、')}>
        <span className="sp-play-mark">
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </span>
        <span className="sp-player-label">{summary}</span>
        <Waveform active={playing && !!mix.master && !disabled} />
      </button>
      <button className="sp-mix-button sp-glass" onClick={open} aria-haspopup="dialog">
        <SlidersHorizontal size={17} /> 调音台
      </button>
    </div>
  );
}

export function Range({ name, value, change }) {
  return <input className="sp-range" aria-label={name} aria-valuetext={Math.round(value * 100) + '%'}
    style={{ '--fill': Math.round(value * 100) + '%' }}
    type="range" min="0" max="1" step=".01" value={value} onChange={e => change(Number(e.target.value))} />;
}

export function VolumeIcon({ value }) {
  const Icon = !value ? VolumeX : value < .5 ? Volume1 : Volume2;
  return <Icon size={19} />;
}

function Mixer({ mix, period }) {
  return <>
    <p className="sp-defaults">{period.label}推荐 · {Object.keys(mix.defaults).map(id => SOUNDS[id].name).join(' + ')}</p>
    <div className="sp-tracks">
      {mix.ids.map(id => {
        const Icon = TRACK_ICONS[id];
        const playing = mix.current.includes(id);
        const { name } = SOUNDS[id];
        return (
          <div key={id} className="sp-track" data-on={playing}>
            <button aria-label={name} aria-pressed={playing} onClick={() => mix.setTrack(id)}>
              <Icon size={20} />{name}
              <span className="sp-switch" aria-hidden="true"><i /></span>
            </button>
            <div className="sp-level">
              <Range name={name + '音量'} value={mix.volume(id)} change={value => mix.setTrack(id, value)} />
              <span>{Math.round(mix.volume(id) * 100)}%</span>
            </div>
          </div>
        );
      })}
    </div>
    <div className="sp-drawer-foot">
      <label className="sp-overall">
        <VolumeIcon value={mix.master} />总音量
        <Range name="混音总音量" value={mix.master} change={mix.setMaster} />
        <span>{Math.round(mix.master * 100)}%</span>
      </label>
      <button className="sp-restore" onClick={mix.restore}><RotateCcw size={16} /> 恢复推荐配比</button>
      <button className="sp-primary" onClick={mix.togglePlay}>
        {mix.current.length ? <><Pause size={16} />暂停</> : <><Play size={16} />播放</>}
      </button>
    </div>
  </>;
}

function FocusTimer({ timer }) {
  const { running, left, minutes, finished } = timer;
  return (
    <div className="sp-timer">
      <p>{finished ? '这一段专注已完成' : running ? '专注进行中' : left < minutes * 60 ? '已暂停' : '选择专注时长'}</p>
      <time role="timer">{timerLabel(left)}</time>
      <div className="sp-length">
        {[15, 25, 45, 60].map(n => (
          <button key={n} aria-pressed={minutes === n} disabled={running}
            onClick={() => timer.setMinutes(n)}>{n} 分钟</button>
        ))}
      </div>
      <div className="sp-timer-actions">
        <button className="sp-restore" onClick={timer.reset}><RotateCcw size={16} /> 重置</button>
        <button className="sp-primary" onClick={running ? timer.pause : timer.start}>
          {running ? '暂停计时' : finished ? '再来一次' : left < minutes * 60 ? '继续计时' : '开始专注'}
        </button>
      </div>
    </div>
  );
}

export function ScenePanel({ type, mix, timer, period, onClose }) {
  const ref = useRef(null);
  const isMixer = type === 'mixer';
  const Icon = isMixer ? SlidersHorizontal : Timer;
  const title = isMixer ? '声景调音台' : '专注定时';

  useEffect(() => {
    const panel = ref.current;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog className="sp-drawer" ref={ref} aria-label={title} data-type={type}
      onClick={e => { if (e.target === ref.current) onClose(); }}
      onCancel={e => { e.preventDefault(); onClose(); }}>
      <div className="sp-drawer-body">
        <header>
          <h2><Icon size={22} />{title}</h2>
          <button aria-label={'关闭' + title} onClick={onClose}><X size={20} /></button>
        </header>
        {isMixer ? <Mixer mix={mix} period={period} /> : <FocusTimer timer={timer} />}
      </div>
    </dialog>
  );
}
