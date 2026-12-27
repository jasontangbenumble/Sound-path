import { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp, PERIOD_GRADIENTS, PERIOD_PHOTOS, pickPhotoTier, photoUrl } from './store/AppContext';
import { useSoundEngine } from './audio/engine';
import Scene from './modules/Scene';
import Music from './modules/Music';
import Sport from './modules/Sport';
import Plan from './modules/Plan';
import Therapy from './modules/Therapy';
import Membership from './modules/Membership';
import WaterRipples from './components/WaterRipples';
import AuroraBackground from './components/AuroraBackground';
import FocusRoom from './components/FocusRoom';
import HomeHero from './screens/HomeHero';
import { useSceneParallax } from './motion/use3d';
import './styles/app.css';
import './styles/hero.css';

/* —— 全局场景背景层：实景照片（本地打包，可回退渐变天空） ——
   切换时段时用双层交叉淡化：目标时段照片预加载完成后再淡出旧照片，
   渐变天空同样叠层过渡，消除「照片→渐变闪→照片」的跳变。 */
function SceneBackdrop() {
  const { period, periodOverride } = useApp();
  const light = period.light;
  const [layers, setLayers] = useState([]);   // 照片层：最多保留 2 层（旧 + 新）
  const [skyFrom, setSkyFrom] = useState(period.id);
  // 清晰度档位：按屏幕分辨率选择基础档 / 2K 档
  const [photoTier, setPhotoTier] = useState(pickPhotoTier);

  useEffect(() => {
    const onResize = () => setPhotoTier(pickPhotoTier());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.sceneLight = String(light);
  }, [light]);

  // 记录上一个时段的渐变作为底衬（仅当真的换时段时才更新）
  useEffect(() => {
    setSkyFrom((prev) => (prev === period.id ? prev : prev));
  }, [period.id]);

  // 预加载目标时段照片（失败自动尝试备选图，全部失败则只保留渐变）
  useEffect(() => {
    const photo = PERIOD_PHOTOS[period.id];
    const urls = (photoTier === '2x' && photo?.urls2x?.length ? photo.urls2x : photo?.urls) || [];
    if (!urls.length) { setLayers([]); return undefined; }
    let cancelled = false;
    const id = `${period.id}-${photoTier}-${Date.now()}`;

    const tryLoad = (idx) => {
      if (cancelled || idx >= urls.length) return;
      const img = new Image();
      img.decoding = 'async';
      const promote = () => {
        if (cancelled) return;
        setLayers((prev) => [...prev.slice(-1), { id, src: urls[idx] }]);
      };
      img.onload = promote;
      img.onerror = () => tryLoad(idx + 1);
      img.src = urls[idx];
      if (img.complete && img.naturalWidth) promote();
    };
    tryLoad(0);

    return () => { cancelled = true; };
  }, [period.id, photoTier]);

  const visible = layers.length ? layers[layers.length - 1] : null;
  const leaving = layers.length > 1 ? layers[0] : null;

  return (
    <div className="scene-backdrop">
      {/* 视差深度层：随指针轻微位移，制造「镜头在动」的景深 */}
      <div className="scene-depth" aria-hidden="true">
        {/* 渐变天空：底衬 + 新时段淡入层 */}
        <div className="scene-sky" style={{ background: PERIOD_GRADIENTS[skyFrom] }} />
        <div
          key={`sky-${period.id}`}
          className="scene-sky scene-fade-in"
          style={{ background: PERIOD_GRADIENTS[period.id] }}
        />

        {/* 旧照片淡出 → 新照片淡入（真正交叉淡化，无硬切） */}
        {leaving && <img className="scene-photo scene-fade-out" src={leaving.src} alt="" draggable={false} />}
        {visible && (
          <img
            key={visible.id}
            className="scene-photo scene-fade-in"
            src={visible.src}
            alt=""
            draggable={false}
          />
        )}
      </div>

      {/* 照片弱化遮罩：保证玻璃 UI 可读性 */}
      {visible && <div className="photo-shade" />}

      {/* 底部柔光 */}
      <div className="scene-vignette" />
      {periodOverride && (
        <div className="period-badge glass">
          <span>手动时段：{period.label}</span>
        </div>
      )}
    </div>
  );
}

/* —— 侧边导航 —— */
const NAV = [
  { id: 'scene', icon: '🌄', label: '场景' },
  { id: 'music', icon: '🎧', label: '音乐' },
  { id: 'sport', icon: '🚴', label: '运动' },
  { id: 'plan', icon: '🍅', label: '计划' },
  { id: 'therapy', icon: '🫧', label: '治疗' },
  { id: 'member', icon: '✦', label: '会员' },
];

/* —— 苹果式顶部导航 —— */
function TopNav({ active, setActive, onFocusRoom }) {
  const { state, period, beijingTime } = useApp();
  const { playing } = useSoundEngine();
  const playingCount = Object.keys(playing).length;
  const isMember = state.plan !== 'free';

  return (
    <nav className="topnav">
      <div className="topnav-inner">
        {/* Logo */}
        <div className="brand">
          <div className="brand-mark">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M9 18V6l10-2v11" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
              <circle cx="6.5" cy="18" r="2.5" fill="white"/>
              <circle cx="16.5" cy="15" r="2.5" fill="white"/>
            </svg>
          </div>
          <div className="brand-text">
            <span className="brand-name">声途</span>
            <span className="brand-en">Sound Path</span>
          </div>
        </div>

        {/* 横排模块导航（苹果式） */}
        <div className="nav-list" role="tablist" aria-label="功能模块">
          {NAV.map((n) => (
            <button
              key={n.id}
              role="tab"
              aria-selected={active === n.id}
              className={`nav-item ${active === n.id ? 'active' : ''}`}
              onClick={() => setActive(n.id)}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>
              <span className="nav-label">{n.label}</span>
              {n.id === 'member' && isMember && <span className="nav-dot" aria-hidden="true" />}
            </button>
          ))}
        </div>

        {/* 右侧状态 + 会员 */}
        <div className="topnav-right">
          <span
            className={`topnav-pill ${playingCount ? 'pill-on' : ''}`}
            role="status"
            aria-label={playingCount ? `正在播放 ${playingCount} 个音景` : '当前没有播放中的音景'}>
            {playingCount > 0 ? `🔊 ${playingCount}` : '🔇'}
          </span>
          <span className="topnav-pill">🌤 {period.label}</span>
          <span className="topnav-pill topnav-time">🕐 {beijingTime}</span>
          <button
            className="topnav-focus"
            onClick={onFocusRoom}
            aria-label="进入专注室（全屏沉浸模式）"
            title="进入专注室（F）">
            <span aria-hidden="true">⛶</span>
            <span className="topnav-focus-label">专注室</span>
          </button>
          <button
            className={`topnav-member ${isMember ? 'member-on' : ''}`}
            onClick={() => setActive('member')}
            aria-label={isMember ? `当前会员等级 ${state.plan.toUpperCase()}，点击查看会员` : '查看会员权益'}>
            <span aria-hidden="true">{isMember ? '👑' : '✦'}</span>
            <span>{isMember ? state.plan.toUpperCase() : '会员'}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}

/* —— 主应用 —— */
function Shell() {
  const { focusMode, setFocusMode } = useApp();
  const [active, setActive] = useState('scene');
  const [intro, setIntro] = useState(true);
  const [introLeaving, setIntroLeaving] = useState(false);
  // 全局指针视差：写入 --pmx/--pmy，供场景照片、启动页底图等图层共用
  useSceneParallax();
  const modules = {
    scene: <Scene />,
    music: <Music />,
    sport: <Sport />,
    plan: <Plan />,
    therapy: <Therapy />,
    member: <Membership />,
  };

  const startApp = (target) => {
    // 从首页直接跳转到某个模块（顶栏链接 / 点击卡片）
    if (target && modules[target]) setActive(target);
    setIntroLeaving(true);
    // 让首页完整播放淡出动画（放大 + 模糊 + 淡出），主界面在背后自然露出
    setTimeout(() => setIntro(false), 760);
  };

  // 从启动页直接进入专注室
  const startFocus = () => {
    setIntroLeaving(false);
    setIntro(false);
    setFocusMode(true);
  };

  // 全局快捷键：F 进入专注室（输入框内不触发；Esc 由专注室自己处理）
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if ((e.key === 'f' || e.key === 'F') && !focusMode) {
        e.preventDefault();
        setFocusMode(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, setFocusMode]);

  return (
    <div className="app-root">
      <SceneBackdrop />
      {/* 启动页显示期间由其自身渲染水影，主界面实例避免双循环 */}
      {!intro && !focusMode && <WaterRipples />}
      {/* 启动页 / 专注室覆盖期间，背景内容对键盘与读屏不可达（inert） */}
      <div className={`app-layers ${focusMode ? 'is-hidden' : ''}`} inert={intro || focusMode ? '' : undefined}>
        <TopNav active={active} setActive={setActive} onFocusRoom={() => setFocusMode(true)} />
        <main className="main-area">
          <div className="content-scroll">
            <div className="content-inner" key={active}>
              {modules[active]}
            </div>
          </div>
        </main>
      </div>
      {intro && <HomeHero leaving={introLeaving} onStart={startApp} onFocus={startFocus} />}
      {!intro && focusMode && <FocusRoom onExit={() => setFocusMode(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
