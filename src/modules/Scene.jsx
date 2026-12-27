import { useEffect, useState } from 'react';
import {
  useApp, PERIOD_LIST, PERIOD_SOUNDSCAPES, PERIOD_PHOTOS, PHOTO_QUALITY, pickPhotoTier, photoUrl,
} from '../store/AppContext';
import { GlassButton } from '../components/ui';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import TiltCard from '../motion/TiltCard';
import { useSpotlight } from '../motion/use3d';

/* ============================================================
   场景模块 —— 「场景即界面」
   整屏是当前时段的实景；UI 只保留：
   · 顶部一行问候与今日数据
   · 中央一块薄玻璃面板（SCENE / 选择此刻的场景 + 场景缩略图网格）
   · 右侧竖向药丸导轨（静室 / 音景 / 自动 / 音量）
   ============================================================ */

const pad2 = (n) => String(n).padStart(2, '0');

export default function Scene() {
  const {
    period, beijingTime, periodOverride, setPeriodOverride, resetPeriod, state, setFocusMode,
  } = useApp();
  const { playing, toggle, stopAll, masterVol, setMaster } = useSoundEngine();
  const isMember = state.plan !== 'free';
  const panelRef = useSpotlight();

  const [stats, setStats] = useState({ tomato: 0, done: 0, total: 0, plans: 0 });
  // 当前设备使用的清晰度档位（缩略图仍用基础档，实际场景图按档位加载）
  const [tier, setTier] = useState(pickPhotoTier);

  useEffect(() => {
    const onResize = () => setTier(pickPhotoTier());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 今日数据（番茄 / 目标 / 周期计划），随时段与时间刷新
  useEffect(() => {
    try {
      const t = parseInt(localStorage.getItem('sound-path-tomato-today') || '0', 10);
      const goals = JSON.parse(localStorage.getItem('sound-path-goals-v2') || '{}');
      const bj = new Date(Date.now() + 8 * 3600 * 1000);
      const todayKey = `${bj.getUTCFullYear()}-${pad2(bj.getUTCMonth() + 1)}-${pad2(bj.getUTCDate())}`;
      const list = goals[todayKey] || [];
      const done = list.filter((g) => g.done).length;
      const plans = JSON.parse(localStorage.getItem('sound-path-plans-v1') || '[]');
      setStats({
        tomato: Number.isFinite(t) ? t : 0,
        done,
        total: list.length,
        plans: Array.isArray(plans) ? plans.length : 0,
      });
    } catch { /* 忽略损坏数据 */ }
  }, [period.id, beijingTime]);

  // 问候语与页面其余信息统一使用北京时间
  const bjHour = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
  const greet = bjHour < 6 ? '夜深了' : bjHour < 9 ? '早上好' : bjHour < 12 ? '上午好' : bjHour < 14 ? '中午好'
    : bjHour < 18 ? '下午好' : bjHour < 22 ? '晚上好' : '夜深了';

  const suggested = PERIOD_SOUNDSCAPES[period.id] || [];
  const unlockedSuggested = suggested.filter((id) => SOUNDS[id]?.free || isMember);
  const suggestedNames = unlockedSuggested.map((id) => SOUNDS[id]?.name).join(' · ');
  const suggestedPlaying = suggested.some((id) => playing[id]);

  const playSuggested = () => {
    if (suggestedPlaying) { stopAll(); return; }
    stopAll();
    unlockedSuggested.forEach((id) => toggle(id));
  };

  return (
    <div className="scene-mod">
      {/* 顶部一行：问候 + 今日数据 */}
      <header className="scene-head">
        <div className="scene-head-left">
          <h1 className="scene-greet">{greet}</h1>
          <p className="scene-sub">
            当前场景 <b>{period.label}</b> · {PERIOD_PHOTOS[period.id]?.label || '实景'}
            {periodOverride ? '（手动选择）' : '（随时间自动流转）'}
          </p>
        </div>
        <div className="scene-stats">
          <span className="scene-stat">
            <b>{beijingTime}</b><i>北京时间</i>
          </span>
          <span className="scene-stat">
            <b>{pad2(stats.tomato)}</b><i>今日番茄</i>
          </span>
          <span className="scene-stat">
            <b>{stats.total ? `${stats.done}/${stats.total}` : '00'}</b><i>今日完成</i>
          </span>
          <span className="scene-stat">
            <b>{pad2(stats.plans)}</b><i>进行中计划</i>
          </span>
        </div>
      </header>

      <div className="scene-stage">
        {/* 中央薄玻璃面板（带指针光斑与透视） */}
        <section className="scene-panel spot-light scene-3d" ref={panelRef}>
          <div className="scene-panel-head">
            <span className="scene-step">SCENE</span>
            <h2 className="scene-panel-title">选择此刻的场景</h2>
            <p className="scene-panel-sub">
              场景随北京时间自动流转；也可以手动挑一个，让当下换成你想要的光线与声音。
              <span className="scene-quality-note">
                高清素材 · 已按屏幕分辨率自动选择清晰度（当前 {PHOTO_QUALITY[tier]}）
              </span>
            </p>
          </div>

          <div className="scene-grid">
            {PERIOD_LIST.map((p) => {
              const active = p.id === period.id;
              const photo = PERIOD_PHOTOS[p.id];
              return (
                <TiltCard
                  as="button"
                  key={p.id}
                  max={9}
                  className="scene-card"
                  data-active={active ? 'true' : 'false'}
                  onClick={() => setPeriodOverride(p.id)}
                  aria-pressed={active}
                  aria-label={`切换到${p.label}场景`}
                  title={`${photo?.label || ''} · 高清 / 2K 素材`}>
                  <span className="scene-card-thumb">
                    <img src={photoUrl(photo, 'base')} alt="" loading="lazy" draggable={false} />
                    <span className="scene-card-badge">2K</span>
                    <span className="scene-card-time">
                      {pad2(p.range[0])}:00–{pad2(p.range[1])}:00
                    </span>
                  </span>
                  <span className="scene-card-body">
                    <b>
                      {p.label}
                      {active && <em> · 当前</em>}
                    </b>
                    <i>{photo?.label || ''}</i>
                  </span>
                </TiltCard>
              );
            })}
          </div>

          <div className="scene-panel-foot">
            <GlassButton variant={suggestedPlaying ? 'glass' : 'solid'} onClick={playSuggested}>
              {suggestedPlaying ? '❚❚ 停止推荐音景' : `▶ 播放 ${period.label} 推荐音景`}
            </GlassButton>
            {periodOverride && (
              <GlassButton variant="glass" onClick={() => resetPeriod()}>↺ 恢复自动时段</GlassButton>
            )}
            <span className="scene-panel-hint">推荐音景：{suggestedNames || '—'}</span>
          </div>
        </section>

        {/* 右侧竖向药丸导轨 */}
        <aside className="scene-rail" aria-label="快捷操作">
          <button className="scene-rail-btn" onClick={() => setFocusMode(true)}
            title="进入专注室（F）" aria-label="进入专注室">⛶</button>
          <button className="scene-rail-btn" onClick={playSuggested}
            data-on={suggestedPlaying ? 'true' : 'false'}
            title={suggestedPlaying ? '停止音景' : '播放推荐音景'}
            aria-label={suggestedPlaying ? '停止音景' : '播放推荐音景'}>♪</button>
          <button className="scene-rail-btn" onClick={() => resetPeriod()}
            disabled={!periodOverride}
            title="恢复自动时段" aria-label="恢复自动时段">↺</button>
          <div className="scene-rail-vol">
            <span aria-hidden="true">🔈</span>
            <input
              type="range" min={0} max={1} step={0.02} value={masterVol}
              onChange={(e) => setMaster(parseFloat(e.target.value))}
              className="scene-rail-slider"
              aria-label="总音量"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
