import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock3, Focus, Leaf, MoonStar, Pause, Play, Waves, X } from 'lucide-react';
import { playChime, useCountdown } from '../components/ui';
import { BreatheCircle, SubpageBackdrop, WarmHeading } from '../components/ui/Warm';
import { engine, SOUNDS } from '../audio/engine';
import { useApp } from '../store/AppContext';
import { timerLabel } from '../store/sceneFocus';
import '../styles/therapy.css';

const RELAX = { in: 4, hold: 2, out: 6, label: '4-2-6 呼吸' };
const THERAPIES = [
  {
    name: '安然入睡', Icon: MoonStar, glow: '181 180 202',
    detail: '听窗外的雨，慢慢松开肩膀。把今天的思绪留在夜色里。',
    minutes: 20, rhythm: RELAX, sounds: { rain: .5, crickets: .3 },
    guide: [
      '找一个舒服的姿势躺下，轻轻闭上眼睛。',
      '把注意力放到呼吸上，只是观察。',
      '留意空气经过鼻尖的感觉，慢慢呼气。',
      '想象你正躺在雨夜的窗边，听雨点轻轻敲着玻璃。',
      '让思绪像雨滴一样，来，又落下去。',
      '感受床垫托住身体的重量。',
    ],
  },
  {
    name: '安抚焦虑', Icon: Leaf, glow: '166 192 176',
    detail: '想象溪水流过脚边，微风穿过树梢。跟着自己的节奏呼吸。',
    minutes: 10, rhythm: { in: 4, hold: 7, out: 8, label: '4-7-8 呼吸' },
    sounds: { stream: .5, wind: .35 },
    guide: [
      '坐下或平躺，双手轻轻放在腹部。',
      '吸气时，留意腹部的起伏。',
      '跟着光圈短暂停留，也可以随时恢复自然呼吸。',
      '慢慢呼气，感受身体下沉。',
      '留意身边的声音，按舒服的节奏呼吸。',
      '想象溪水从脚边流过，再慢慢流远。',
    ],
  },
  {
    name: '情绪疗愈', Icon: Waves, glow: '207 174 162',
    detail: '让潮水带着情绪起落。听一会儿海，给当下的感受留些空间。',
    minutes: 15, rhythm: { in: 5, hold: 0, out: 5, label: '5-5 共振呼吸' },
    sounds: { waves: .55, pinkNoise: .25 },
    guide: [
      '闭上眼睛，感受此刻身体里所有的感受。',
      '不做任何评判，只是让它们存在。',
      '把情绪想象成一片海浪，来，又退去。',
      '想象自己坐在岸边，安静地看着海面。',
      '听听每一次呼吸之间的安静。',
      '准备好的时候，慢慢睁开眼睛。',
    ],
  },
  {
    name: '专注力修复', Icon: Focus, glow: '219 193 150',
    detail: '在细雨和白噪音里，数一数呼吸，把散落的注意力轻轻带回来。',
    minutes: 10, rhythm: RELAX, sounds: { whiteNoise: .5, rain: .3 },
    guide: [
      '坐好，背部自然挺直，肩膀放松。',
      '把注意力放在呼吸上，数每一次呼气。',
      '走神了也没关系，这是练习的一部分。',
      '发现走神时，温柔地把注意力带回来。',
      '听一会儿雨声，然后再回到呼吸上。',
      '睁开眼睛，看看今天想先做的一件事。',
    ],
  },
];

// A small set of quiet contour lines. Their spacing and peaks vary by session.
function Contours({ index }) {
  const ridge = [162, 64, 116, 212][index];
  return (
    <svg viewBox="0 0 280 110" preserveAspectRatio="none" aria-hidden="true" className="ritual-contours">
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M-30 ${78 + i * 3} Q${ridge * .35} ${110 - i * 4}, ${ridge} ${64 + i * 3} T330 ${73 - i * 4}`} />
      ))}
    </svg>
  );
}

function Session({ therapy, onExit }) {
  const { state } = useApp();
  const { sounds, name, rhythm, minutes, guide } = therapy;
  const duration = minutes * 60;
  const { left, running, start, pause } = useCountdown(duration, {
    autoStart: true,
    onComplete() { playChime(); onExit(); },
  });

  useEffect(() => {
    engine.stopAll();
    for (const [id, volume] of Object.entries(sounds)) {
      if (!SOUNDS[id].free && state.plan === 'free') continue;
      engine.setVolume(id, volume);
      engine.play(id);
    }
    return () => engine.stopAll();
  }, [sounds, state.plan]);

  const elapsed = duration - left;
  const offset = elapsed % (rhythm.in + rhythm.hold + rhythm.out);
  const phase = offset < rhythm.in ? 'in' : offset < rhythm.in + rhythm.hold ? 'hold' : 'out';
  const step = Math.min(guide.length - 1, Math.floor(elapsed / duration * guide.length));
  return (
    <section className="ritual-session">
      <WarmHeading eyebrow="SOUND THERAPY" title={name} subtitle={rhythm.label}
        action={<button autoFocus className="warm-btn" onClick={onExit}><X size={16} />退出会话</button>} />
      <div className="warm-card ritual-guide" data-paused={!running}>
        <time role="timer">{timerLabel(left)}</time>
        <div className="ritual-progress"><span style={{ width: elapsed / duration * 100 + '%' }} /></div>
        <BreatheCircle phase={phase} duration={rhythm[phase]} />
        <p role="status">{running ? guide[step] : '已暂停'}</p>
        <button className={running ? 'warm-btn' : 'warm-btn warm-primary'} onClick={running ? pause : start}>
          {running ? <><Pause size={16} />暂停</> : <><Play size={16} />继续</>}
        </button>
      </div>
    </section>
  );
}

export default function Therapy() {
  const [active, setActive] = useState(null);
  const list = useRef(null);
  const last = useRef(null);
  useEffect(() => {
    if (!active && last.current !== null) list.current.children[last.current].focus();
  }, [active]);

  return (
    <SubpageBackdrop className="therapy-page">
      {active ? <Session therapy={active} onExit={() => setActive(null)} /> : (
        <section>
          <WarmHeading eyebrow="SOUND THERAPY" title="治疗 · 声疗工坊"
            subtitle="选一段自然音，跟随光圈，慢慢呼吸。" />
          <div className="warm-grid rituals" ref={list}>
            {THERAPIES.map((therapy, index) => {
              const { name, minutes, rhythm, detail, Icon, glow } = therapy;
              return (
                <button key={name} className="warm-card ritual" style={{ '--glow': glow }}
                  onClick={() => { last.current = index; setActive(therapy); }}>
                  <span className="ritual-art">
                    <Contours index={index} />
                    <Icon size={31} />
                    <span>0{index + 1}</span>
                  </span>
                  <span className="ritual-name">{name}</span>
                  <span className="warm-badge"><Clock3 size={13} />{minutes} 分钟 · {rhythm.label}</span>
                  <span className="ritual-text">{detail}</span>
                  <span className="ritual-start">开始引导 <ArrowRight size={17} /></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <p className="ritual-note">声途仅用于日常放松，不能替代医疗诊断或治疗。如有不适，请停止练习并寻求专业帮助。</p>
    </SubpageBackdrop>
  );
}
