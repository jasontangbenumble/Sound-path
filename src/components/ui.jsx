import { useEffect, useRef, useState } from 'react';

/* ============================================================
   声途 — 通用玻璃组件（设计系统 primitives）
   所有尺寸/颜色/圆角均取自 index.css 的令牌，避免硬编码漂移。
   ============================================================ */

export function GlassCard({ children, className = '', style, strong = false, hover = false }) {
  return (
    <div
      className={`${strong ? 'glass-strong' : 'glass'} ${hover ? 'glass-hover' : ''} ${className}`}
      style={{ borderRadius: 'var(--r-xl)', padding: 'var(--sp-6)', ...style }}>
      {children}
    </div>
  );
}

export function SectionTitle({ icon, title, sub, tag }) {
  return (
    <div style={{ marginBottom: 'var(--sp-6)' }}>
      {tag && (
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          fontSize: 'var(--fs-1)', fontWeight: 650, letterSpacing: 2,
          color: 'var(--primary-light)', textTransform: 'uppercase',
          background: 'var(--primary-soft)', border: '1px solid rgba(122,184,255,0.3)',
          padding: '4px 13px', borderRadius: 'var(--r-pill)', marginBottom: 14,
        }}>
          {icon && <span style={{ fontSize: 12 }}>{icon}</span>}
          {tag}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        {!tag && icon && <span style={{ fontSize: 24, alignSelf: 'center' }}>{icon}</span>}
        <h2 style={{
          fontSize: 'var(--fs-8)', fontWeight: 'var(--fw-title)', letterSpacing: 0.2, lineHeight: 1.25,
          background: 'var(--grad-text)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}>{title}</h2>
      </div>
      {sub && (
        <p style={{
          marginTop: 'var(--sp-2)', fontSize: 'var(--fs-3)', color: 'var(--text-2)',
          lineHeight: 1.75, maxWidth: 640, fontWeight: 400,
        }}>{sub}</p>
      )}
    </div>
  );
}

/* —— 胶囊标签 —— */
export function Tag({ children, color = 'var(--primary)', bg, border }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 'var(--fs-1)', fontWeight: 650,
      color: color,
      background: bg || (color + '22'),
      border: `1px solid ${border || (color + '44')}`,
      padding: '3px 12px', borderRadius: 'var(--r-pill)',
      whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

/* —— 玻璃滑杆（填充条使用品牌渐变，触控高度 ≥ 44px） —— */
export function GlassSlider({ label, value, onChange, min = 0, max = 1, step = 0.01, hint }) {
  const span = max - min;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--sp-3)' }}>
        <span style={{ fontSize: 'var(--fs-4)', fontWeight: 'var(--fw-medium)' }}>{label}</span>
        {hint && <span style={{ fontSize: 'var(--fs-2)', color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>{hint}</span>}
      </div>
      <div className="slider-wrap">
        <div className="slider-track" />
        <div className="slider-fill" style={{ width: `${pct}%` }} />
        <input
          className="slider-input"
          type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
        />
      </div>
    </div>
  );
}

/* —— 玻璃开关（视觉轨道 32px，命中区域 44px 高） —— */
export function GlassToggle({ checked, onChange, label }) {
  return (
    <button
      className="glass-toggle"
      onClick={() => onChange(!checked)}
      role="switch" aria-checked={checked} aria-label={label}
      data-on={checked ? 'true' : 'false'}>
      <span className="glass-toggle-track">
        <span className="glass-toggle-thumb" />
      </span>
    </button>
  );
}

/* —— 玻璃按钮 —— */
export function GlassButton({
  children, onClick, variant = 'solid', size = 'md', style, disabled,
}) {
  const base = {
    borderRadius: 'var(--r-pill)', fontWeight: 'var(--fw-medium)', letterSpacing: 0.4,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    padding: size === 'lg' ? '13px 30px' : size === 'sm' ? '9px 16px' : '11px 22px',
    minHeight: size === 'sm' ? 38 : 44,
    fontSize: size === 'lg' ? 'var(--fs-6)' : size === 'sm' ? 'var(--fs-3)' : 'var(--fs-4)',
    cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
    ...style,
  };
  const variants = {
    solid: {
      background: 'var(--grad-cta)',
      color: '#fff', boxShadow: 'var(--shadow-cta)',
    },
    glass: {
      background: 'rgba(255,255,255,0.14)', color: 'var(--text-1)',
      border: '1px solid var(--glass-border)',
    },
    ghost: { background: 'transparent', color: 'var(--text-2)' },
    gold: {
      background: 'var(--grad-gold)',
      color: '#5c3a00', boxShadow: '0 6px 20px rgba(245,166,35,0.35)',
    },
  };
  return (
    <button
      className="glass-btn no-drag"
      disabled={disabled}
      onClick={onClick}
      style={{ ...base, ...variants[variant] }}>
      {children}
    </button>
  );
}

/* —— 环状进度 —— */
export function RingProgress({ size = 120, stroke = 8, progress, children, color }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, progress)));
  const col = color || 'var(--accent)';
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="rgba(120,140,180,0.22)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col}
          strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          strokeDashoffset={off} style={{ transition: 'stroke-dashoffset 0.5s var(--ease-out)' }} />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
        justifyContent: 'center', flexDirection: 'column',
      }}>{children}</div>
    </div>
  );
}

/* —— 呼吸动画圆（治疗 / 冥想用） ——
   duration 与真实呼吸节律对齐（吸气秒数），避免视觉与引导脱节 */
export function BreatheCircle({ size = 220, phase = 'in', color, duration = 4 }) {
  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'grid', placeItems: 'center' }}>
      <div className="breathe-halo" style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        background: `radial-gradient(circle, ${color || 'rgba(79,124,255,0.35)'}, transparent 70%)`,
        animation: `breathe ${duration}s ease-in-out infinite`,
      }} />
      <div style={{
        width: size * 0.55, height: size * 0.55, borderRadius: '50%',
        background: 'var(--glass-bg-strong)', border: '1px solid var(--glass-border)',
        backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)',
        boxShadow: 'var(--glass-shadow)', display: 'grid', placeItems: 'center',
        fontSize: 'var(--fs-5)', fontWeight: 'var(--fw-semibold)', color: 'var(--text-2)',
      }}>
        {phase === 'in' ? '吸气' : phase === 'out' ? '呼气' : '保持'}
      </div>
    </div>
  );
}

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

/* —— 音效提示（Web Audio 短音） —— */
export function playChime(kind = 'done') {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  const t0 = ctx.currentTime;
  const notes = kind === 'done' ? [660, 880, 1100] : kind === 'tick' ? [520] : [440, 660];
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0 + i * 0.14);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.14 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.14 + 1.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0 + i * 0.14);
    osc.stop(t0 + i * 0.14 + 1.3);
  });
  setTimeout(() => ctx.close(), 2500);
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
      setList((prev) => [...items, ...prev]);
    },
    remove(name) {
      setList((prev) => {
        const target = prev.find((x) => x.name === name);
        if (target?.url) URL.revokeObjectURL(target.url);
        return prev.filter((x) => x !== target);
      });
    },
  };
}
