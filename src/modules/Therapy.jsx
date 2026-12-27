import { useEffect, useRef, useState } from 'react';
import { GlassCard, GlassButton, SectionTitle, BreatheCircle, useCountdown, playChime } from '../components/ui';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import { useApp } from '../store/AppContext';
import TiltCard from '../motion/TiltCard';

/* ============================================================
   治疗模块 — 引导式放松会话
   自然音 + 呼吸引导，辅助失眠 / 焦虑 / 抑郁情绪 / 专注力
   （辅助放松工具，不替代专业医疗诊断与治疗）
   ============================================================ */

/* 呼吸节律：与每段引导词一致（避免“文案说 4-7-8、动画却是 4-2-4”） */
const RHYTHMS = {
  relax: { in: 4, hold: 2, out: 6, label: '4-2-6 呼吸' },
  '478': { in: 4, hold: 7, out: 8, label: '4-7-8 呼吸' },
  coherent: { in: 5, hold: 0, out: 5, label: '5-5 共振呼吸' },
};

const THERAPIES = [
  {
    id: 'sleep',
    name: '安然入睡',
    emoji: '🌙',
    color: '#8ea2ff',
    desc: '针对失眠与入睡困难',
    detail: '配合雨声与夏夜虫鸣，跟随呼吸引导，让身体逐步放松、放慢脑波，自然进入睡眠状态。',
    minutes: 20,
    rhythm: 'relax',
    sounds: { rain: 0.5, crickets: 0.3 },
    guide: [
      '找一个舒服的姿势躺下，闭上眼睛。',
      '把注意力放到呼吸上，不用改变它，只是观察。',
      '吸气时感受空气进入身体，呼气时把紧张一起呼出去。',
      '想象你正躺在雨夜的窗边，雨声包裹着你。',
      '让思绪像雨滴一样，来，又落下去。',
      '身体开始变得沉重、温暖，这是睡意到来的信号。',
    ],
  },
  {
    id: 'anxiety',
    name: '安抚焦虑',
    emoji: '🫧',
    color: '#6fc7b8',
    desc: '缓解紧张、焦虑与不安',
    detail: '4-7-8 呼吸法结合溪流与微风，通过副交感神经激活，帮助你在几分钟内降低心率、平复情绪。',
    minutes: 10,
    rhythm: '478',
    sounds: { stream: 0.5, wind: 0.35 },
    guide: [
      '坐直或平躺，双手轻轻放在腹部。',
      '用鼻子吸气 4 秒，感受腹部鼓起。',
      '屏住呼吸 7 秒，保持平静。',
      '用嘴巴缓缓呼气 8 秒，感受身体下沉。',
      '重复这个节奏，让呼吸越来越慢、越来越深。',
      '紧张感像溪水一样流走，你只是安静地存在。',
    ],
  },
  {
    id: 'mood',
    name: '情绪疗愈',
    emoji: '🌸',
    color: '#ff9ec0',
    desc: '抚慰低落与抑郁情绪',
    detail: '温柔的海浪与粉红噪音陪伴，练习「不评判地觉察情绪」，给自己一个安全的心理容器。',
    minutes: 15,
    rhythm: 'coherent',
    sounds: { waves: 0.55, pinkNoise: 0.25 },
    guide: [
      '闭上眼睛，感受此刻身体里所有的感受。',
      '不做任何评判，只是让它们存在。',
      '把情绪想象成一片海浪，来，又退去。',
      '你不等于你的情绪，你只是那片海。',
      '每一次呼吸，都是一次新的开始。',
      '你已经足够好，此刻不需要任何表现。',
    ],
  },
  {
    id: 'focus',
    name: '专注力修复',
    emoji: '🧠',
    color: '#9db2ff',
    desc: '找回专注与内在秩序',
    detail: '用于注意力涣散、思绪纷乱时。白噪音建立听觉屏障，配合觉察练习，把散落的注意力一次次温柔地拉回。',
    minutes: 10,
    rhythm: 'relax',
    sounds: { whiteNoise: 0.5, rain: 0.3 },
    guide: [
      '坐好，背部自然挺直，肩膀放松。',
      '把注意力放在呼吸上，数每一次呼气。',
      '走神了也没关系，这是练习的一部分。',
      '发现走神时，温柔地把注意力带回来。',
      '每一次拉回，都是一次注意力的肌肉训练。',
      '现在你更专注、更清醒、更安定。',
    ],
  },
];

function TherapyCard({ t, onStart }) {
  const rhythm = RHYTHMS[t.rhythm];
  return (
    <TiltCard as="button" max={7} className="therapy-card fade-up"
      style={{ '--t-color': t.color }} onClick={() => onStart(t)}>
      <div className="therapy-emoji" aria-hidden="true">{t.emoji}</div>
      <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-6)', fontWeight: 650 }}>{t.name}</div>
      <div style={{ marginTop: 3, fontSize: 'var(--fs-3)', color: 'var(--text-3)' }}>{t.desc}</div>
      <div style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--fs-3)', color: 'var(--text-2)', lineHeight: 1.7, flex: 1 }}>
        {t.detail}
      </div>
      <div className="therapy-foot">
        <span style={{ fontSize: 'var(--fs-2)', color: 'var(--text-3)' }}>约 {t.minutes} 分钟 · {rhythm.label}</span>
        <span className="therapy-cta">开始引导 ▸</span>
      </div>
    </TiltCard>
  );
}

/* —— 引导会话 —— */
function Session({ t, onExit }) {
  const { play, stopAll, setVolume } = useSoundEngine();
  const { state } = useApp();
  const isMember = state.plan !== 'free';
  const rhythm = RHYTHMS[t.rhythm];

  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState('in'); // in / hold / out
  const timerRef = useRef(null);

  const totalSteps = t.guide.length;
  const secPerStep = (t.minutes * 60) / totalSteps;

  const { left, running, start, pause } = useCountdown(t.minutes * 60, {
    onComplete: () => { playChime('done'); onExit(); },
  });

  // 启动音景（play 幂等，兼容 StrictMode 双执行）
  useEffect(() => {
    stopAll();
    Object.entries(t.sounds).forEach(([id, vol]) => {
      if (!SOUNDS[id].free && !isMember) return;
      setVolume(id, vol);
      play(id);
    });
    start();
    return () => { stopAll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 引导步进（暂停时挂起，避免“暂停后引导继续跑”）
  useEffect(() => {
    if (!running) return undefined;
    timerRef.current = setInterval(() => {
      setStep((s) => (s + 1) % totalSteps);
    }, secPerStep * 1000);
    return () => clearInterval(timerRef.current);
  }, [secPerStep, totalSteps, running]);

  // 呼吸相位（与疗程节律一致；暂停时挂起）
  useEffect(() => {
    if (!running) return undefined;
    const seq = [
      { p: 'in', ms: rhythm.in * 1000 },
      ...(rhythm.hold > 0 ? [{ p: 'hold', ms: rhythm.hold * 1000 }] : []),
      { p: 'out', ms: rhythm.out * 1000 },
    ];
    let i = 0, timer;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      setPhase(seq[i % seq.length].p);
      timer = setTimeout(run, seq[i % seq.length].ms);
      i++;
    };
    run();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [rhythm.in, rhythm.hold, rhythm.out, running]);

  const pct = Math.round((step / totalSteps) * 100);

  return (
    <GlassCard strong className="fade-up session-card" style={{ '--t-color': t.color }}>
      <div className="session-head">
        <button className="session-exit" onClick={onExit} aria-label="退出会话">✕ 退出会话</button>
        <span className="session-time">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      </div>

      <div style={{ fontSize: 34 }} aria-hidden="true">{t.emoji}</div>
      <h2 style={{ fontSize: 'var(--fs-7)', fontWeight: 700 }}>{t.name} · 进行中</h2>
      <div style={{ marginTop: 4, fontSize: 'var(--fs-2)', color: 'var(--text-3)' }}>
        {rhythm.label} · 进度 {pct}%
      </div>

      {/* 进度条 */}
      <div className="session-progress">
        <div className="session-progress-fill"
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${t.color}88, ${t.color})` }} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', margin: 'var(--sp-5) 0 var(--sp-2)' }}>
        <BreatheCircle size={208} phase={phase} color={`${t.color}66`} duration={rhythm.in} />
      </div>

      <div className="session-guide" role="status">{t.guide[step]}</div>

      <div style={{ marginTop: 'var(--sp-4)', display: 'flex', justifyContent: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
        {running ? (
          <GlassButton variant="glass" onClick={pause}>❚❚ 暂停</GlassButton>
        ) : (
          <GlassButton variant="solid" onClick={start}>▶ 继续</GlassButton>
        )}
      </div>
      <div style={{ marginTop: 'var(--sp-4)', fontSize: 'var(--fs-1)', color: 'var(--text-3)', lineHeight: 1.7 }}>
        提示：声途治疗模块是放松辅助工具，不能替代专业医疗诊断。若情绪困扰持续影响生活，请及时联系专业心理医生或拨打心理援助热线。
      </div>
    </GlassCard>
  );
}

export default function Therapy() {
  const [active, setActive] = useState(null);

  return (
    <div>
      {active ? (
        <Session t={active} onExit={() => setActive(null)} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
          <GlassCard>
            <SectionTitle icon="🫧" tag="THERAPY · 治疗" title="治疗 · 声疗工坊"
              sub="用自然音与呼吸引导，辅助睡眠、情绪与专注。选择一个主题，开始一次温柔的自愈。" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(264px, 1fr))', gap: 'var(--sp-4)' }}>
              {THERAPIES.map((t) => (
                <TherapyCard key={t.id} t={t} onStart={setActive} />
              ))}
            </div>
          </GlassCard>
          <GlassCard style={{ padding: 'var(--sp-4)' }}>
            <div style={{ fontSize: 'var(--fs-3)', color: 'var(--text-3)', lineHeight: 1.8 }}>
              <b style={{ color: 'var(--text-2)' }}>健康提示：</b>
              声途提供的所有治疗与放松内容均属辅助性自我调节工具，不构成医疗建议。若您正经历严重的失眠、抑郁或焦虑症状，请务必寻求专业医生的帮助。全国心理援助热线：<b style={{ color: 'var(--gold-2)' }}>12356</b>（24 小时）。
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
