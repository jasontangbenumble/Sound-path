/* ============================================================
   声途 Sound Path — Web Audio 环境音合成引擎
   全部环境音实时程序化合成，无需任何音频文件：
   白噪音 / 粉红噪音 / 雨 / 海浪 / 篝火 / 风 / 溪流 / 虫鸣
   ============================================================ */

export const SOUNDS = {
  whiteNoise: {
    id: 'whiteNoise',
    name: '白噪音',
    emoji: '❄️',
    desc: '均匀的频谱噪声，帮助遮盖环境干扰',
    default: 0.5,
    free: true,
  },
  pinkNoise: {
    id: 'pinkNoise',
    name: '粉红噪音',
    emoji: '🌸',
    desc: '低频更饱满，比白噪音更柔和放松',
    default: 0.45,
    free: true,
  },
  rain: {
    id: 'rain',
    name: '雨声',
    emoji: '🌧️',
    desc: '连绵细雨拍打窗沿，安静而治愈',
    default: 0.55,
    free: true,
  },
  waves: {
    id: 'waves',
    name: '海浪',
    emoji: '🌊',
    desc: '潮起潮落，带大脑进入漫游状态',
    default: 0.5,
    free: true,
  },
  fire: {
    id: 'fire',
    name: '篝火',
    emoji: '🔥',
    desc: '柴火噼啪，温暖安全的心流底色',
    default: 0.45,
    free: false,
  },
  wind: {
    id: 'wind',
    name: '山风',
    emoji: '🍃',
    desc: '穿过树林的风，开阔而通透',
    default: 0.4,
    free: false,
  },
  stream: {
    id: 'stream',
    name: '溪流',
    emoji: '🏞️',
    desc: '潺潺流水，思绪随之流动',
    default: 0.5,
    free: false,
  },
  crickets: {
    id: 'crickets',
    name: '夏夜虫鸣',
    emoji: '🦗',
    desc: '夜虫低语，适合睡前与冥想',
    default: 0.4,
    free: false,
  },
};

/* —— 噪音生成 —— */

function makeNoiseBuffer(ctx, type = 'white', seconds = 2) {
  const rate = ctx.sampleRate;
  const len = rate * seconds;
  const buffer = ctx.createBuffer(1, len, rate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  } else {
    // 粉红噪音：Paul Kellet 近似
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.8665 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  }
  return buffer;
}

function loopSource(ctx, buffer) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

/* —— 音源工厂：每个返回 { gain, stop, cancel } ——
   gain 为最终音量节点（引擎统一淡入淡出）；
   stop() 停止音频节点；cancel() 清理内部定时器（如有）。 */

const factories = {
  whiteNoise(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.42; // 输出基线
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 4500; // 保留细节又不刺耳
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    src.connect(filter).connect(gain);
    return { gain, stop: () => src.stop(), cancel: () => {} };
  },

  pinkNoise(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.42;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3800;
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'));
    src.connect(filter).connect(gain);
    return { gain, stop: () => src.stop(), cancel: () => {} };
  },

  rain(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.38;

    // ── 雨声主体：细腻的自然雨噪（中频为主，柔和） ──
    const body = ctx.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 2400;   // 自然雨的频谱重心
    body.Q.value = 0.45;
    const bodyLP = ctx.createBiquadFilter();
    bodyLP.type = 'lowpass';
    bodyLP.frequency.value = 4200;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.18; // 降低主体，让雨滴凸显
    const srcBody = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    srcBody.connect(body).connect(bodyLP).connect(bodyGain).connect(gain);

    // ── 雨幕：远处低沉的雨层 ──
    const veil = ctx.createBiquadFilter();
    veil.type = 'lowpass';
    veil.frequency.value = 300;
    const veilGain = ctx.createGain();
    veilGain.gain.value = 0.1;
    const srcVeil = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    srcVeil.connect(veil).connect(veilGain).connect(gain);

    // ── 雨滴层：淅淅沥沥的颗粒感（近处雨滴打在树叶/窗沿） ──
    const dropOut = ctx.createGain();
    dropOut.gain.value = 1;
    dropOut.connect(gain);
    // 双滤波：高频清脆（4500Hz）+ 高频通带
    const dropFilter = ctx.createBiquadFilter();
    dropFilter.type = 'bandpass';
    dropFilter.frequency.value = 4500;  // 更清脆的雨滴
    dropFilter.Q.value = 3.0;           // 更尖锐
    dropFilter.connect(dropOut);
    const dropHP = ctx.createBiquadFilter();
    dropHP.type = 'highpass';
    dropHP.frequency.value = 2200;      // 去掉低频模糊
    dropHP.connect(dropFilter);
    const dropSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    dropSrc.connect(dropHP);

    let timer = null;
    let alive = true;
    const drop = () => {
      if (!alive) return;
      const t = ctx.currentTime;
      const peak = 0.26 + Math.random() * 0.2;    // 雨滴更清晰
      const dur = 0.02 + Math.random() * 0.03;    // 短促清脆
      dropOut.gain.cancelScheduledValues(t);
      dropOut.gain.setValueAtTime(0.0001, t);
      dropOut.gain.linearRampToValueAtTime(peak, t + 0.003);
      dropOut.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      // 随机 60-300ms 一滴
      timer = setTimeout(drop, 60 + Math.random() * 240);
    };
    drop();

    // ── 轻微呼吸起伏（几乎不可察觉，仅增加真实感） ──
    const breathe = ctx.createOscillator();
    breathe.frequency.value = 0.1;
    const breatheDepth = ctx.createGain();
    breatheDepth.gain.value = 0.028;
    breathe.connect(breatheDepth).connect(gain.gain);
    breathe.start();

    return {
      gain,
      stop: () => { srcBody.stop(); srcVeil.stop(); dropSrc.stop(); breathe.stop(); },
      cancel: () => { alive = false; if (timer) clearTimeout(timer); },
    };
  },

  waves(ctx) {
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    // 乘性幅度调制节点：基线 0.42，LFO ±0.2 → [0.22, 0.62]，永不反相
    const mod = ctx.createGain();
    mod.gain.value = 0.42;
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'));
    src.connect(filter).connect(mod).connect(gain);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = 0.2;
    lfo.connect(depth).connect(mod.gain);
    lfo.start();
    return { gain, stop: () => { src.stop(); lfo.stop(); }, cancel: () => {} };
  },

  fire(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.38; // 输出基线
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    src.connect(filter).connect(gain);
    // 噼啪声：随机短促高频脉冲（减弱）
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0;
    crackleGain.connect(gain);
    const crackleSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    crackleSrc.connect(crackleGain);
    let timer = null;
    let alive = true;
    const schedule = () => {
      if (!alive) return;
      const t = ctx.currentTime + Math.random() * 0.8;
      crackleGain.gain.cancelScheduledValues(t);
      crackleGain.gain.setValueAtTime(0, t);
      crackleGain.gain.linearRampToValueAtTime(0.24, t + 0.01);
      crackleGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      timer = setTimeout(schedule, 80 + Math.random() * 320);
    };
    schedule();
    return {
      gain,
      stop: () => { alive = false; src.stop(); crackleSrc.stop(); },
      cancel: () => { alive = false; if (timer) clearTimeout(timer); },
    };
  },

  wind(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.42; // 输出基线
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.7;
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'));
    src.connect(filter).connect(gain);
    // 风速起伏（频率调制）
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const depth = ctx.createGain();
    depth.gain.value = 0.16;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    return { gain, stop: () => { src.stop(); lfo.stop(); }, cancel: () => {} };
  },

  stream(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 0.42; // 输出基线
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 800;
    filter.Q.value = 0.9;
    const src = loopSource(ctx, makeNoiseBuffer(ctx, 'white'));
    src.connect(filter).connect(gain);
    // 水流波动（频率调制）
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.35;
    const depth = ctx.createGain();
    depth.gain.value = 0.08;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    return { gain, stop: () => { src.stop(); lfo.stop(); }, cancel: () => {} };
  },

  crickets(ctx) {
    const gain = ctx.createGain();
    const master = ctx.createGain();
    master.gain.value = 0.4; // 降低虫鸣强度
    master.connect(gain);
    // 周期性脉冲声，模拟虫鸣（频率下调更柔和）
    let timer = null;
    let alive = true;
    const schedule = () => {
      if (!alive) return;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const t = ctx.currentTime + i * 0.06 + Math.random() * 0.02;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 3400 + Math.random() * 500;
        const eg = ctx.createGain();
        eg.gain.setValueAtTime(0, t);
        eg.gain.linearRampToValueAtTime(0.3, t + 0.01);
        eg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(eg).connect(master);
        osc.start(t);
        osc.stop(t + 0.12);
      }
      timer = setTimeout(schedule, 260 + Math.random() * 420);
    };
    schedule();
    return {
      gain,
      stop: () => { master.disconnect(); },
      cancel: () => { alive = false; if (timer) clearTimeout(timer); },
    };
  },
};

/* —— 引擎单例管理 —— */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.active = new Map(); // id -> { gain, stop, cancel, base, stopping }
    this.master = null;
    this.masterVol = 0.65;
    this.volumes = {};
    this.listeners = new Set();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterVol;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  setVolume(id, v) {
    this.volumes[id] = v;
    const s = this.active.get(id);
    if (s && this.ctx) s.gain.gain.setTargetAtTime(v * s.base, this.ctx.currentTime, 0.08);
    this.emit();
  }

  setMaster(v) {
    this.masterVol = v;
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
    this.emit();
  }

  play(id) {
    if (this.active.has(id)) return;
    if (!this.ensure()) return;
    const fac = factories[id];
    if (!fac) return;
    const { gain, stop, cancel } = fac(this.ctx);
    const base = gain.gain.value || 0.5;
    const vol = this.volumes[id] ?? 0.5;
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(vol * base, this.ctx.currentTime + 1.2);
    gain.connect(this.master);
    this.active.set(id, { gain, stop, cancel, base, stopping: false });
    this.emit();
  }

  stop(id) {
    const s = this.active.get(id);
    if (!s || s.stopping) return;
    s.stopping = true;
    this.active.delete(id);
    s.cancel();
    if (this.ctx) {
      s.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      s.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
    setTimeout(() => {
      try { s.stop(); } catch { /* 已停止 */ }
      s.gain.disconnect();
    }, 600);
    this.emit();
  }

  toggle(id) {
    if (this.active.has(id)) this.stop(id);
    else this.play(id);
  }

  isPlaying(id) { return this.active.has(id); }

  stopAll() { [...this.active.keys()].forEach((k) => this.stop(k)); }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  emit() {
    const snap = this.snapshot();
    this.listeners.forEach((fn) => { try { fn(snap); } catch { /* 忽略订阅者异常 */ } });
  }

  snapshot() {
    return {
      playing: Object.fromEntries([...this.active.keys()].map((k) => [k, true])),
      volumes: { ...this.volumes },
      masterVol: this.masterVol,
    };
  }
}

export const engine = new SoundEngine();

/* —— React hook：把引擎状态桥接进组件 —— */
import { useEffect, useState } from 'react';

export function useSoundEngine() {
  const [snap, setSnap] = useState(() => engine.snapshot());

  useEffect(() => {
    return engine.subscribe(setSnap);
  }, []);

  const toggle = (id) => { engine.toggle(id); };
  const setVolume = (id, v) => { engine.setVolume(id, v); };
  const setMaster = (v) => { engine.setMaster(v); };
  const stopAll = () => { engine.stopAll(); };
  const ensure = () => engine.ensure();
  const play = (id) => { engine.play(id); };
  const stop = (id) => { engine.stop(id); };

  return {
    playing: snap.playing,
    volumes: snap.volumes,
    masterVol: snap.masterVol,
    toggle, setVolume, setMaster, stopAll, ensure, play, stop,
  };
}
