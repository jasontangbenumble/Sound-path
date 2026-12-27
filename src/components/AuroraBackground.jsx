import { useEffect, useRef } from 'react';

/* ============================================================
   流动极光背景（启动页动态背景）
   夜空 + 飘动的极光光带 + 闪烁星光，纯 Canvas 实时动画
   ============================================================ */

export default function AuroraBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0, h = 0;
    const resize = () => {
      w = canvas.width = Math.floor(window.innerWidth * dpr);
      h = canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    /* 极光光带配置：颜色 / 基线高度 / 波幅 / 速度 / 相位 */
    const bands = [
      { color: [90, 170, 255],  base: 0.30, amp: 0.10, speed: 0.00018, phase: 0.0, width: 0.16 },
      { color: [60, 210, 170],  base: 0.44, amp: 0.12, speed: 0.00014, phase: 2.1, width: 0.20 },
      { color: [160, 120, 255], base: 0.20, amp: 0.08, speed: 0.00022, phase: 4.0, width: 0.13 },
      { color: [255, 140, 180], base: 0.52, amp: 0.07, speed: 0.00010, phase: 1.2, width: 0.10 },
    ];

    /* 星星 */
    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.75,
      r: (Math.random() * 1.3 + 0.4) * dpr,
      tw: Math.random() * Math.PI * 2,
      sp: 0.5 + Math.random() * 1.5,
    }));

    /* 漂浮音符：♪ ♫ ♬ 缓缓上飘 + 摆动 + 旋转 + 呼吸 */
    const NOTE_SYMBOLS = ['♪', '♫', '♬', '♩', '♪', '♫'];
    const notes = Array.from({ length: 14 }, (_, i) => ({
      symbol: NOTE_SYMBOLS[i % NOTE_SYMBOLS.length],
      x: Math.random(),
      y: 0.35 + Math.random() * 0.55,      // 初始纵向位置（下部偏多，向上飘）
      size: (13 + Math.random() * 14) * dpr, // 字号
      speed: 0.000005 + Math.random() * 0.000009, // 上飘速度（舒缓）
      sway: 0.3 + Math.random() * 0.5,     // 左右摆动幅度（减小）
      swaySpeed: 0.00008 + Math.random() * 0.00014, // 摆动频率（放缓）
      rot: Math.random() * Math.PI * 2,     // 初始旋转
      rotSpeed: (Math.random() - 0.5) * 0.00003, // 旋转速度（放缓）
      alpha: 0.12 + Math.random() * 0.18,    // 基础透明度（淡雅）
      breatheSpeed: 0.3 + Math.random() * 0.5, // 呼吸频率（放缓）
      breathePhase: Math.random() * Math.PI * 2,
    }));

    let raf = null;
    const loop = (now) => {
      /* 夜空底色（深蓝渐变） */
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#070b1e');
      sky.addColorStop(0.55, '#0d1430');
      sky.addColorStop(1, '#141c3f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      /* 星星 */
      for (const s of stars) {
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.001 * s.sp + s.tw));
        ctx.globalAlpha = twinkle * 0.9;
        ctx.fillStyle = '#e8efff';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      /* 极光光带：正弦波流动，上下叠加 */
      for (const b of bands) {
        ctx.globalAlpha = 0.55;
        const t = now * b.speed + b.phase;
        const baseY = b.base * h;
        const amp = b.amp * h;

        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const p = x / w;
          const wave =
            Math.sin(p * Math.PI * 4 + t) * 0.6 +
            Math.sin(p * Math.PI * 9 + t * 1.7) * 0.3 +
            Math.sin(p * Math.PI * 2 + t * 0.6) * 0.4;
          const y = baseY + wave * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        // 向下闭合形成光带
        ctx.lineTo(w, baseY + b.width * h * 2);
        ctx.lineTo(0, baseY + b.width * h * 2);
        ctx.closePath();

        // 纵向渐变：中心亮、上下淡
        const grad = ctx.createLinearGradient(0, baseY - b.width * h, 0, baseY + b.width * h * 2);
        const [r, g, bl] = b.color;
        grad.addColorStop(0, `rgba(${r},${g},${bl},0)`);
        grad.addColorStop(0.5, `rgba(${r},${g},${bl},0.34)`);
        grad.addColorStop(1, `rgba(${r},${g},${bl},0)`);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      /* 漂浮音符：上飘 + 摆动 + 旋转 + 呼吸 */
      for (const n of notes) {
        n.y -= n.speed * (now / 16);          // 上飘（按帧推进）
        n.rot += n.rotSpeed * (now / 16);
        if (n.y < -0.1) {                     // 飘出顶部后重置到下方
          n.y = 1.05;
          n.x = Math.random();
        }
        const breathe = 0.65 + 0.35 * Math.sin(now * 0.001 * n.breatheSpeed + n.breathePhase);
        const sway = Math.sin(now * 0.001 * n.swaySpeed + n.x * 9) * n.sway * 0.03;
        const px = (n.x + sway) * w;
        const py = n.y * h;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(n.rot);
        ctx.globalAlpha = n.alpha * breathe;
        ctx.fillStyle = '#dbe8ff';
        ctx.font = `${n.size}px "M PLUS 1", -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n.symbol, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="aurora-bg"
      aria-hidden="true"
    />
  );
}
