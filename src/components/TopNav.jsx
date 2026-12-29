import { useEffect, useRef, useState } from 'react';
import {
  Activity, CalendarDays, CircleUserRound, Crown, Headphones, Image, Landmark,
  Menu, Scan, Sprout, X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';

const routes = [
  ['scene', '场景', Image],
  ['music', '音乐', Headphones],
  ['sport', '运动', Activity],
  ['plan', '计划', CalendarDays],
  ['therapy', '治疗', Sprout],
  ['member', '会员', CircleUserRound],
];

export default function TopNav({ active, setActive, onFocusRoom, onOpenGallery }) {
  const { state } = useApp();
  const [expanded, setExpanded] = useState(false);
  const container = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    const desktop = window.matchMedia('(min-width: 961px)');
    function close() { setExpanded(false); }
    function outside(e) {
      if (!container.current?.contains(e.target)) close();
    }
    function escape(e) {
      if (e.key === 'Escape') {
        close();
        menu.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('keydown', escape);
    desktop.addEventListener('change', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', escape);
      desktop.removeEventListener('change', close);
    };
  }, [expanded]);

  function go(id) {
    setExpanded(false);
    if (id === 'gallery') onOpenGallery();
    else if (id === 'focus') onFocusRoom();
    else setActive(id);
  }

  const plan = state.plan === 'free' ? 'PRO' : state.plan.toUpperCase();

  return (
    <nav className="topnav" ref={container} aria-label="声途导航" data-open={expanded}>
      <div className="topnav-inner">
        <button className="brand" onClick={() => go('scene')} aria-label="声途场景页">
          <svg viewBox="0 0 48 44" fill="none" aria-hidden="true">
            <path d="M3 21v3m6-9v15m6-22v24m6-28v36m6-27v22m6-26v19m6-13v13m6-9v5"
              stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
          <span>声途<small>Sound Path</small></span>
        </button>
        <div id="sp-navigation" className="nav-list">
          {routes.map(([id, label, Icon]) => (
            <button key={id} className={'nav-item' + (active === id ? ' active' : '')}
              aria-current={active === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon size={17} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
        <div className="topnav-right">
          <button className="topnav-gallery" onClick={() => go('gallery')} aria-label="进入 3D 回忆展厅">
            <Landmark size={17} aria-hidden="true" />回忆展厅
          </button>
          <div className="topnav-group">
            <button className="topnav-focus" onClick={() => go('focus')} aria-label="进入专注室" title="专注室 (F)">
              <Scan size={18} aria-hidden="true" /><span>专注室</span>
            </button>
            <button className="topnav-member" onClick={() => go('member')} aria-label={plan + ' 会员权益'}>
              <Crown size={17} aria-hidden="true" /><span>{plan}</span>
            </button>
          </div>
          <button ref={menu} className="topnav-menu" aria-label={expanded ? '关闭导航' : '展开导航'}
            aria-expanded={expanded} aria-controls="sp-navigation" onClick={() => setExpanded(v => !v)}>
            {expanded ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </nav>
  );
}
