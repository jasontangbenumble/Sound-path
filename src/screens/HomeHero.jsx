import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Maximize, Menu, Moon, Pause, Play, Sun, Sunset, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useSoundEngine } from '../audio/engine';
import HeroLightField from '../components/HeroLightField';

const NAV = [
  ['scene', '场景'], ['music', '音乐'], ['sport', '运动'], ['plan', '计划'],
  ['therapy', '治疗'], ['gallery', '回忆展厅'], ['member', '会员'],
];

const ROOMS = [
  { id: 'museum', title: '拾光美术馆', english: 'Memory Gallery', hint: '在 3D 美术馆里漫步，走近墙上的照片' },
  { id: 'tree', title: '圣诞记忆树', english: 'Christmas Memory Tree', hint: '用手势或触屏展开 3D 照片星河' },
];

const METRICS = [
  ['08', '段声景', 'Scenes'], ['08', '种环境音', 'Sounds'], ['04', '个声疗疗程', 'Sessions'],
];

function SoundMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 44" fill="none" className="hero-mark">
      <g stroke="currentColor" strokeWidth="2.9" strokeLinecap="round">
        <path d="M3 21v3m6-9v15m6-22v24m6-28v36m6-27v22m6-26v19m6-13v13m6-9v5" />
      </g>
    </svg>
  );
}

function SoundBars() {
  return (
    <svg className="hero-bars" viewBox="0 0 52 22" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" aria-hidden="true">
      <path d="M2 10v2m4-5v8m4-10v12m4-9v6m4-12v18m4-15v12m4-8v4m4-7v10m4-13v16m4-12v8m4-10v12m4-9v6m4-4v2" />
    </svg>
  );
}

export default function HomeHero({ leaving, enteringRoom, onStart, onFocus, onGallery, onLeaveEnd }) {
  const { period, beijingTime, state } = useApp();
  const { playing, toggle } = useSoundEngine();
  const root = useRef(null);
  const burger = useRef(null);
  const halo = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const night = ['dusk', 'night', 'midnight'].includes(period.id);
  const TimeIcon = night ? Moon : period.id === 'sunset' ? Sunset : Sun;

  useEffect(() => {
    if (!menuOpen) return;
    function closeOnEscape(e) {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      burger.current?.focus();
    }
    const desktop = window.matchMedia('(min-width: 961px) and (min-height: 521px)');
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  function go(id, event) {
    if (leaving) return;
    setMenuOpen(false);
    if (id === 'gallery' || id === 'museum' || id === 'tree') {
      const rect = event.currentTarget.getBoundingClientRect();
      root.current.style.setProperty('--entry-x', (rect.left + rect.width / 2) + 'px');
      root.current.style.setProperty('--entry-y', (rect.top + rect.height / 2) + 'px');
      onGallery(id === 'tree' ? 'tree' : 'museum');
    } else if (id === 'focus') {
      onFocus();
    } else {
      onStart(id);
    }
  }

  const links = NAV.map(([id, label]) => (
    <button key={id} className="hero-link" onClick={e => go(id, e)}>{label}</button>
  ));

  return (
    <section
      ref={root} aria-label="声途首页" role="dialog" aria-modal="true"
      className={'hero' + (leaving ? ' is-leaving' : '')}
      data-night={night} data-entering={enteringRoom} data-period={period.id}
      inert={leaving}
      onAnimationEnd={e => { if (leaving && e.target === e.currentTarget) onLeaveEnd(); }}
    >
      <div className="hero-media" aria-hidden="true">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/hero/lake-portrait.webp" />
          <img src="/hero/lake.webp" alt="" fetchPriority="high" draggable={false} />
        </picture>
        <div className="hero-grade" />
        <HeroLightField night={night} halo={halo} paused={leaving} />
      </div>
      <div className="hero-scroll">
        <header className="hero-head">
          <a href="/" className="hero-brand" onClick={e => { e.preventDefault(); setMenuOpen(false); }} aria-label="声途首页">
            <SoundMark />
            <span><b>声途</b><small>Sound Path</small></span>
          </a>
          <nav className="hero-nav" aria-label="模块导航">{links}</nav>
          <div className="hero-tools">
            <span className="hero-clock" title="北京时间">
              <TimeIcon size={17} strokeWidth={1.5} aria-hidden="true" />
              <span>{period.label}</span><time>{beijingTime}</time>
            </span>
            <button className="hero-focus" onClick={e => go('focus', e)}>
              <Maximize size={15} strokeWidth={1.6} aria-hidden="true" />静室
            </button>
            <button ref={burger} className="hero-burger" aria-expanded={menuOpen}
              aria-label={menuOpen ? '关闭菜单' : '打开菜单'} aria-controls="hero-menu"
              onClick={() => setMenuOpen(open => !open)}>
              {menuOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </header>

        <main className="hero-body" inert={menuOpen}>
          <div className="hero-copy">
            <p className="hero-kicker"><SoundBars /> Sound for every moment</p>
            <h1 className="hero-title"><span>让声音陪你，</span><span>安放每一天</span></h1>
            <p className="hero-para">从清晨的微风到深夜的雨声，<br />在自然声景里专注、放松，慢慢入睡。</p>
            <div className="hero-actions">
              <button className="hero-cta" onClick={e => go('scene', e)}>
                <span ref={halo} className="hero-halo" aria-hidden="true" />
                开始聆听 <ArrowRight size={20} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <button className="hero-listen" aria-pressed={!!playing.waves}
                onClick={() => toggle('waves')}>
                <span className="hero-play">
                  {playing.waves ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                </span>
                {playing.waves ? '暂停海浪' : '试听海浪'}
              </button>
            </div>
          </div>

          <dl className="hero-metrics" aria-label="声途内容">
            {METRICS.map(([value, label, en]) => (
              <div key={en}>
                <dt lang="en">{en}</dt>
                <dd><b>{value}</b>{label}</dd>
              </div>
            ))}
          </dl>
          <section className="hero-rooms" aria-label="3D 回忆展厅">
            {ROOMS.map(({ id, title, english, hint }) => (
              <button className={'hero-room hero-room-' + id} key={id}
                aria-label={'进入' + title} title={hint} onClick={e => go(id, e)}>
                <img src={'/hero/' + id + '.webp'} alt="" draggable={false} />
                <span className="hero-room-glass" aria-hidden="true" />
                <span className="hero-room-arrow"><ArrowUpRight size={20} strokeWidth={1.6} aria-hidden="true" /></span>
                <span className="hero-room-name">{title}</span>
                <span className="hero-room-en" lang="en">{english}</span>
              </button>
            ))}
          </section>
        </main>

        <footer className="hero-foot" inert={menuOpen}>
          <span>{state.plan === 'free' ? '免费版' : state.plan.toUpperCase() + ' 会员'}</span>
          <span>声疗仅供放松辅助，不能替代医疗诊断</span>
          <span>心理援助热线 12356</span>
        </footer>
      </div>

      {menuOpen && <>
        <div className="hero-menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
        <nav className="hero-menu" id="hero-menu" aria-label="快捷菜单">
          {links}
          <button className="hero-link" onClick={e => go('tree', e)}>圣诞记忆树</button>
          <button className="hero-link" onClick={e => go('focus', e)}>静室</button>
        </nav>
      </>}
      {enteringRoom && <div className="hero-flare" aria-hidden="true" />}
    </section>
  );
}
