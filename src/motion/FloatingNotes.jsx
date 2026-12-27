import { useEffect, useRef } from 'react';

/* ============================================================
   漂浮音符光点（Canvas）
   · 极低密度的软光点缓慢上浮 + 正弦横摆，做「声景弥漫」的景深感
   · 页面隐藏时暂停；尊重 prefers-reduced-motion；DPR 封顶 2
   ============================================================ */
export default function FloatingNotes({ count = 18, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let raf = 0;
    let w = 0, h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let parts = [];

    const spawn = (initial) => ({
      x: Math.random() * w,
      y: initial ? Math.random() * h : h + 12 + Math.random() * 40,
      r: 0.8 + Math.random() * 2.4,
      vy: 0.10 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
      swayAmp: 6 + Math.random() * 16,
      alpha: 0.08 + Math.random() * 0.22,
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: count }, () => spawn(true));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y -= p.vy;
        p.phase += 0.006;
        p.x += Math.sin(p.phase) * 0.12;
        if (p.y < -20) Object.assign(p, spawn(false));

        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(198, 222, 255, ${p.alpha})`);
        g.addColorStop(0.45, `rgba(168, 200, 255, ${p.alpha * 0.45})`);
        g.addColorStop(1, 'rgba(150, 185, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x + Math.sin(p.phase) * (p.swayAmp / 8), p.y, p.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    const start = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [count]);

  return <canvas ref={ref} className={`floating-notes ${className}`} aria-hidden="true" />;
}
