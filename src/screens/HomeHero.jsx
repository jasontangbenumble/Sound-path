import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import WaterRipples from '../components/WaterRipples';
import FloatingNotes from '../motion/FloatingNotes';

/* ============================================================
   首页 Hero（参考 Halora 编辑式构图）
   · 画板缩放：所有尺寸 = 参考像素 × --s（2048×1152 基准）
   · 左：眉标 + 大标题（逐行遮罩揭幕）+ 正文 + 主 CTA
   · 右：三张磨砂玻璃指标卡
   · 主体：实拍睡觉小猫（CC0，Wikimedia Commons），全屏铺满
   · 光线随时段变化（晨/午/暮/夜），延续「一天流转」的概念
   · 动效：一条 WAAPI 时间线，播完即 cancel，回到 CSS 授权态
   ============================================================ */

const HERO_PHOTO = '/photos/cat/sleep-1600.jpg?v=2';
const HERO_PHOTO_2X = '/photos/cat/2x/sleep-2560.jpg?v=2';

const NAV = [
  { id: 'scene', label: '场景' },
  { id: 'music', label: '音乐' },
  { id: 'sport', label: '运动' },
  { id: 'plan', label: '计划' },
  { id: 'therapy', label: '治疗' },
  { id: 'member', label: '会员' },
];

/* 指标卡：用产品信息而非个人数据，保证首次访问也不空 */
const METRICS = [
  { id: 'scenes', icon: '◷', label: 'SCENES', value: '08', sub: '段声景', tone: 'accent' },
  { id: 'sounds', icon: '◇', label: 'SOUNDS', value: '08', sub: '种环境音', tone: 'ink' },
  { id: 'sessions', icon: '◎', label: 'SESSIONS', value: '04', sub: '个声疗疗程', tone: 'ink' },
];

export default function HomeHero({ leaving, onStart, onFocus }) {
  const { period, beijingTime, state } = useApp();
  const heroRef = useRef(null);
  const imgRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const photoLabel = period.label || '声途';

  const go = (target) => { setMenuOpen(false); onStart(target); };
  /* —— 入场时间线：字体 + 底图就绪后播放一次，结束即 cancel —— */
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const root = heroRef.current;
    if (!root) return undefined;

    let cancelled = false;
    const anims = [];
    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

    const play = () => {
      if (cancelled) return;
      const q = (sel) => root.querySelector(sel);
      const qa = (sel) => [...root.querySelectorAll(sel)];

      const drop = (el, delay) => {
        if (!el) return;
        anims.push(el.animate(
          [{ opacity: 0, transform: 'translateY(calc(-26 * var(--s)))' }, { opacity: 1, transform: 'none' }],
          { duration: 720, delay, easing: ease, fill: 'backwards' },
        ));
      };

      drop(q('.hero-brand'), 60);
      qa('.hero-link').forEach((el, i) => drop(el, 140 + i * 55));
      drop(q('.hero-actions'), 200);

      // 眉标圆点：圆形 clip 展开
      const dot = q('.hero-dot');
      if (dot) {
        anims.push(dot.animate(
          [{ clipPath: 'circle(0% at 50% 50%)', opacity: 0 }, { clipPath: 'circle(50% at 50% 50%)', opacity: 1 }],
          { duration: 620, delay: 300, easing: ease, fill: 'backwards' },
        ));
      }
      // 眉标文字
      const eyebrow = q('.hero-eyebrow-text');
      if (eyebrow) {
        anims.push(eyebrow.animate(
          [{ opacity: 0, transform: 'translateX(calc(-10 * var(--s)))' }, { opacity: 1, transform: 'none' }],
          { duration: 620, delay: 400, easing: ease, fill: 'backwards' },
        ));
      }

      // 标题逐行从遮罩里升起
      qa('.hero-line-inner').forEach((el, i) => {
        anims.push(el.animate(
          [{ transform: 'translateY(112%)' }, { transform: 'translateY(0)' }],
          { duration: 900, delay: 460 + i * 130, easing: ease, fill: 'backwards' },
        ));
      });

      const para = q('.hero-para');
      if (para) {
        anims.push(para.animate(
          [{ opacity: 0, transform: 'translateY(calc(16 * var(--s)))' }, { opacity: 1, transform: 'none' }],
          { duration: 700, delay: 780, easing: ease, fill: 'backwards' },
        ));
      }
      const cta = q('.hero-cta');
      if (cta) {
        anims.push(cta.animate(
          [{ opacity: 0, transform: 'translateY(calc(18 * var(--s)))' }, { opacity: 1, transform: 'none' }],
          { duration: 700, delay: 880, easing: ease, fill: 'backwards' },
        ));
      }

      // 指标卡依次升起
      qa('.hero-card').forEach((el, i) => {
        anims.push(el.animate(
          [{ opacity: 0, transform: 'translateY(calc(26 * var(--s)))' }, { opacity: 1, transform: 'none' }],
          { duration: 760, delay: 620 + i * 120, easing: ease, fill: 'backwards' },
        ));
      });

      // 睡觉的小猫：最后登场，轻轻浮起
      const cat = q('.hero-cat');
      if (cat) {
        anims.push(cat.animate(
          [{ opacity: 0, transform: 'translateY(calc(34 * var(--s))) scale(0.96)' }, { opacity: 1, transform: 'none' }],
          { duration: 1000, delay: 700, easing: ease, fill: 'backwards' },
        ));
      }

      Promise.allSettled(anims.map((a) => a.finished)).then(() => {
        if (!cancelled) anims.forEach((a) => a.cancel());
      });
    };

    const img = imgRef.current;
    const photoReady = !img || img.complete
      ? Promise.resolve()
      : new Promise((res) => {
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
      });

    const fontsReady = document.fonts?.ready || Promise.resolve();
    Promise.all([photoReady, fontsReady]).then(play);

    return () => { cancelled = true; anims.forEach((a) => a.cancel()); };
  }, []);

  /* —— Esc 关闭移动端菜单 —— */
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const metrics = METRICS;

  return (
    <section
      ref={heroRef}
      className={`hero ${leaving ? 'is-leaving' : ''}`}
      data-light={period.light ? 'true' : 'false'}
      data-period={period.id}
      data-menu={menuOpen ? 'open' : 'closed'}
      role="dialog" aria-modal="true" aria-label="声途首页">

      {/* —— 主体：实拍睡觉小猫（全屏） —— */}
      <div className="hero-media" aria-hidden="true">
        <img
          ref={imgRef}
          className="hero-photo"
          src={HERO_PHOTO}
          srcSet={`${HERO_PHOTO} 1600w, ${HERO_PHOTO_2X} 1935w`}
          sizes="100vw"
          alt=""
          draggable={false}
        />
        <FloatingNotes count={14} />
        <div className="hero-shade" />
        <div className="hero-period-tint" />
        <div className="hero-vignette" />
        <WaterRipples />
      </div>

      {/* —— 顶栏 —— */}
      <header className="hero-head">
        <a className="hero-brand" href="#" onClick={(e) => e.preventDefault()} aria-label="声途首页">
          <span className="hero-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M9 18V6l10-2v11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="6.5" cy="18" r="2.4" fill="currentColor" />
              <circle cx="16.5" cy="15" r="2.4" fill="currentColor" />
            </svg>
          </span>
          <span className="hero-brand-text">
            <b>声途</b>
            <i>Sound Path</i>
          </span>
        </a>

        <nav className="hero-nav" aria-label="模块导航">
          {NAV.map((n) => (
            <button key={n.id} className="hero-link" onClick={() => go(n.id)}>{n.label}</button>
          ))}
        </nav>

        <div className="hero-actions">
          <span className="hero-clock" title="北京时间">
            {photoLabel} · {beijingTime}
          </span>
          <button className="hero-pill hero-pill-glass" onClick={() => { setMenuOpen(false); onFocus(); }}>
            ⛶ 静室
          </button>
          <button className="hero-pill hero-pill-solid" onClick={() => go('scene')}>
            开始聆听
          </button>
        </div>

        <button
          className="hero-burger"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
          onClick={() => setMenuOpen((v) => !v)}>
          <span /><span />
        </button>
      </header>

      {/* —— 移动端折叠菜单 —— */}
      <div className="hero-menu" role="dialog" aria-label="快捷菜单" aria-hidden={!menuOpen}>
        <div className="hero-menu-links">
          {NAV.map((n) => (
            <button key={n.id} className="hero-menu-link" onClick={() => go(n.id)}>{n.label}</button>
          ))}
        </div>
        <div className="hero-menu-actions">
          <button className="hero-pill hero-pill-glass" onClick={() => { setMenuOpen(false); onFocus(); }}>⛶ 静室</button>
          <button className="hero-pill hero-pill-solid" onClick={() => go('scene')}>开始聆听</button>
        </div>
        <p className="hero-menu-note">{photoLabel} · 北京时间 {beijingTime}</p>
      </div>

      {/* —— 主体：左文案 / 右指标 —— */}
      <main className="hero-body">
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <span className="hero-dot" aria-hidden="true" />
            <span className="hero-eyebrow-text">陪伴 24 / 7 · 随时可听</span>
          </div>

          <h1 className="hero-title">
            <span className="hero-line"><span className="hero-line-inner">让声音陪你，</span></span>
            <span className="hero-line"><span className="hero-line-inner">安放每一天</span></span>
          </h1>

          <p className="hero-para">
            睡眠、焦虑、情绪与专注——用八段实景与声景陪你度过一天，
            睡不着的时候，先让声音陪着你。
          </p>

          <button className="hero-cta" onClick={() => go('scene')}>
            开始聆听
            <span className="hero-cta-arrow" aria-hidden="true">→</span>
          </button>

          <p className="hero-note">声疗为放松辅助，不替代医疗诊断 · 心理援助热线 12356</p>
        </div>

        <div className="hero-metrics" aria-label="今日数据">
          {METRICS.map((m) => (
            <article className="hero-card" key={m.id}>
              <div className="hero-card-label">
                <span className="hero-card-icon" aria-hidden="true">{m.icon}</span>
                <span>{m.label}</span>
              </div>
              <div className="hero-card-value" data-tone={m.tone}>{m.value}</div>
              <div className="hero-card-sub">{m.sub}</div>
            </article>
          ))}
        </div>
      </main>

      {/* 左下角：会员状态（编辑式信息位） */}
      <div className="hero-meta">
        <span>{state.plan === 'free' ? '免费版' : `${state.plan.toUpperCase()} 会员`}</span>
        <span className="hero-meta-sep" aria-hidden="true" />
        <span>8 段声景 · 8 种环境音</span>
      </div>
    </section>
  );
}
