export type LightingMood = 'afternoon' | 'rainy' | 'night'
export type SoundscapeMode = 'auto' | 'piano' | 'rain' | 'breeze'

/**
 * 拾光记忆馆 · 空间治愈音景引擎（纯 Web Audio API 程序化温润声学合成）
 * - 零外链依赖，100% 离线可靠，支持平滑淡入淡出与单张画作靠近时的智能压低闪避（Ducking）
 * - 三层声景通道：
 *   1) 舒缓毛毡钢琴氛围和弦（低通柔化正弦+三角波 + 立体声磁带混响延迟，灵感源自坂本龙一 / 萨蒂）
 *   2) 午后窗外细雨声（多频段立体声粉红噪声雕塑 + 轻柔雨滴敲窗微响）
 *   3) 温暖微风白噪音（慢速呼吸 LFO 调制的柔滑棕粉噪声，呼应纱帘轻拂）
 */
export class GallerySoundscapeEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private duckGain: GainNode | null = null

  private pianoBus: GainNode | null = null
  private rainBus: GainNode | null = null
  private breezeBus: GainNode | null = null

  private pianoTimer: number | null = null
  private dropletTimer: number | null = null

  private enabled = false
  private mode: SoundscapeMode = 'auto'
  private mood: LightingMood = 'afternoon'
  private volume = 0.55
  private chordIndex = 0

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (this.ctx) return this.ctx

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null

    const ctx = new AudioCtx()
    this.ctx = ctx

    // 主总控与空间音频闪避总线
    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)
    this.masterGain = master

    const duck = ctx.createGain()
    duck.gain.value = 1.0
    duck.connect(master)
    this.duckGain = duck

    // --- 通道 1: 舒缓毛毡钢琴氛围声学总线（含立体声柔化延迟混响） ---
    const pianoBus = ctx.createGain()
    pianoBus.gain.value = 0.0001
    const pianoToneFilter = ctx.createBiquadFilter()
    pianoToneFilter.type = 'lowpass'
    pianoToneFilter.frequency.value = 1450
    pianoToneFilter.Q.value = 0.7

    // 双声道轻微回声延迟营造安静艺术空间的温润混响
    const delayL = ctx.createDelay(1.5)
    delayL.delayTime.value = 0.37
    const delayR = ctx.createDelay(1.5)
    delayR.delayTime.value = 0.53
    const fbL = ctx.createGain()
    fbL.gain.value = 0.34
    const fbR = ctx.createGain()
    fbR.gain.value = 0.31
    const wetGain = ctx.createGain()
    wetGain.gain.value = 0.38

    pianoBus.connect(pianoToneFilter)
    pianoToneFilter.connect(duck)
    pianoToneFilter.connect(delayL)
    pianoToneFilter.connect(delayR)
    delayL.connect(fbL)
    fbL.connect(delayR)
    delayR.connect(fbR)
    fbR.connect(delayL)
    delayL.connect(wetGain)
    delayR.connect(wetGain)
    wetGain.connect(duck)
    this.pianoBus = pianoBus

    // 生成 4 秒循环立体声粉红噪声缓冲（雨声与暖风共用基底）
    const noiseBuffer = this.createPinkNoiseBuffer(ctx, 4)

    // --- 通道 2: 窗外柔和细雨声 ---
    const rainBus = ctx.createGain()
    rainBus.gain.value = 0.0001
    const rainSrc = ctx.createBufferSource()
    rainSrc.buffer = noiseBuffer
    rainSrc.loop = true

    const rainHP = ctx.createBiquadFilter()
    rainHP.type = 'highpass'
    rainHP.frequency.value = 420
    const rainLP = ctx.createBiquadFilter()
    rainLP.type = 'lowpass'
    rainLP.frequency.value = 2600
    const rainPeak = ctx.createBiquadFilter()
    rainPeak.type = 'peaking'
    rainPeak.frequency.value = 1250
    rainPeak.gain.value = 2.8

    rainSrc.connect(rainHP)
    rainHP.connect(rainLP)
    rainLP.connect(rainPeak)
    rainPeak.connect(rainBus)
    rainBus.connect(duck)
    rainSrc.start()
    this.rainBus = rainBus

    // --- 通道 3: 柔滑暖风白噪音（带 0.12Hz 慢呼吸起伏） ---
    const breezeBus = ctx.createGain()
    breezeBus.gain.value = 0.0001
    const breezeSrc = ctx.createBufferSource()
    breezeSrc.buffer = noiseBuffer
    breezeSrc.loop = true

    const breezeLP = ctx.createBiquadFilter()
    breezeLP.type = 'lowpass'
    breezeLP.frequency.value = 480
    breezeLP.Q.value = 0.9

    const breezeLfo = ctx.createOscillator()
    breezeLfo.type = 'sine'
    breezeLfo.frequency.value = 0.11
    const breezeLfoGain = ctx.createGain()
    breezeLfoGain.gain.value = 155
    breezeLfo.connect(breezeLfoGain)
    breezeLfoGain.connect(breezeLP.frequency)
    breezeLfo.start()

    breezeSrc.connect(breezeLP)
    breezeLP.connect(breezeBus)
    breezeBus.connect(duck)
    breezeSrc.start()
    this.breezeBus = breezeBus

    return ctx
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = ctx.sampleRate * seconds
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch)
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.969 * b2 + white * 0.153852
        b3 = 0.8665 * b3 + white * 0.3104856
        b4 = 0.55 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.016898
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.042
        b6 = white * 0.115926
      }
    }
    return buffer
  }

  private computeMixTargets(): { piano: number; rain: number; breeze: number } {
    if (this.mode === 'piano') return { piano: 0.72, rain: 0.0001, breeze: 0.09 }
    if (this.mode === 'rain') return { piano: 0.0001, rain: 0.68, breeze: 0.18 }
    if (this.mode === 'breeze') return { piano: 0.0001, rain: 0.0001, breeze: 0.58 }

    // auto 模式：智能随当前展厅时间光影氛围混音
    if (this.mood === 'rainy') {
      return { piano: 0.44, rain: 0.58, breeze: 0.15 }
    }
    if (this.mood === 'night') {
      return { piano: 0.62, rain: 0.0001, breeze: 0.12 }
    }
    // afternoon 午后暖阳：温柔毛毡钢琴 + 极轻微风白噪
    return { piano: 0.54, rain: 0.0001, breeze: 0.22 }
  }

  private applyGains(rampSec = 0.85): void {
    if (!this.ctx || !this.masterGain || !this.pianoBus || !this.rainBus || !this.breezeBus) return
    const now = this.ctx.currentTime
    const targetMaster = this.enabled ? Math.max(0.0001, this.volume * 0.9) : 0.0001
    const mix = this.computeMixTargets()

    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(targetMaster, now, rampSec * 0.35)

    this.pianoBus.gain.cancelScheduledValues(now)
    this.pianoBus.gain.setTargetAtTime(mix.piano, now, rampSec * 0.45)

    this.rainBus.gain.cancelScheduledValues(now)
    this.rainBus.gain.setTargetAtTime(mix.rain, now, rampSec * 0.45)

    this.breezeBus.gain.cancelScheduledValues(now)
    this.breezeBus.gain.setTargetAtTime(mix.breeze, now, rampSec * 0.45)
  }

  private startSchedulers(): void {
    this.stopSchedulers()

    // 温暖治愈的 Fmaj9 / Dm9 / Bbmaj7 / C9sus4 五声毛毡钢琴进行（Hz）
    const progressions: number[][] = [
      [174.61, 261.63, 329.63, 392.0, 440.0], // Fmaj9
      [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
      [116.54, 174.61, 220.0, 293.66, 349.23], // Bbmaj7
      [130.81, 196.0, 261.63, 293.66, 392.0], // Csus2
      [164.81, 246.94, 293.66, 392.0, 493.88], // Em7
      [174.61, 220.0, 261.63, 329.63, 523.25], // Fmaj7 airy
    ]

    const triggerPianoChord = () => {
      if (!this.enabled || !this.ctx || !this.pianoBus) return
      const mix = this.computeMixTargets()
      if (mix.piano < 0.05) return

      const now = this.ctx.currentTime
      const notes = progressions[this.chordIndex % progressions.length]
      this.chordIndex++

      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.pianoBus) return
        const start = now + idx * (0.28 + Math.random() * 0.14)
        const duration = 5.2 + Math.random() * 1.4

        const osc = this.ctx.createOscillator()
        const overtone = this.ctx.createOscillator()
        const noteGain = this.ctx.createGain()

        // 柔和毛毡钢琴音色：基频正弦 + 微弱二次暖三角泛音
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, start)
        overtone.type = 'triangle'
        overtone.frequency.setValueAtTime(freq * 2, start)

        const overtoneGain = this.ctx.createGain()
        overtoneGain.gain.setValueAtTime(0.09, start)
        overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + 1.6)

        const velocity = idx === 0 ? 0.11 : 0.075 * (0.85 + Math.random() * 0.3)
        noteGain.gain.setValueAtTime(0.0001, start)
        noteGain.gain.linearRampToValueAtTime(velocity, start + 0.09)
        noteGain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

        osc.connect(noteGain)
        overtone.connect(overtoneGain)
        overtoneGain.connect(noteGain)
        noteGain.connect(this.pianoBus)

        osc.start(start)
        overtone.start(start)
        osc.stop(start + duration + 0.1)
        overtone.stop(start + duration + 0.1)
      })
    }

    // 立即温柔起音一次，随后每 6.2 秒自然呼吸过渡下一组和弦
    triggerPianoChord()
    this.pianoTimer = window.setInterval(triggerPianoChord, 6200)

    // 雨天时偶发极轻柔的雨滴敲玻璃微响
    this.dropletTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.rainBus) return
      const mix = this.computeMixTargets()
      if (mix.rain < 0.1 || Math.random() > 0.45) return

      const now = this.ctx.currentTime
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      const baseFreq = 900 + Math.random() * 1100
      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseFreq, now)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.045)

      g.gain.setValueAtTime(0.0001, now)
      g.gain.linearRampToValueAtTime(0.014, now + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)

      osc.connect(g)
      g.connect(this.rainBus)
      osc.start(now)
      osc.stop(now + 0.09)
    }, 680)
  }

  private stopSchedulers(): void {
    if (this.pianoTimer !== null) {
      window.clearInterval(this.pianoTimer)
      this.pianoTimer = null
    }
    if (this.dropletTimer !== null) {
      window.clearInterval(this.dropletTimer)
      this.dropletTimer = null
    }
  }

  // 展厅卸载时同时关闭循环噪声、LFO、延时回路和定时器。
  public dispose(): void {
    this.stopSchedulers()
    this.enabled = false
    const ctx = this.ctx
    this.masterGain?.disconnect()
    this.ctx = null
    this.masterGain = this.duckGain = null
    this.pianoBus = this.rainBus = this.breezeBus = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
  }

  public sync(params: {
    enabled: boolean
    mode: SoundscapeMode
    mood: LightingMood
    volume: number
  }): void {
    const wasEnabled = this.enabled
    this.enabled = params.enabled
    this.mode = params.mode
    this.mood = params.mood
    this.volume = params.volume

    if (this.enabled) {
      const ctx = this.ensureContext()
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume()
      }
      if (!wasEnabled) {
        this.startSchedulers()
      }
      this.applyGains(0.85)
    } else {
      this.applyGains(0.4)
      this.stopSchedulers()
    }
  }

  /**
   * 当靠近绑定了专属语音/音乐的画作时，平滑压低背景环境音（duckFactor ∈ [0.25, 1.0]）
   */
  public setDucking(duckFactor: number): void {
    if (!this.ctx || !this.duckGain) return
    const clamped = Math.min(Math.max(duckFactor, 0.2), 1.0)
    this.duckGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.35)
  }
}
