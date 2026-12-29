import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Flower2, Focus, LockKeyhole, MoonStar, Pause, PersonStanding, Play, X,
} from 'lucide-react';
import { useCountdown, playChime } from '../components/ui';
import { BreatheCircle, WarmHeading } from '../components/ui/Warm';
import { engine, SOUNDS } from '../audio/engine';
import { useApp } from '../store/AppContext';
import { timerLabel } from '../store/sceneFocus';

const MEDITATIONS = [
  {
    id: 'mindful', name: '正念冥想', Icon: Flower2, minutes: 10,
    desc: '觉察呼吸与当下',
    detail: '把注意力放在鼻尖，感受气息的一进一出。让念头轻轻飘过。',
    sounds: { whiteNoise: 0.35, stream: 0.35 },
    breath: { in: 4, hold: 4, out: 6 },
  },
  {
    id: 'body', name: '身体扫描', Icon: PersonStanding, minutes: 15,
    desc: '从头到脚放松',
    detail: '从额头、肩颈到脚趾，依次感受身体每一处的松紧。',
    sounds: { rain: 0.35, crickets: 0.2 },
    breath: { in: 4, hold: 2, out: 6 },
  },
  {
    id: 'sleep', name: '睡前冥想', Icon: MoonStar, minutes: 20,
    desc: '随雨声慢慢入眠',
    detail: '听窗外的雨，慢慢呼气，把身体的重量交给床垫。',
    sounds: { rain: 0.4, waves: 0.3 },
    breath: { in: 4, hold: 4, out: 8 },
  },
  {
    id: 'focus', name: '专注冥想', Icon: Focus, minutes: 5,
    desc: '收回散落的注意力',
    detail: '留意呼吸的节奏，给接下来的学习或工作留一点准备时间。',
    sounds: { pinkNoise: 0.4, wind: 0.3 },
    breath: { in: 4, hold: 2, out: 4 },
  },
];

const GUIDES = {
  in: '轻轻吸气，感受空气进入身体。',
  hold: '稍作停留，让肩膀自然放松。',
  out: '慢慢呼气，放下紧张。',
};

function MeditationSession({ session, isMember, onExit }) {
  const panel = useRef(null);
  const { name, detail, minutes, breath, sounds, Icon } = session;
  const { left, running, start, pause } = useCountdown(minutes * 60, {
    autoStart: true,
    onComplete: () => { playChime('done'); onExit(); },
  });

  useEffect(() => {
    panel.current.scrollIntoView({ block: 'center' });
    panel.current.focus({ preventScroll: true });
    engine.stopAll();
    for (const [id, volume] of Object.entries(sounds)) {
      if (!SOUNDS[id].free && !isMember) continue;
      engine.setVolume(id, volume);
      engine.play(id);
    }
    return () => engine.stopAll();
  }, [sounds, isMember]);

  // Bind the breathing guide to the timer so it stays in step after a pause.
  const offset = (minutes * 60 - left) % (breath.in + breath.hold + breath.out);
  const phase = offset < breath.in ? 'in' : offset < breath.in + breath.hold ? 'hold' : 'out';
  const phaseText = phase === 'in' ? '吸气' : phase === 'hold' ? '屏息' : '呼气';

  return (
    <section className="warm-card meditation-session" aria-label={name} tabIndex={-1} ref={panel}>
      <div className="meditation-tools">
        <button className="warm-btn" onClick={onExit}><X size={16} />退出冥想</button>
        <time role="timer">{timerLabel(left)} / {minutes} 分钟</time>
      </div>
      <h3><Icon size={22} />{name}</h3>
      <p>{detail}</p>
      <div className="meditation-circle" data-paused={!running}>
        <BreatheCircle size={186} phase={phase} duration={breath[phase]} />
      </div>
      <span>{running ? phaseText + ' · ' + breath[phase] + ' 秒' : '已暂停'}</span>
      <p role="status">{running ? GUIDES[phase] : '准备好后，继续刚才的呼吸。'}</p>
      {running ? (
        <button className="warm-btn" onClick={pause}><Pause size={16} />暂停</button>
      ) : (
        <button className="warm-btn warm-primary" onClick={start}><Play size={16} />继续冥想</button>
      )}
    </section>
  );
}

export default function Meditation({ onStart }) {
  const { state } = useApp();
  const isMember = state.plan !== 'free';
  const [active, setActive] = useState(null);
  const list = useRef(null);
  const last = useRef(null);

  useEffect(() => {
    if (active) last.current = active.id;
    else if (last.current) list.current.querySelector(`[data-session="${last.current}"]`)?.focus();
  }, [active]);

  return (
    <section>
      <WarmHeading eyebrow="MEDITATION" title="冥想空间" />
      {active ? (
        <MeditationSession session={active} isMember={isMember} onExit={() => setActive(null)} />
      ) : (
        <div className="warm-grid meditation-list" ref={list}>
          {MEDITATIONS.map(session => {
            const { id, name, Icon, minutes, sounds, desc, breath } = session;
            const hasLockedTrack = !isMember && Object.keys(sounds).some(key => !SOUNDS[key].free);
            return (
              <button key={id} className="warm-card meditation-option"
                data-session={id}
                onClick={() => { onStart(); setActive(session); }}>
                <span className="warm-icon"><Icon size={22} /></span>
                <span className="meditation-hint">
                  {hasLockedTrack && (
                    <LockKeyhole size={13} aria-label="含 Plus 音轨" title="含 Plus 音轨，免费用户仅播放基础音轨" />
                  )}
                  <ArrowUpRight size={18} />
                </span>
                <strong>{name}</strong>
                <span className="meditation-desc">{desc}</span>
                <span className="meditation-length">
                  {minutes} 分钟 · {breath.in}-{breath.hold}-{breath.out} 呼吸
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
