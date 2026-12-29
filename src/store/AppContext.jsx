import { createContext, useContext, useEffect, useMemo, useState } from 'react';

/* ============================================================
   声途 Sound Path — 全局状态
   场景时段（随本地时间自动流转）/ 会员 / 持久化
   ============================================================ */

/* —— 时段定义：按小时划分 —— */
export const PERIODS = {
  dawn:    { id: 'dawn',    label: '清晨', range: [5, 8],   light: false },
  morning: { id: 'morning', label: '上午', range: [8, 11],  light: false },
  noon:    { id: 'noon',    label: '正午', range: [11, 14], light: true },
  afternoon:{id: 'afternoon', label: '午后', range: [14, 17], light: true },
  sunset:  { id: 'sunset',  label: '夕阳', range: [17, 19], light: false },
  dusk:    { id: 'dusk',    label: '黄昏', range: [19, 21], light: false },
  night:   { id: 'night',   label: '夜晚', range: [21, 24], light: false },
  midnight:{ id: 'midnight', label: '深夜', range: [0, 5],  light: false },
};
export const PERIOD_LIST = Object.values(PERIODS);

export function periodForHour(h) {
  return PERIOD_LIST.find((p) => h >= p.range[0] && h < p.range[1]) || PERIODS.night;
}

/* —— 场景天空渐变（按时段） —— */
export const PERIOD_GRADIENTS = {
  dawn:      'linear-gradient(180deg, #2c3e6b 0%, #6b8fc7 38%, #f3c48f 72%, #ffd9a8 100%)',
  morning:   'linear-gradient(180deg, #3f5f9f 0%, #8fb8e8 45%, #cfe4f7 78%, #fdf6ea 100%)',
  noon:      'linear-gradient(180deg, #4a7fd4 0%, #79b8f0 40%, #bfe3fa 72%, #eef7ff 100%)',
  afternoon: 'linear-gradient(180deg, #4e7cc9 0%, #8fb9ec 40%, #d8e8f8 72%, #f8f0e2 100%)',
  sunset:    'linear-gradient(180deg, #3d3a66 0%, #8a5a8c 30%, #e88a5d 62%, #ffc477 100%)',
  dusk:      'linear-gradient(180deg, #22264d 0%, #4a4478 35%, #8a5f8f 65%, #d99a7e 100%)',
  night:     'linear-gradient(180deg, #0b1030 0%, #1b2350 45%, #2e3768 80%, #3c4470 100%)',
  midnight:  'linear-gradient(180deg, #060a20 0%, #10173c 50%, #1b2450 100%)',
};

export const PERIOD_SUN_MOON = {
  dawn:      { kind: 'sun',  top: '58%', left: '72%', size: 92, glow: 'rgba(255, 190, 110, 0.55)' },
  morning:   { kind: 'sun',  top: '26%', left: '78%', size: 84, glow: 'rgba(255, 225, 150, 0.5)' },
  noon:      { kind: 'sun',  top: '10%', left: '78%', size: 110, glow: 'rgba(255, 240, 180, 0.6)' },
  afternoon: { kind: 'sun',  top: '38%', left: '74%', size: 96, glow: 'rgba(255, 220, 160, 0.5)' },
  sunset:    { kind: 'sun',  top: '58%', left: '72%', size: 108, glow: 'rgba(255, 150, 90, 0.65)' },
  dusk:      { kind: 'moon', top: '16%', left: '80%', size: 66, glow: 'rgba(210, 220, 255, 0.5)' },
  night:     { kind: 'moon', top: '12%', left: '80%', size: 76, glow: 'rgba(210, 220, 255, 0.55)' },
  midnight:  { kind: 'moon', top: '10%', left: '80%', size: 84, glow: 'rgba(220, 230, 255, 0.6)' },
};

/* —— 时段实景照片（本地打包，两档清晰度） ——
   基础档 1600px（快速首屏 / 弱网）与高清档 2560px（高分屏 / 大屏），
   同一张照片的两个尺寸，按屏幕分辨率自适应选择；
   加载失败时自动回退到渐变天空。图片授权见 public/photos/CREDITS.json
   ⚠️ 图片是长缓存（immutable, max-age=1y），换图后必须提升 PHOTO_V，
   否则浏览器/CDN 会继续用旧图（URL 不变就不会重新请求）。 */
const PHOTO_V = 'v2';
const MOBILE_V = 'v1';
const PH = (id) => `/photos/${id}.jpg?v=${PHOTO_V}`;
const PH2 = (id) => `/photos/2x/${id}.jpg?v=${PHOTO_V}`;
/* 每档带一张备选图（加载失败时依次尝试） */
const tier = (id, altId) => ({ urls: [PH(id), PH(altId)], urls2x: [PH2(id), PH2(altId)] });

const mobile = (file, mobilePosition) => ({
  mobileImage: `/scenes/mobile/${file}.webp?v=${MOBILE_V}`,
  mobilePosition,
});

export const PERIOD_PHOTOS = {
  dawn:      { label: '山谷晨光', ...tier('dawn', 'morning'), ...mobile('morning', '42% 42%') },
  morning:   { label: '林间晨光', ...tier('morning', 'dawn'), ...mobile('forenoon', 'center 46%') },
  noon:      { label: '晴日山湖', ...tier('noon', 'morning'), ...mobile('noon', '48% 38%') },
  afternoon: { label: '蔚海悬崖', ...tier('afternoon', 'noon'), ...mobile('afternoon', '55% 50%') },
  sunset:    { label: '雪峰晚霞', ...tier('sunset', 'dusk'), ...mobile('sunset', '44% 32%') },
  dusk:      { label: '海上黄昏', ...tier('dusk', 'sunset'), ...mobile('dusk', 'center 54%') },
  night:     { label: '星空山野', ...tier('night', 'midnight'), ...mobile('night', '53% 46%') },
  midnight:  { label: '银河之夜', ...tier('midnight', 'night'), ...mobile('midnight', '56% 42%') },
};

/* —— 清晰度分档 —— */
export const PHOTO_QUALITY = { mobile: '竖屏', base: '高清', '2x': '2K' };

/* 按视口宽度 × 像素密度选择档位：≥1900 设备像素才需要 2K，避免小屏浪费流量 */
export function pickPhotoTier() {
  if (typeof window === 'undefined') return 'base';
  if (window.matchMedia('(max-width: 768px), (orientation: portrait)').matches) return 'mobile';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return window.innerWidth * dpr >= 1900 ? '2x' : 'base';
}

/* 取某时段的图片地址（按档位），无对应档位时回退基础档 */
export function photoUrl(photo, t) {
  if (!photo) return null;
  if (t === 'mobile' && photo.mobileImage) return photo.mobileImage;
  const list = t === '2x' && photo.urls2x?.length ? photo.urls2x : photo.urls;
  return list?.[0] || null;
}

/* —— 时段推荐音景 —— */
export const PERIOD_SOUNDSCAPES = {
  dawn:      ['rain', 'stream'],
  morning:   ['whiteNoise', 'pinkNoise'],
  noon:      ['whiteNoise', 'rain'],
  afternoon: ['pinkNoise', 'wind'],
  sunset:    ['waves', 'pinkNoise'],
  dusk:      ['crickets', 'fire'],
  night:     ['crickets', 'waves'],
  midnight:  ['rain', 'fire'],
};

/* —— 会员等级 —— */
export const PLANS = {
  free: {
    id: 'free', name: '免费', price: 0, period: '',
    tagline: '基础体验', features: [
      '4 种基础环境音',
      '4 组基础音景预设',
      '番茄钟与目标日历',
      '附近路线推荐',
    ],
  },
  plus: {
    id: 'plus', name: 'Plus', price: 18, period: '月',
    tagline: '更沉浸的学习与放松', features: [
      '解锁全部 8 种环境音',
      '不限时长的专注音景',
      '每日计划智能提醒',
      '治疗模块完整引导',
    ],
  },
  pro: {
    id: 'pro', name: 'Pro', price: 38, period: '月',
    tagline: '声途完整体验', features: [
      '包含 Plus 全部权益',
      '高清无损音质引擎',
      '治疗计划个性化定制',
      '多设备同步与优先更新',
      '专属客服支持',
    ],
  },
};

/* —— 本地存储 —— */
const KEY = 'sound-path-v1';
const defaultState = { plan: 'free', periodOverride: null };
const VALID_PLANS = new Set(['free', 'plus', 'pro']);

/* —— 北京时间时钟（UTC+8，不依赖设备时区） —— */
export function beijingNow() {
  return new Date(Date.now() + 8 * 3600 * 1000);
}
const pad2t = (n) => String(n).padStart(2, '0');
export function beijingTimeText(d = beijingNow()) {
  return `${pad2t(d.getUTCHours())}:${pad2t(d.getUTCMinutes())}`;
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const plan = VALID_PLANS.has(raw.plan) ? raw.plan : 'free';
    const periodOverride = PERIODS[raw.periodOverride] ? raw.periodOverride : null;
    return { ...defaultState, plan, periodOverride };
  } catch { return { ...defaultState }; }
}

const Ctx = createContext(null);

export function AppProvider({ children }) {
  const [state, setState] = useState(load);
  const [tick, setTick] = useState(0);
  // 专注室（全屏沉浸模式）：纯 UI 状态，刷新后回到普通界面
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch { /* 存储不可用时忽略 */ }
  }, [state]);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const value = useMemo(() => {
    void tick; // 有意依赖：每 30s 重算，刷新北京时间与时段
    const bj = beijingNow();
    const hour = bj.getUTCHours();       // 北京小时
    const periodId = state.periodOverride || periodForHour(hour).id;
    const period = PERIODS[periodId];
    return {
      period,
      periodOverride: state.periodOverride || null,   // 供场景徽章 / “恢复自动时段”按钮判断
      state, beijingClock: bj, beijingTime: beijingTimeText(bj),
      focusMode, setFocusMode,
      setPlan: (plan) => setState((s) => ({ ...s, plan: VALID_PLANS.has(plan) ? plan : 'free' })),
      setPeriodOverride: (id) => setState((s) => ({ ...s, periodOverride: PERIODS[id] ? id : null })),
      resetPeriod: () => setState((s) => ({ ...s, periodOverride: null })),
    };
    // tick 每 30s 触发一次重算，保证北京时间的时段随时间推进
  }, [state, tick, focusMode]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp 必须在 AppProvider 内使用');
  return v;
}
