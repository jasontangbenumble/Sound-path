import { useEffect, useRef } from 'react';
import { createHeroMeter } from '../audio/heroMeter';

const TAU = Math.PI * 2;
const { sin, cos } = Math;

// Pre-render the soft light profiles once. Draw in CSS units into the native
// resolution canvas so even the narrowest lines stay sharp on Retina displays.
function lightSprite(size, color, stops) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const ctx = sprite.getContext('2d');
  const r = size / 2;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, alpha] of stops) gradient.addColorStop(offset, 'rgba(' + color + ',' + alpha + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

function grainTile() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const ctx = tile.getContext('2d');
  const pixels = ctx.createImageData(160, 160);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const x = Math.random() * 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = x;
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return 'url(' + tile.toDataURL() + ')';
}

function createLights() {
  const falloff = [[0, 1], [.3, .64], [.65, .2], [1, 0]];
  return {
    amber: lightSprite(384, '255,148,58', falloff),
    sun: lightSprite(384, '255,220,140', falloff),
    bokeh: lightSprite(128, '255,186,86', [[0, .6], [.48, .55], [.67, .67], [.86, .14], [1, 0]]),
    dust: lightSprite(48, '255,218,146', [[0, 1], [.22, .89], [.38, .37], [.56, .1], [1, 0]]),
  };
}

// A low-amplitude bundle of travelling waves, lit just above the waterline.
function drawRipples(ctx, width, height, t, level, portrait, ink) {
  const start = portrait ? -.12 : .23;
  const amplitude = Math.min(54, height * .056) * (.8 + level * .36);
  const phase = t * .36;
  const middle = height * (portrait ? .615 : .651);
  const dx = width * (1 - start) / 92;
  ctx.strokeStyle = ink;
  for (let line = -4; line <= 4; line++) {
    ctx.globalAlpha = (line ? .14 : .48) + level * .1;
    ctx.lineWidth = line ? .62 : 1;
    ctx.beginPath();
    for (let i = 0; i <= 92; i++) {
      const u = i / 92, spread = line * .09;
      const swell = sin(u * 8 + phase + spread) * .5 + cos(u * 16 - phase * .72 + spread * 2) * .38;
      const depth = .6 + .4 * cos(6 * (u - .3));
      const y = middle + amplitude * (swell * depth + spread * sin(9 * u - phase));
      ctx.lineTo(start * width + dx * i, y);
    }
    ctx.stroke();
  }
}

export default function HeroLightField({ night, halo, paused }) {
  const canvasRef = useRef(null);
  const filmRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const film = filmRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || paused) return;
    const meter = createHeroMeter();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const lights = createLights();
    const particles = Array.from({ length: 152 }, (_, i) => ({
      x: Math.random(), y: Math.random(), phase: Math.random() * TAU,
      depth: .22 + Math.random() * .78, speed: 1.5 + Math.random() * 8,
      soft: i % 7 === 0,
    }));
    film.style.backgroundImage = grainTile();
    let frame = 0, previous = 0, t = 0;
    let disposed = false;
    let w = 0, h = 0, ink, count;
    let aimX = 0, aimY = 0, mx = 0, my = 0;
    let previousLevel = -1;

    function draw(now) {
      const dt = previous ? Math.min(.06, (now - previous) / 1000) : 0;
      previous = now;
      t += dt;
      mx += (aimX - mx) * (1 - Math.exp(-3 * dt));
      my += (aimY - my) * (1 - Math.exp(-3 * dt));
      const level = motion.matches ? 0 : meter.read();
      if (halo.current && Math.abs(level - previousLevel) > .002) {
        halo.current.style.setProperty('--meter', level.toFixed(3));
        previousLevel = level;
      }
      ctx.clearRect(0, 0, w, h);

      // Broad golden-hour light passing through the haze. The centre drifts
      // independently of the motes in the foreground.
      const portrait = w / h <= .8;
      const glowX = w * ((portrait ? .83 : .77) + .043 * sin(t * .22)) + mx * 9;
      const glowY = h * (.32 + .04 * cos(t * .27)) + my * 6;
      const radius = Math.min(w * .53, h * .67);
      ctx.globalAlpha = .16 + .046 * sin(t * .82) + .07 * level;
      ctx.drawImage(night ? lights.amber : lights.sun, glowX - radius, glowY - radius, radius * 2, radius * 2);
      ctx.globalAlpha = (night ? .115 : .082) + .035 * cos(t * .6);
      ctx.drawImage(lights.amber, w * (.05 + .13 * sin(t * .18)) + mx * 14, h * (.23 + .09 * sin(t * .27)), w * .8, h * .5);
      drawRipples(ctx, w, h, t, level, portrait, ink);

      for (let i = 0; i < count; i++) {
        const p = particles[i];
        const d = p.depth;
        const drift = p.phase + t * .27;
        const x = p.x * w + (sin(drift) * 19 + mx * 28) * d;
        const y = ((p.y * (h + 150) - t * p.speed + h + 150) % (h + 150) + h + 150) % (h + 150) - 75 + my * 19 * d;
        const size = p.soft ? (14 + 60 * d) * (portrait ? .62 : 1) : 2.3 + 5.7 * d;
        const pulse = .75 + .25 * cos(drift * 2.6);
        ctx.globalAlpha = p.soft ? .125 * pulse : (.25 + .55 * d) * pulse;
        ctx.drawImage(p.soft ? lights.bokeh : lights.dust, x - size / 2, y - size / 2, size, size);
      }
    }

    function loop(now) {
      // A callback may already have been dequeued when visibility changes.
      if (disposed || motion.matches || document.hidden) return;
      if (now - previous >= 15) draw(now);
      frame = requestAnimationFrame(loop);
    }
    function refresh() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (document.hidden || !w || !h) return;
      if (motion.matches) mx = my = 0;
      draw(performance.now());
      if (!motion.matches) frame = requestAnimationFrame(loop);
    }
    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      // Bound memory on 4K+ external displays. A 1920×1080 CSS viewport
      // still receives a full 3840×2160 backing store at DPR 2.
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8294400 / (w * h)));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      film.style.backgroundSize = 160 / dpr + 'px';
      ink = ctx.createLinearGradient(0, 0, w, 0);
      ink.addColorStop(w / h <= .8 ? 0 : .26, 'rgba(255,202,114,0)');
      ink.addColorStop(.54, '#ffdc92');
      ink.addColorStop(.76, '#fff1cb');
      ink.addColorStop(1, 'rgba(255,213,135,0)');
      count = Math.min(particles.length, Math.max(52, Math.floor(w * h / 8000)));
      refresh();
    }
    function move(e) {
      if (e.pointerType !== 'mouse' || motion.matches) return;
      aimX = 2 * e.clientX / w - 1;
      aimY = 2 * e.clientY / h - 1;
    }
    function recenter() { aimX = aimY = 0; }

    resize();
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', recenter);
    document.addEventListener('visibilitychange', refresh);
    motion.addEventListener('change', refresh);
    window.addEventListener('resize', resize);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      meter.dispose();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', recenter);
      document.removeEventListener('visibilitychange', refresh);
      motion.removeEventListener('change', refresh);
      window.removeEventListener('resize', resize);
    };
  }, [night, halo, paused]);

  return (
    <>
      <canvas ref={canvasRef} className="hero-field" />
      <div ref={filmRef} className="hero-grain" />
    </>
  );
}
