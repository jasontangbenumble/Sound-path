import { useEffect, useState } from 'react';
import { CircleCheck, Coffee, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useCountdown, playChime } from '../components/ui';
import { SubpageBackdrop, WarmDial, WarmHeading, WarmSegmented, WarmSlider } from '../components/ui/Warm';
import { recordFocusSession, timerLabel } from '../store/sceneFocus';
import { PeriodPlans } from './PlanPlans';
import '../styles/plan.css';

const BREAK_MIN = 5;
const MODES = [{ label: '专注', value: 'focus' }, { label: '休息', value: 'break' }];

function Pomodoro({ focusCount }) {
  const [mode, setMode] = useState('focus');
  const [minutes, setMinutes] = useState(25);
  // Adjustments during a session schedule the next session without moving the live arc.
  const [duration, setDuration] = useState(minutes * 60);
  const focusing = mode === 'focus';
  const { left, running, finished, start, pause, reset } = useCountdown(duration, {
    onComplete() {
      if (focusing) {
        recordFocusSession();
        setMode('break');
      } else {
        switchMode('focus');
      }
      playChime('done');
    },
  });

  // Start the break after the completed interval has been cleared by useCountdown.
  useEffect(() => {
    if (!focusing && finished) {
      setDuration(BREAK_MIN * 60);
      reset(BREAK_MIN * 60);
      start();
    }
  }, [focusing, finished, reset, start]);

  function switchMode(next) {
    const seconds = (next === 'focus' ? minutes : BREAK_MIN) * 60;
    setMode(next);
    setDuration(seconds);
    reset(seconds);
  }

  function chooseLength(next) {
    setMinutes(next);
    if (!running && focusing) {
      setDuration(next * 60);
      reset(next * 60);
    }
  }

  const untouched = left === duration;
  const status = running ? (focusing ? '专注中' : '休息中')
    : untouched ? (focusing ? '准备专注' : '小憩片刻') : '已暂停';
  const Icon = focusing ? Timer : Coffee;
  const lengthLabel = running || !focusing ? '下轮专注时长' : '专注时长';

  return (
    <section aria-label="番茄钟">
      <WarmHeading eyebrow="FOCUS TIMER" title="番茄钟"
        action={<span className="warm-badge plan-count"><CircleCheck size={16} />今日专注 <b>{focusCount}</b> 次</span>} />
      <div className="warm-card plan-timer">
        <div className="plan-dial">
          <WarmDial progress={1 - left / duration} running={running} ticks>
            <Icon size={23} />
            <span role="timer" className="plan-digits">{timerLabel(left)}</span>
            <span role="status">{status}</span>
          </WarmDial>
        </div>
        <div className="plan-mode">
          <WarmSegmented label="番茄钟模式" options={MODES} value={mode}
            onChange={next => { if (next !== mode) switchMode(next); }} />
          <span>专注结束后自动休息 {BREAK_MIN} 分钟</span>
        </div>
        <div className="plan-duration">
          <div className="plan-row">
            <span>{lengthLabel}</span>
            <span>{minutes} 分钟</span>
          </div>
          <div className="plan-presets" role="group" aria-label="快捷时长">
            {[15, 25, 45, 60].map(value => (
              <button className="warm-btn" key={value} aria-label={value + ' 分钟'}
                aria-pressed={minutes === value} onClick={() => chooseLength(value)}>
                {value}<small> 分钟</small>
              </button>
            ))}
          </div>
          <WarmSlider label="专注时长" min={10} max={60} step={5}
            value={minutes} valueText={minutes + ' 分钟'} onChange={chooseLength} />
        </div>
        <div className="plan-actions">
          <button className="warm-btn warm-primary" onClick={running ? pause : start}>
            {running ? <Pause size={17} /> : <Play size={17} />}
            {running ? '暂停' : !untouched ? '继续' : focusing ? '开始专注' : '开始休息'}
          </button>
          <button className="warm-btn" onClick={() => switchMode(mode)}><RotateCcw size={17} />重置</button>
        </div>
      </div>
    </section>
  );
}

export default function Plan({ focusCount }) {
  return (
    <SubpageBackdrop className="plan-page">
      <Pomodoro focusCount={focusCount} />
      <PeriodPlans />
    </SubpageBackdrop>
  );
}
