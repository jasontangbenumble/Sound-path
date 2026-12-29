import { engine } from './engine';

/** 读取总音量调节后的实际波形。仅挂接一条分析支路，保留原有扬声器连接。 */
export function createHeroMeter() {
  let analyser = null;
  let samples = null;
  let level = 0;
  let lastTime = 0;
  let disposed = false;

  return {
    read() {
      // 引擎在用户首次播放时才创建 AudioContext。首页不负责创建或唤醒它。
      const { ctx, master } = engine;
      if (disposed || !master || ctx.state !== 'running') {
        level = 0;
        return 0;
      }
      if (!analyser) {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        samples = new Float32Array(analyser.fftSize);
        master.connect(analyser);
        lastTime = ctx.currentTime;
      }

      const now = ctx.currentTime;
      const dt = now - lastTime;
      if (dt <= 0) return level;
      lastTime = now;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / samples.length);
      // 低电平的雨声、海浪也能驱动光环。短起音、长释放，视觉衰减与屏幕刷新率无关。
      const target = rms / (rms + 0.012);
      const seconds = target > level ? 0.065 : 0.22;
      level += (target - level) * (1 - Math.exp(-dt / seconds));
      return level < 0.001 ? 0 : level;
    },

    dispose() {
      disposed = true;
      if (analyser) engine.master.disconnect(analyser);
      analyser = null;
      samples = null;
    },
  };
}
