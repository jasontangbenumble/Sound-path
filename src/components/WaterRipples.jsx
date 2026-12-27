import { useEffect, useRef } from 'react';

/* ============================================================
   水影涟漪层（借鉴月之暗面主页）
   鼠标/手指划过产生扩散波纹 + 跟随光晕，动态水影背景
   叠加在场景背景之上、UI 之下（pointer-events: none）
   ============================================================ */

export default function WaterRipples() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    /* 移动端/无鼠标设备短路：不启动 RAF 循环（避免隐藏 canvas 空转耗电） */
    if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;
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

    /* 波纹池 */
    const ripples = [];
    const MAX_RIPPLES = 26;
    const spawn = (x, y) => {
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push({
        x: x * dpr, y: y * dpr,
        r: 6 * dpr,
        a: 0.55,
        max: (220 + Math.random() * 180) * dpr,
      });
    };

    /* 鼠标位置 + 跟随光晕 */
    const pointer = { x: -9999, y: -9999, valid: false };

    let lastSpawn = 0;
    const onMove = (e) => {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.valid = true;
      const now = performance.now();
      if (now - lastSpawn > 60) {          // 节流：约 16 次/秒
        lastSpawn = now;
        spawn(e.clientX, e.clientY);
      }
    };
    const onLeave = () => { pointer.valid = false; };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave, { passive: true });

    /* 动画循环 */
    let raf = null;
    const loop = () => {
      ctx.clearRect(0, 0, w, h);

      /* 跟随光晕（柔和水影） */
      if (pointer.valid) {
        const gx = pointer.x * dpr, gy = pointer.y * dpr;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 180 * dpr);
        grad.addColorStop(0, 'rgba(140, 190, 255, 0.10)');
        grad.addColorStop(0.5, 'rgba(140, 190, 255, 0.04)');
        grad.addColorStop(1, 'rgba(140, 190, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      /* 波纹扩散 */
      ctx.lineWidth = 1.2 * dpr;
      ctx.lineCap = 'round';
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += (1.4 + rp.max / 400) * dpr;   // 扩散速度
        rp.a *= 0.968;                        // 衰减
        if (rp.r > rp.max || rp.a < 0.015) { ripples.splice(i, 1); continue; }

        // 双环：内环清晰、外环淡
        for (const [kr, ka] of [[1, 1], [0.72, 0.5]]) {
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r * kr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(190, 220, 255, ${(rp.a * ka).toFixed(3)})`;
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="water-ripples"
      aria-hidden="true"
    />
  );
}
