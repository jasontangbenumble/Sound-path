import { useEffect, useRef, useState } from 'react';
import { GlassCard, GlassSlider, GlassToggle, GlassButton, SectionTitle, useUploadedAudio } from '../components/ui';
import { useSoundEngine, SOUNDS } from '../audio/engine';
import { useApp } from '../store/AppContext';
import TiltCard from '../motion/TiltCard';

/* ============================================================
   音乐模块 — 环境音混音台 / 音景预设 / 本地音乐
   ============================================================ */

const PRESETS = [
  { id: 'focus', name: '深度专注', emoji: '🎯', desc: '白噪音打底，隔绝一切干扰', sounds: { whiteNoise: 0.55, pinkNoise: 0.25 } },
  { id: 'study', name: '自习室', emoji: '📖', desc: '轻雨与粉红噪音，像窗边自习', sounds: { rain: 0.5, pinkNoise: 0.3 } },
  { id: 'relax', name: '松弛时刻', emoji: '🌿', desc: '微风与溪流，思绪随之流动', sounds: { wind: 0.45, stream: 0.5 } },
  { id: 'ocean', name: '海边漫步', emoji: '🌊', desc: '海浪潮汐，放空大脑', sounds: { waves: 0.6 } },
  { id: 'campfire', name: '深夜篝火', emoji: '🔥', desc: '柴火噼啪，温暖的深夜', sounds: { fire: 0.55, crickets: 0.35 } },
  { id: 'sleep', name: '安眠雨夜', emoji: '🌧️', desc: '雨声与虫鸣，助你入睡', sounds: { rain: 0.5, crickets: 0.25 } },
];

function MusicMixer() {
  const { playing, toggle, setVolume, setMaster, masterVol, volumes } = useSoundEngine();
  const { state } = useApp();
  const isMember = state.plan !== 'free';

  return (
    <GlassCard>
      <SectionTitle icon="🎚️" tag="MUSIC · 音乐" title="环境音混音台"
        sub="自由叠加不同环境音，调制属于你的声音底色。会员可解锁全部 8 种。" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(268px, 1fr))', gap: 'var(--sp-4)' }}>
        {Object.values(SOUNDS).map((s) => {
          const on = !!playing[s.id];
          const locked = !s.free && !isMember;
          return (
            <div key={s.id} className="mixer-cell" data-on={on ? 'true' : 'false'} data-locked={locked ? 'true' : 'false'}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', marginBottom: 'var(--sp-2)' }}>
                <span className="mixer-emoji" aria-hidden="true">{s.emoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--fs-4)', fontWeight: 650, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                    {locked && <span className="mixer-lock">🔒 Plus</span>}
                  </div>
                  <div style={{ fontSize: 'var(--fs-2)', color: 'var(--text-3)', marginTop: 2 }}>{s.desc}</div>
                </div>
                {!locked && <GlassToggle checked={on} onChange={() => toggle(s.id)} label={s.name} />}
              </div>
              {locked ? (
                <div className="mixer-locked-hint">会员专属音景，升级 Plus 即可解锁</div>
              ) : (
                <GlassSlider
                  label="音量"
                  value={volumes[s.id] ?? s.default}
                  onChange={(v) => setVolume(s.id, v)}
                  hint={`${Math.round((volumes[s.id] ?? s.default) * 100)}%`}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mixer-master">
        <GlassSlider label="总音量" value={masterVol} onChange={setMaster} hint={`${Math.round(masterVol * 100)}%`} />
      </div>
    </GlassCard>
  );
}

function Presets() {
  const { playing, toggle, stopAll, setVolume } = useSoundEngine();
  const { state } = useApp();
  const isMember = state.plan !== 'free';

  const applyPreset = (sounds) => {
    stopAll();
    Object.entries(sounds).forEach(([id, vol]) => {
      const s = SOUNDS[id];
      if (!s.free && !isMember) return; // 未解锁的跳过
      setVolume(id, vol);
      toggle(id);
    });
  };

  return (
    <GlassCard>
      <SectionTitle icon="🎛️" tag="PRESET · 预设" title="一键音景预设"
        sub="点击即叠加一组平衡的环境音，适合不同场景。" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(196px, 1fr))', gap: 'var(--sp-3)' }}>
        {PRESETS.map((p, i) => {
          const active = Object.keys(p.sounds).every((id) => playing[id]);
          return (
            <TiltCard key={p.id} as="button" max={8} onClick={() => applyPreset(p.sounds)}
              className="preset-card fade-up" data-active={active ? 'true' : 'false'}
              style={{ animationDelay: `${i * 0.04}s` }}>
              <div className="preset-emoji" aria-hidden="true">{p.emoji}</div>
              <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-5)', fontWeight: 650 }}>{p.name}</div>
              <div style={{ marginTop: 'var(--sp-1)', fontSize: 'var(--fs-2)', color: 'var(--text-3)', lineHeight: 1.5 }}>{p.desc}</div>
              <div className="preset-state">{active ? '● 播放中' : '▷ 点击播放'}</div>
            </TiltCard>
          );
        })}
      </div>
    </GlassCard>
  );
}

function LocalMusic() {
  const { list, add, remove } = useUploadedAudio();
  const fileRef = useRef(null);
  const [current, setCurrent] = useState(null); // {name, url}
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const pick = (item) => {
    if (!item.url) return; // 失效条目（刷新后）不可播放
    if (current?.name === item.name && audioRef.current) {
      if (audioRef.current.paused) audioRef.current.play().catch(() => {});
      else audioRef.current.pause();
    } else {
      setCurrent(item);
      setProgress(0);
    }
  };

  useEffect(() => {
    if (current && audioRef.current) {
      audioRef.current.src = current.url;
      audioRef.current.play().catch(() => {});
    }
  }, [current]);

  // 离开模块时暂停播放，避免“幽灵播放”
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  return (
    <GlassCard>
      <SectionTitle icon="🎵" tag="LOCAL · 本地" title="本地音乐"
        sub="上传你自己的音乐文件，与上方环境音叠加播放（文件仅存于本地浏览器）。" />
      <input ref={fileRef} type="file" accept="audio/*" multiple hidden
        onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <GlassButton variant="glass" onClick={() => fileRef.current?.click()} style={{ marginBottom: 'var(--sp-4)' }}>
        ＋ 添加音乐文件
      </GlassButton>

      {list.length === 0 ? (
        <div className="empty-hint">还没有上传音乐，支持 mp3 / wav / m4a 等格式</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
          {list.map((item) => {
            const isCur = current?.name === item.name;
            const expired = !item.url;
            return (
              <div key={item.name} className="track-row" data-current={isCur ? 'true' : 'false'} data-expired={expired ? 'true' : 'false'}>
                <button className="track-play" onClick={() => pick(item)} disabled={expired}
                  aria-label={expired ? `${item.name} 已失效` : `播放 ${item.name}`}>
                  {expired ? '⚠' : (isCur && playing ? '❚❚' : '▶')}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--fs-4)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: 'var(--fs-2)', color: 'var(--text-3)', marginTop: 2 }}>
                    {expired ? '已失效 · 请重新上传' : (isCur ? '播放中…' : '本地文件')}
                  </div>
                  {!expired && (
                    <div className="track-progress">
                      {isCur && <div className="track-progress-fill" style={{ width: `${progress * 100}%` }} />}
                    </div>
                  )}
                </div>
                <button className="track-remove" aria-label={`移除 ${item.name}`}
                  onClick={() => { if (isCur) { audioRef.current?.pause(); setCurrent(null); } remove(item.name); }}>
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}

      <audio ref={audioRef}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setProgress(e.target.currentTime / (e.target.duration || 1))}
        onEnded={() => setPlaying(false)}
      />
    </GlassCard>
  );
}

export default function Music() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
      <Presets />
      <MusicMixer />
      <LocalMusic />
    </div>
  );
}
