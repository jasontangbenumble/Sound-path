import { useEffect, useState } from 'react';
import { GlassCard, GlassButton, SectionTitle, BreatheCircle, useCountdown, playChime } from '../components/ui';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import { useApp } from '../store/AppContext';
import TiltCard from '../motion/TiltCard';

/* ============================================================
   冥想板块（运动模块内）
   冥想类型 + 呼吸节奏引导 + 时长倒计时 + 环境音
   ============================================================ */

const MEDITATIONS = [
  {
    id: 'mindful',
    name: '正念冥想',
    emoji: '🧘',
    color: '#9b7bff',
    desc: '觉察呼吸与当下',
    detail: '安住于呼吸，觉察念头来去而不跟随。适合开始一天、或需要平静的时刻。',
    minutes: 10,
    sounds: { whiteNoise: 0.35, stream: 0.35 },
    breath: { in: 4, hold: 4, out: 6 },   // 4-4-6
  },
  {
    id: 'body',
    name: '身体扫描',
    emoji: '🫧',
    color: '#2dd4bf',
    desc: '从头到脚放松',
    detail: '把注意力依次放到身体各个部位，释放紧张。适合运动后的恢复与睡前。',
    minutes: 15,
    sounds: { rain: 0.35, crickets: 0.2 },
    breath: { in: 4, hold: 2, out: 6 },
  },
  {
    id: 'sleep',
    name: '睡前冥想',
    emoji: '🌙',
    color: '#8ea2ff',
    desc: '助眠放松',
    detail: '缓慢呼吸配合雨声，让身体沉入床垫，为深度睡眠做准备。',
    minutes: 20,
    sounds: { rain: 0.4, waves: 0.3 },
    breath: { in: 4, hold: 4, out: 8 },
  },
  {
    id: 'focus',
    name: '专注冥想',
    emoji: '🎯',
    color: '#f5a623',
    desc: '收摄心神',
    detail: '短时高频练习，提升专注力。适合学习、工作前的启动。',
    minutes: 5,
    sounds: { pinkNoise: 0.4, wind: 0.3 },
    breath: { in: 4, hold: 2, out: 4 },
  },
];

function MeditationSession({ m, onExit }) {
  const { play, stopAll, setVolume } = useSoundEngine();
  const { state } = useApp();
  const isMember = state.plan !== 'free';
  const [phase, setPhase] = useState('in'); // in / hold / out
  const [step, setStep] = useState(0);

  const { left, running, start, pause } = useCountdown(m.minutes * 60, {
    onComplete: () => { playChime('done'); onExit(); },
  });

  // 启动音景（幂等；未解锁的付费音景跳过，与混音台权限保持一致）
  useEffect(() => {
    stopAll();
    Object.entries(m.sounds).forEach(([id, vol]) => {
      const meta = SOUNDS[id];
      if (!meta) return;
      if (!meta.free && !isMember) return;
      setVolume(id, vol);
      play(id);
    });
    start();
    return () => stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 呼吸相位循环：in → hold → out（暂停时挂起）
  useEffect(() => {
    if (!running) return undefined;
    const seq = [
      { p: 'in', ms: m.breath.in * 1000 },
      { p: 'hold', ms: m.breath.hold * 1000 },
      { p: 'out', ms: m.breath.out * 1000 },
    ].filter((s) => s.ms > 0);
    let i = 0, timer, cancelled = false;
    const run = () => {
      if (cancelled) return;
      setPhase(seq[i % seq.length].p);
      timer = setTimeout(run, seq[i % seq.length].ms);
      i++;
    };
    run();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [m, running]);

  // 引导语步进（暂停时挂起）
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => setStep((s) => (s + 1) % 6), m.breath.in * 1000 + 800);
    return () => clearInterval(t);
  }, [m, running]);

  const phaseText = phase === 'in' ? '吸气' : phase === 'hold' ? '屏息' : '呼气';
  const guides = [
    '把注意力放到呼吸上，感受空气进出身体。',
    `吸气 ${m.breath.in} 秒，让气息充满。`,
    `屏息 ${m.breath.hold} 秒，保持平静。`,
    `缓缓呼气 ${m.breath.out} 秒，放下紧张。`,
    '念头来了，不评判，只是看着它飘过。',
    '想象气息像海潮，一来，一去。',
  ];

  return (
    <div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-3)' }}>
        <button className="session-exit" onClick={onExit} aria-label="退出冥想">✕ 退出冥想</button>
        <div className="session-time">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} / {m.minutes} 分钟
        </div>
      </div>

      <div style={{ fontSize: 32 }} aria-hidden="true">{m.emoji}</div>
      <h3 style={{ fontSize: 'var(--fs-7)', fontWeight: 700, margin: '6px 0 2px' }}>{m.name}</h3>
      <div style={{ fontSize: 'var(--fs-3)', color: 'var(--text-3)' }}>{m.detail}</div>

      <div style={{ display: 'flex', justifyContent: 'center', margin: 'var(--sp-5) 0 var(--sp-2)' }}>
        <BreatheCircle size={186} phase={phase} color={`${m.color}66`} duration={m.breath.in} />
      </div>
      <div style={{ fontSize: 'var(--fs-5)', fontWeight: 650, color: m.color, marginBottom: 'var(--sp-4)' }}>
        {phaseText} · {phase === 'in' ? m.breath.in : phase === 'hold' ? m.breath.hold : m.breath.out} 秒
      </div>

      <div className="session-guide" role="status">{guides[step % guides.length]}</div>

      <div style={{ marginTop: 'var(--sp-4)' }}>
        {!running ? (
          <GlassButton variant="solid" onClick={start}>▶ 继续冥想</GlassButton>
        ) : (
          <GlassButton variant="glass" onClick={pause}>❚❚ 暂停</GlassButton>
        )}
      </div>
    </div>
  );
}

export default function Meditation() {
  const { state } = useApp();
  const isMember = state.plan !== 'free';
  const [active, setActive] = useState(null);

  return (
    <GlassCard className="fade-up" style={{ animationDelay: '0.06s' }}>
      <SectionTitle icon="🧘" tag="MEDITATION · 冥想" title="冥想空间"
        sub="在运动间隙或独处时刻，用呼吸与声音找回内心的平静。" />

      {active ? (
        <MeditationSession m={active} onExit={() => setActive(null)} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(204px, 1fr))', gap: 'var(--sp-3)' }}>
          {MEDITATIONS.map((m, i) => {
            const locked = Object.keys(m.sounds).filter((id) => SOUNDS[id] && !SOUNDS[id].free).length;
            const hasLock = !!locked && !isMember;
            return (
              <TiltCard key={m.id} as="button" max={7} onClick={() => setActive(m)}
                className="meditation-card fade-up" style={{ '--m-color': m.color, animationDelay: `${i * 0.05}s` }}>
                <div className="meditation-emoji" aria-hidden="true">{m.emoji}</div>
                <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-5)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {m.name}
                  {hasLock && <span className="mixer-lock">🔒 Plus</span>}
                </div>
                <div style={{ marginTop: 3, fontSize: 'var(--fs-2)', color: 'var(--text-3)' }}>{m.desc}</div>
                <div className="meditation-foot">
                  ⏱ {m.minutes} 分钟 · {m.breath.in}-{m.breath.hold}-{m.breath.out} 呼吸
                </div>
              </TiltCard>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
