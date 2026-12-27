import { useEffect, useRef } from 'react';

/* ============================================================
   声途 · 3D 交互基建
   ------------------------------------------------------------
   设计原则（对齐 MotionSites 3D 模板的工程细节）：
   · 全部通过 CSS 自定义属性驱动 transform / opacity，避免逐帧写内联样式
   · 用 requestAnimationFrame + 线性插值（lerp）做平滑跟随，松手后自然回落
   · 只在「有鼠标 + 允许动效 + 未开启减少动效」时启用；触屏与降级环境直接跳过
   · 只改 transform / opacity，保持 GPU 合成
   ============================================================ */

const isReduced = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const isFinePointer = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;

export const motionEnabled = () => !isReduced() && isFinePointer();

/* ------------------------------------------------------------
   useTilt —— 指针驱动的 3D 倾斜
   向元素写入 --rx / --ry（旋转角）与 --sx / --sy（光斑位置百分比）
   ------------------------------------------------------------ */
export function useTilt({ max = 8, lerp = 0.12, disabled = false } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || disabled || !motionEnabled()) return undefined;

    let raf = 0;
    let tx = 0, ty = 0;   // 目标角度
    let cx = 0, cy = 0;   // 当前角度
    let seen = false;

    const paint = () => {
      el.style.setProperty('--rx', `${cx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${cy.toFixed(2)}deg`);
    };

    const loop = () => {
      cx += (tx - cx) * lerp;
      cy += (ty - cy) * lerp;
      paint();
      const alive = Math.abs(tx - cx) > 0.02 || Math.abs(ty - cy) > 0.02;
      raf = alive ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = (e.clientX - r.left) / r.width;   // 0..1
      const py = (e.clientY - r.top) / r.height;
      tx = (0.5 - py) * 2 * max;                   // rotateX
      ty = (px - 0.5) * 2 * max;                   // rotateY
      el.style.setProperty('--sx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--sy', `${(py * 100).toFixed(1)}%`);
      seen = true;
      kick();
    };

    const onLeave = () => {
      if (!seen) return;
      tx = 0; ty = 0;
      el.style.setProperty('--sx', '50%');
      el.style.setProperty('--sy', '42%');
      kick();
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    el.addEventListener('pointercancel', onLeave, { passive: true });

    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointercancel', onLeave);
      cancelAnimationFrame(raf);
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
    };
  }, [max, lerp, disabled]);

  return ref;
}

/* ------------------------------------------------------------
   useMagnet —— 磁力跟随（鼠标靠近时元素被吸引）
   写入 --tx / --ty（像素位移）
   ------------------------------------------------------------ */
export function useMagnet({ strength = 7, padding = 36, lerp = 0.16, disabled = false } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || disabled || !motionEnabled()) return undefined;

    let raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;

    const loop = () => {
      cx += (tx - cx) * lerp;
      cy += (ty - cy) * lerp;
      el.style.setProperty('--tx', `${cx.toFixed(2)}px`);
      el.style.setProperty('--ty', `${cy.toFixed(2)}px`);
      raf = Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2 ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const near =
        e.clientX > r.left - padding && e.clientX < r.right + padding &&
        e.clientY > r.top - padding && e.clientY < r.bottom + padding;
      if (near) {
        tx = (e.clientX - (r.left + r.width / 2)) / strength;
        ty = (e.clientY - (r.top + r.height / 2)) / strength;
      } else {
        tx = 0; ty = 0;
      }
      kick();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
      el.style.removeProperty('--tx');
      el.style.removeProperty('--ty');
    };
  }, [strength, padding, lerp, disabled]);

  return ref;
}

/* ------------------------------------------------------------
   useSceneParallax —— 全局指针视差
   把归一化指针位置写到 <html> 的 --pmx / --pmy（-1..1），
   由 CSS 决定各图层位移多少，实现多层景深。
   ------------------------------------------------------------ */
export function useSceneParallax(disabled = false) {
  useEffect(() => {
    if (disabled || !motionEnabled()) return undefined;
    const root = document.documentElement;
    let raf = 0;
    let mx = 0, my = 0, tmx = 0, tmy = 0;

    const loop = () => {
      mx += (tmx - mx) * 0.07;
      my += (tmy - my) * 0.07;
      root.style.setProperty('--pmx', mx.toFixed(4));
      root.style.setProperty('--pmy', my.toFixed(4));
      raf = Math.abs(tmx - mx) > 0.0015 || Math.abs(tmy - my) > 0.0015 ? requestAnimationFrame(loop) : 0;
    };

    const onMove = (e) => {
      tmx = (e.clientX / window.innerWidth - 0.5) * 2;
      tmy = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
      root.style.removeProperty('--pmx');
      root.style.removeProperty('--pmy');
    };
  }, [disabled]);
}

/* ------------------------------------------------------------
   useSpotlight —— 指针光斑（只写入 --sx/--sy 百分比）
   ------------------------------------------------------------ */
export function useSpotlight({ disabled = false } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || disabled || !motionEnabled()) return undefined;
    let raf = 0;
    let tx = 50, ty = 42, cx = 50, cy = 42;

    const loop = () => {
      cx += (tx - cx) * 0.14;
      cy += (ty - cy) * 0.14;
      el.style.setProperty('--sx', `${cx.toFixed(1)}%`);
      el.style.setProperty('--sy', `${cy.toFixed(1)}%`);
      raf = Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05 ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tx = ((e.clientX - r.left) / r.width) * 100;
      ty = ((e.clientY - r.top) / r.height) * 100;
      kick();
    };
    const onLeave = () => { tx = 50; ty = 42; kick(); };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
      el.style.removeProperty('--sx');
      el.style.removeProperty('--sy');
    };
  }, [disabled]);

  return ref;
}
