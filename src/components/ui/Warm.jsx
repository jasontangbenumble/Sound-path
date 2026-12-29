export function SubpageBackdrop({ children, className = '' }) {
  return (
    <div className="warm-ui warm-page">
      <div className="warm-curtain" aria-hidden="true" />
      <div className={`warm-content ${className}`}>{children}</div>
    </div>
  );
}

export function WarmHeading({ eyebrow, title, subtitle, action }) {
  return (
    <header className="warm-heading">
      <div>
        <p className="warm-eyebrow" lang="en">{eyebrow}</p>
        <h2>{title}</h2>
        {subtitle && <p className="warm-subtitle">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function WarmSlider({
  label, value, min = 0, max = 1, step = .01, onChange, vertical = false, disabled, valueText,
}) {
  const fill = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  return (
    <input type="range" className="warm-slider" aria-label={label} value={value}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuetext={valueText ?? (max === 1 ? Math.round(fill * 100) + '%' : String(value))}
      min={min} max={max} step={step} disabled={disabled}
      style={{ '--fill': fill * 100 + '%' }}
      onChange={event => onChange(event.target.valueAsNumber)} />
  );
}

export function WarmToggle({ label, checked, onChange, disabled }) {
  return (
    <button type="button" className="warm-toggle" role="switch" aria-label={label}
      aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span aria-hidden="true" />
    </button>
  );
}

export function WarmSegmented({ label, options, value, onChange, disabled }) {
  return (
    <div className="warm-segmented" role="group" aria-label={label}>
      {options.map(option => (
        <button type="button" key={option.value} aria-pressed={option.value === value}
          disabled={disabled || option.disabled} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function BreatheCircle({ size = 220, phase = 'in', duration = 4 }) {
  return (
    <div className="warm-breath" data-phase={phase} style={{ width: size, '--phase-duration': duration + 's' }}>
      <span>{phase === 'in' ? '吸气' : phase === 'out' ? '呼气' : '保持'}</span>
    </div>
  );
}

const marks = Array.from({ length: 60 }, (_, i) => (
  <line key={i} transform={`rotate(${i * 6} 160 160)`} x1="160" x2="160" y1="3"
    y2={i % 5 === 0 ? 14 : 9} stroke={i % 5 === 0 ? '#f9ddb5' : '#fff7e570'} />
));

// pathLength expresses elapsed time as a percentage, shared by both timer sizes.
export function WarmDial({ children, progress, running, ticks = false, listening = false }) {
  const elapsed = Math.min(1, Math.max(0, progress || 0));
  const radius = ticks ? 138 : 155;
  return (
    <div className="warm-dial" data-running={running} data-listening={listening}>
      <svg aria-hidden="true" viewBox="0 0 320 320" fill="none">
        {ticks && !listening && <g strokeWidth="1">{marks}</g>}
        <circle cx="160" cy="160" r={radius} stroke="#f6dcb135" strokeWidth="1.5" />
        <g className="warm-arc" data-reset={elapsed === 0}>
          <circle cx="160" cy="160" r={radius} stroke="currentColor" strokeWidth={ticks ? 2 : 3}
            transform="rotate(-90 160 160)" strokeLinecap="round" pathLength="100"
            strokeDasharray="100" strokeDashoffset={listening ? 0 : -elapsed * 100} />
          {listening
            ? <circle cx="160" cy="160" r={radius - 12} stroke="currentColor" opacity=".4" />
            : <g style={{ transform: `rotate(${elapsed * 360}deg)` }}>
              <circle cx="160" cy={160 - radius} r="8" fill="currentColor" opacity=".25" />
              <circle cx="160" cy={160 - radius} r="4" fill="#fff0ca" />
            </g>}
        </g>
      </svg>
      <div className="warm-dial-center">{children}</div>
    </div>
  );
}
