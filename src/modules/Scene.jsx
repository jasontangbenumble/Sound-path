import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, ChevronUp, Maximize, Moon, MoonStar, Music2,
  Sun, Sunrise, Sunset, Timer,
} from 'lucide-react';
import { useApp, PERIOD_LIST, PERIOD_PHOTOS } from '../store/AppContext';
import { timerLabel } from '../store/sceneFocus';
import { Player, Range, ScenePanel, VolumeIcon } from '../components/SceneControls';

const NOTES = {
  dawn:      [Sunrise, '雾气慢慢散开，新的一天不必急着开始。'],
  morning:   [Sun, '听风穿过树梢，让阳光落在肩上。'],
  noon:      [Sun, '在山与水之间，留一会儿时间给自己。'],
  afternoon: [Sun, '把心事交给海风，听海浪轻轻靠岸。'],
  sunset:    [Sunset, '今天的最后一束光，也为你停留。'],
  dusk:      [Sunset, '让潮水带走奔忙，把黄昏留给自己。'],
  night:     [Moon, '夜色落在山野，也落在安静的呼吸里。'],
  midnight:  [MoonStar, '星河缓缓流过，今晚就安心睡吧。'],
};

function greeting(hour) {
  if (hour < 6 || hour >= 22) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  return hour < 18 ? '下午好' : '晚上好';
}

function Stats({ time, stats, Icon }) {
  const data = [
    ['今日专注', stats.focus, stats.focus + ' 次'],
    ['今日完成', stats.done, stats.total ? stats.done + '/' + stats.total : '0'],
    ['进行中计划', stats.plans, stats.plans],
  ];
  return (
    <div className="sp-stats sp-glass" role="group" aria-label="北京时间和今日统计">
      <time title="北京时间"><Icon size={18} />{time}</time>
      {data.map(([label, count, value]) => (
        <span key={label} data-zero={count === 0}>{label}<b>{value}</b></span>
      ))}
    </div>
  );
}

const hourText = hour => String(hour).padStart(2, '0') + ':00';

function SceneDock({ collapse }) {
  const { period, periodOverride, setPeriodOverride, resetPeriod } = useApp();
  const track = useRef(null);
  const selected = useRef(null);
  const lastScene = useRef(period.id);

  useEffect(() => {
    const row = track.current;
    function center(animate = false) {
      const card = selected.current;
      if (!card || row.clientWidth >= row.scrollWidth) return;
      const offset = card.parentElement.offsetLeft + card.offsetLeft + (card.offsetWidth - row.clientWidth) / 2;
      const smooth = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollTo({ left: offset, behavior: smooth ? 'smooth' : 'instant' });
    }
    center(lastScene.current !== period.id);
    lastScene.current = period.id;
    const resize = () => center();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [period.id]);

  return (
    <section className="sp-dock" aria-label="场景时间轴">
      <div className="sp-dock-tools">
        <button className="sp-auto" role="switch" aria-checked={!periodOverride}
          title={periodOverride ? '恢复自动时段' : '固定当前时段'}
          onClick={() => periodOverride ? resetPeriod() : setPeriodOverride(period.id)}>
          <span className="sp-switch" aria-hidden="true"><i /></span>跟随时间
        </button>
        <button className="sp-fold" onClick={collapse} title="纯享观景模式" aria-label="收起场景条，进入纯享观景">
          收起 <ChevronDown size={15} />
        </button>
      </div>
      <div className="sp-film" ref={track} onWheel={e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
      }}>
        <div className="sp-frames">
          {PERIOD_LIST.map(p => {
            const active = period.id === p.id;
            const time = hourText(p.range[0]);
            return (
              <button key={p.id} className="sp-frame" aria-pressed={active} ref={active ? selected : null}
                onClick={() => setPeriodOverride(p.id)} aria-label={'切换到' + p.label + '场景'}
                title={PERIOD_PHOTOS[p.id].label + ' · ' + time + ' – ' + hourText(p.range[1] % 24)}>
                <span className="sp-track-time">{time}</span>
                <span className="sp-thumb">
                  <img src={'/gallery-assets/samples/mobile/' + p.id + '.webp'} alt="" draggable={false} />
                  <span>{p.label}</span>
                </span>
              </button>
            );
          })}
          <span className="sp-last" aria-hidden="true">05:00</span>
        </div>
      </div>
    </section>
  );
}

export default function Scene({ mix, timer, pure, setPure, disabled }) {
  const { period, beijingTime } = useApp();
  const [panel, setPanel] = useState(null);
  const ownsFullscreen = useRef(false);
  const [Icon, note] = NOTES[period.id];
  const place = PERIOD_PHOTOS[period.id].label;
  const openMixer = () => setPanel('mixer');

  function expand() {
    setPure(false);
    if (ownsFullscreen.current && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    ownsFullscreen.current = false;
  }

  function fullscreen() {
    setPure(true);
    const root = document.documentElement;
    if (!document.fullscreenElement && root.requestFullscreen) {
      ownsFullscreen.current = true;
      root.requestFullscreen().catch(() => { ownsFullscreen.current = false; });
    }
  }

  useEffect(() => {
    if (!pure) return;
    function onKey(e) {
      if (e.key === 'Escape' && !document.fullscreenElement) setPure(false);
    }
    function onChange() {
      if (!document.fullscreenElement && ownsFullscreen.current) {
        ownsFullscreen.current = false;
        setPure(false);
      }
    }
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [pure, setPure]);

  if (pure) return (
    <button className="sp-expand sp-glass" onClick={expand} aria-label="展开场景条，退出纯享观景">
      <ChevronUp size={17} />展开场景
    </button>
  );

  return (
    <main className="scene-view" aria-label="沉浸声景">
      <Stats time={beijingTime} stats={timer.stats} Icon={Icon} />
      <section className="sp-copy" aria-label="当前场景">
        <div className="sp-intro" key={period.id} aria-live="polite">
          <p className="sp-greeting"><Icon size={23} />{greeting(Number(beijingTime.slice(0, 2)))}</p>
          <h1>{period.label}<i> · </i>{place}</h1>
          <p className="sp-line">{note}</p>
        </div>
        <Player mix={mix} open={openMixer} disabled={disabled || Boolean(panel)} />
      </section>

      <aside className="sp-rail sp-glass" aria-label="快捷控制">
        <button aria-label="全屏纯享" title="全屏纯享" onClick={fullscreen}><Maximize /></button>
        <button aria-label="声景调音" title="声景调音台" aria-haspopup="dialog" onClick={openMixer}>
          <Music2 />
        </button>
        <button className="sp-timer-trigger" aria-label="专注定时" title="专注定时" aria-haspopup="dialog"
          onClick={() => setPanel('timer')} data-active={timer.running}>
          <Timer />
          {(timer.running || timer.left !== timer.minutes * 60) &&
            <span>{timer.finished ? '已完成' : timerLabel(timer.left)}</span>}
        </button>
        <div className="sp-volume">
          <button aria-label={mix.master ? '静音' : '取消静音'} title={mix.master ? '静音' : '取消静音'} onClick={mix.toggleMute}>
            <VolumeIcon value={mix.master} />
          </button>
          <Range name="总音量" value={mix.master} change={mix.setMaster} />
        </div>
      </aside>
      <SceneDock collapse={() => setPure(true)} />
      {panel && !disabled && <ScenePanel type={panel} onClose={() => setPanel(null)} mix={mix} timer={timer} period={period} />}
    </main>
  );
}
