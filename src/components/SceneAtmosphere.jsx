import { useEffect, useRef } from 'react';

const FADE_MS = 800;
const TAU = Math.PI * 2;
const { sin, cos } = Math;

// 雾、光晕和微尘使用预绘的柔边纹理。原始场景照片始终由独立的高清图层显示。
function sprite(rgb, point = false) {
  const tile = document.createElement('canvas');
  const radius = point ? 16 : 96;
  tile.width = tile.height = 2 * radius;
  const ctx = tile.getContext('2d');
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  const stops = point ? [[0, 1], [.2, .92], [.33, .29], [.6, .08], [1, 0]]
    : [[0, 1], [.34, .63], [.71, .14], [1, 0]];
  for (const [offset, alpha] of stops) gradient.addColorStop(offset, 'rgba(' + rgb + ',' + alpha + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, tile.width, tile.height);
  return tile;
}

function createPainter(ctx) {
  const fog = sprite('249,246,231');
  const amber = sprite('255,164,85');
  const sun = sprite('255,228,168');
  const dust = sprite('255,238,184', true);
  const star = sprite('233,242,255', true);
  const seeds = Array.from({ length: 104 }, () => ({
    x: Math.random(), y: Math.random(), phase: Math.random() * TAU, size: Math.random(),
  }));

  return (id, alpha, t, w, h) => {
    const glow = (image, x, y, width, height, opacity) => {
      ctx.globalAlpha = opacity * alpha;
      ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
    };
    const scale = Math.min(w, h);
    const count = Math.min(seeds.length, Math.max(32, Math.round(w * h / 15000)));
    // 按约 3:2 的原片与 object-fit: cover 居中裁切，竖屏也对齐霞光和雾带。
    const planeW = Math.max(w, h * 1.5);
    const planeH = Math.max(h, w / 1.5);
    if (id === 'night' || id === 'midnight') {
      // 星星保持固定位置，仅在山脊上方改变亮度。
      const sky = id === 'night' ? .49 : .51;
      for (let i = 0; i < count; i++) {
        const p = seeds[i];
        const pulse = .5 + .5 * sin(t * (.53 + p.size * .7) + p.phase);
        const size = 3 + 5 * p.size + pulse;
        glow(star, w * p.x, h * sky * p.y, size, size, .11 + .68 * pulse ** 3);
      }
      return;
    }
    if (id === 'dawn' || id === 'morning') {
      const y = h / 2 + planeH * (id === 'dawn' ? .14 : .22);
      for (let i = 0; i < 8; i++) {
        const phase = t * (.09 + i * .004) + i * 2.38;
        const x = w * ((i + .5) / 8 + .09 * sin(phase));
        glow(fog, x, y + h * .028 * cos(phase), w * .64, h * (.1 + .06 * seeds[i].size), .066 + .023 * sin(phase));
      }
      if (id === 'dawn') return;
    }
    const evening = id === 'sunset' || id === 'dusk';
    if (evening) {
      const dusk = id === 'dusk';
      const x = w / 2 + planeW * (dusk ? -.09 : .08);
      const y = h / 2 + planeH * (dusk ? .155 : -.22);
      glow(amber, x, y, scale * 1.27, scale * .78, .16 + .04 * sin(t * .45));
      glow(sun, x + .056 * w * sin(t * .18), y, w * .77, h * .18, .085 + .024 * cos(t * .48));
      return;
    }
    const morning = id === 'morning';
    const x = morning ? w / 2 - .14 * planeW : w * (.28 + .05 * sin(t * .21));
    const y = morning ? h / 2 + .16 * planeH : h * .12;
    glow(sun, x, y, scale * 1.18, scale * .96, .088 + .028 * sin(t * .48));
    for (let i = 0; i < count * .72; i++) {
      const p = seeds[i];
      const cycle = (p.y + t * (.014 + p.size * .01)) % 1;
      const size = 3.4 + 6 * p.size;
      const opacity = sin(cycle * Math.PI) * (.34 + .19 * sin(p.phase + t * .78));
      glow(dust, p.x * w + 19 * sin(t * .26 + p.phase), h * (.86 - .8 * cycle), size, size, opacity);
    }
  };
}

export default function SceneAtmosphere({ periodId, paused = false }) {
  const canvasRef = useRef(null);
  const controller = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const paint = createPainter(ctx);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame, w, h, target, fadeStart, lastDraw;
    let blend = {};
    let time = 0;
    let suspended = true;

    function weights(now) {
      const u = Math.min(1, Math.max(0, (now - fadeStart) / FADE_MS));
      if (u >= 1) return { [target]: 1 };
      const progress = u * u * (3 - 2 * u);
      const result = {};
      for (const key in blend) result[key] = blend[key] * (1 - progress);
      result[target] = (result[target] || 0) + progress;
      return result;
    }

    function draw(now) {
      time += lastDraw ? (now - lastDraw) / 1000 : 0;
      lastDraw = now;
      ctx.clearRect(0, 0, w, h);
      if (now - fadeStart >= FADE_MS) paint(target, 1, time, w, h);
      else {
        const layers = weights(now);
        for (const key in layers) {
          if (layers[key] > .001) paint(key, layers[key], time, w, h);
        }
      }
    }

    function loop(now) {
      if (suspended || document.hidden || reduced.matches) return;
      if (now - lastDraw >= 1000 / 30 - 1) draw(now);
      frame = requestAnimationFrame(loop);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      if (suspended || document.hidden || !target) return;
      if (reduced.matches) fadeStart = -FADE_MS;
      lastDraw = 0;
      draw(performance.now());
      if (!reduced.matches) frame = requestAnimationFrame(loop);
    }

    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2400000 / (w * h)));
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      refresh();
    }

    controller.current = (id, pause) => {
      if (id !== target) {
        // 快速连点时保留当前各层权重，避免反复从第一张开始淡入。
        const now = performance.now();
        blend = target ? weights(now) : {};
        fadeStart = target && !suspended ? now : -FADE_MS;
        target = id;
      }
      suspended = pause;
      refresh();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    return () => {
      suspended = true;
      controller.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', refresh);
      reduced.removeEventListener('change', refresh);
    };
  }, []);

  useEffect(() => {
    controller.current?.(periodId, paused);
  }, [periodId, paused]);

  return <canvas ref={canvasRef} className="scene-air" aria-hidden="true" />;
}
