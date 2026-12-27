/* 逐字入场标题：每个字独立延迟、从下方翻起并去模糊（MotionSites 式编排） */
export default function SplitReveal({ text, delay = 0, step = 0.045, className = '' }) {
  const chars = Array.from(text);
  return (
    <span className={`split-reveal ${className}`} aria-label={text}
      style={{ '--delay': `${delay}s`, '--step': `${step}s` }}>
      {chars.map((ch, i) => (
        <span key={i} className="split-char" style={{ '--i': i }} aria-hidden="true">
          {ch === ' ' ? '\u00A0' : ch}
        </span>
      ))}
    </span>
  );
}
