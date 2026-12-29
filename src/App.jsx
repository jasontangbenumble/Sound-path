import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import './styles/warm.css';
import { AppProvider, useApp, PERIOD_GRADIENTS, PERIOD_PHOTOS, pickPhotoTier } from './store/AppContext';
import TopNav from './components/TopNav';
import SceneAtmosphere from './components/SceneAtmosphere';
import useSceneMix from './audio/useSceneMix';
import { useSceneFocus } from './store/sceneFocus';
import Scene from './modules/Scene';
import Music from './modules/Music';
import Sport from './modules/Sport';
import Plan from './modules/Plan';
import Therapy from './modules/Therapy';
import Membership from './modules/Membership';
import WaterRipples from './components/WaterRipples';
import FocusRoom from './components/FocusRoom';
import HomeHero from './screens/HomeHero';
import { useSceneParallax } from './motion/use3d';
import './styles/app.css';
import './styles/hero.css';
import './styles/scene.css';

// 首页只使用 Canvas 和静态缩略图，点击入口后再加载 3D 引擎。
const MemoryGallery = lazy(() => import('./gallery/MemoryGallery'));

function isGalleryLocation() {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname;
  return p === '/gallery' || p.startsWith('/gallery/') || window.location.hash === '#/gallery';
}

function GalleryRouteFallback() {
  return (
    <div className="gallery-route-fallback" role="status" aria-live="polite">
      <div className="gallery-fallback-inner">
        <span className="gallery-fallback-dot" aria-hidden="true" />
        <p className="gallery-fallback-title">{new URLSearchParams(location.search).get('space') === 'tree' ? '圣诞记忆树' : '拾光美术馆'}</p>
        <p className="gallery-fallback-sub">正在按需加载 3D 展厅引擎…</p>
      </div>
    </div>
  );
}

// Keep the decoded photograph beneath its successor until the 800ms dissolve
// has finished. Only the latest request is allowed to promote a new frame.
function SceneBackdrop({ stage }) {
  const { period } = useApp();
  const [photos, setPhotos] = useState([]);
  const [tier, setTier] = useState(pickPhotoTier);

  useEffect(() => {
    const onResize = () => setTier(pickPhotoTier());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.sceneLight = String(period.light);
  }, [period.light]);

  useEffect(() => {
    let cancelled = false;
    const photo = PERIOD_PHOTOS[period.id];
    // Decide before setting src so the inactive orientation never starts a request.
    const preferred = tier === 'mobile' ? photo.mobileImage : tier === '2x' ? photo.urls2x[0] : null;
    const sources = preferred ? [preferred, ...photo.urls] : photo.urls;
    async function show() {
      for (const src of sources) {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        try {
          await img.decode();
        } catch {
          if (cancelled) return;
          continue;
        }
        if (!cancelled) {
          const position = src === photo.mobileImage ? photo.mobilePosition : 'center';
          const fallback = sources[sources.indexOf(src) + 1];
          setPhotos(prev => prev.at(-1)?.src === src ? prev : [...prev.slice(-1), { src, position, fallback }]);
        }
        return;
      }
      if (!cancelled) setPhotos([]);
    }
    void show();
    return () => { cancelled = true; };
  }, [period.id, tier]);

  // A browser can evict the decoded image before React mounts the visible frame.
  function recoverFrame(src, fallback) {
    setPhotos(frames => {
      const rest = frames.filter(frame => frame.src !== src);
      if (frames.at(-1)?.src !== src || !fallback || rest.at(-1)?.src === fallback) return rest;
      return [...rest, { src: fallback, position: 'center' }];
    });
  }

  return (
    <div className="scene-backdrop" aria-hidden="true">
      <div className="scene-depth">
        <div className="scene-sky" style={{ background: PERIOD_GRADIENTS[period.id] }} />
        {photos.map(({ src, position, fallback }) => (
          <img key={src} src={src} className="scene-photo" alt="" draggable={false}
            style={{ objectPosition: position }}
            onError={() => recoverFrame(src, fallback)}
            onAnimationEnd={() => setPhotos(prev => prev.length > 1 && prev.at(-1).src === src ? prev.slice(-1) : prev)} />
        ))}
      </div>
      {stage ? <>
        <SceneAtmosphere periodId={period.id} />
        <div className="scene-scrim" />
      </> : <>
        <div className="photo-shade" />
        <div className="scene-vignette" />
      </>}
    </div>
  );
}

/* —— 主应用 —— */
function Shell() {
  const { period, state, focusMode, setFocusMode } = useApp();
  const [active, setActive] = useState('scene');
  const timer = useSceneFocus(active);
  const [pure, setPure] = useState(false);
  const [galleryMode, setGalleryMode] = useState(isGalleryLocation);
  const [intro, setIntro] = useState(() => !isGalleryLocation());
  const [introLeaving, setIntroLeaving] = useState(false);
  const mix = useSceneMix(period.id, state.plan !== 'free', active === 'scene' && !intro && !galleryMode && !focusMode);
  const fromHero = useRef(Boolean(window.history.state?.fromHero));
  useSceneParallax(intro || galleryMode);
  const modules = {
    scene: true,
    music: <Music />,
    sport: <Sport />,
    plan: <Plan focusCount={timer.stats.focus} />,
    therapy: <Therapy />,
    member: <Membership />,
  };

  const openGallery = useCallback((space) => {
    // 先在光晕下面加载选定空间，待首页淡出完成再卸载音量分析支路。
    fromHero.current = intro;
    setIntroLeaving(intro);
    setFocusMode(false);
    setGalleryMode(true);
    if (typeof window !== 'undefined' && !isGalleryLocation()) {
      try {
        window.history.pushState({ gallery: true, fromHero: intro }, '', space === 'tree' ? '/gallery?space=tree' : '/gallery');
      } catch {
        window.location.hash = '#/gallery';
      }
    }
  }, [setFocusMode, intro]);

  const closeGallery = useCallback(() => {
    if (window.history.state?.gallery) {
      window.history.back();
      return;
    }
    setGalleryMode(false);
    setIntroLeaving(false);
    setIntro(false);
    if (typeof window !== 'undefined' && isGalleryLocation()) {
      try {
        window.history.pushState({}, '', '/');
      } catch {
        window.location.hash = '';
      }
    }
  }, []);

  // 监听浏览器前进 / 后退按钮，保证 /gallery 与 / 路由双向同步
  useEffect(() => {
    const syncRoute = () => {
      const inGallery = isGalleryLocation();
      setGalleryMode(inGallery);
      setIntroLeaving(false);
      if (inGallery) fromHero.current = Boolean(window.history.state?.fromHero);
      setIntro(!inGallery && fromHero.current);
      if (inGallery) {
        setFocusMode(false);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [setFocusMode]);

  const startApp = (target) => {
    // 从首页直接跳转到某个模块（顶栏链接 / 点击卡片）
    if (target && modules[target]) setActive(target);
    setIntroLeaving(true);
  };

  // 从启动页直接进入专注室
  const startFocus = () => {
    setIntroLeaving(false);
    setIntro(false);
    setFocusMode(true);
  };

  // 全局快捷键：F 进入专注室（输入框内与 3D 展厅内不触发）
  useEffect(() => {
    const onKey = (e) => {
      if (galleryMode || introLeaving || pure || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if ((e.key === 'f' || e.key === 'F') && !focusMode) {
        e.preventDefault();
        setIntro(false);
        setFocusMode(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, galleryMode, introLeaving, pure, setFocusMode]);

  return (
    <div className="app-root" data-period={period.id} data-pure={pure}>
      {!galleryMode && (!intro || introLeaving) && <SceneBackdrop stage={active === 'scene' && !focusMode} />}
      {/* 启动页 / 专注室 / 3D 展厅覆盖期间暂停主界面水影循环，节省 GPU */}
      {!intro && active !== 'scene' && !focusMode && !galleryMode && <WaterRipples />}
      {/* 启动页 / 专注室 / 3D 展厅覆盖期间，背景内容对键盘与读屏不可达（inert） */}
      <div
        className={`app-layers ${focusMode || galleryMode ? 'is-hidden' : ''}`}
        inert={intro || focusMode || galleryMode}
      >
        {!pure && <TopNav
          active={active}
          setActive={setActive}
          onFocusRoom={() => setFocusMode(true)}
          onOpenGallery={() => openGallery('museum')}
        />}
        {active === 'scene' ? (
          !galleryMode && (!intro || introLeaving) &&
            <Scene mix={mix} timer={timer} pure={pure} setPure={setPure} disabled={focusMode} />
        ) : (
          <main className="main-area" key={active}>{modules[active]}</main>
        )}
      </div>
      {intro && (
        <HomeHero
          leaving={introLeaving}
          enteringRoom={galleryMode}
          onLeaveEnd={() => { setIntro(false); setIntroLeaving(false); }}
          onStart={startApp}
          onFocus={startFocus}
          onGallery={openGallery}
        />
      )}
      {!intro && focusMode && !galleryMode && <FocusRoom timer={timer} onExit={() => setFocusMode(false)} />}
      {galleryMode && (
        <Suspense fallback={<GalleryRouteFallback />}>
          <MemoryGallery onExit={closeGallery} initialPeriodId={period.id} />
        </Suspense>
      )}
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
