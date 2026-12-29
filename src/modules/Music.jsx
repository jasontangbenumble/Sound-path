import { useEffect, useRef, useState } from 'react';
import {
  AudioLines, BookOpen, CloudRain, Droplets, FileAudio, Flame, Leaf, LockKeyhole, MoonStar, Pause,
  Play, Plus, Radio, SlidersHorizontal, Square, Target, Trash2, Volume2, Waves, Wind,
} from 'lucide-react';
import { useUploadedAudio } from '../components/ui';
import { SubpageBackdrop, WarmHeading, WarmSlider, WarmToggle } from '../components/ui/Warm';
import { SOUNDS, useSoundEngine } from '../audio/engine';
import { useApp } from '../store/AppContext';
import '../styles/music.css';

const PRESETS = [
  { name: '深度专注', Icon: Target, sounds: { whiteNoise: .55, pinkNoise: .25 } },
  { name: '自习室', Icon: BookOpen, sounds: { rain: .5, pinkNoise: .3 } },
  { name: '松弛时刻', Icon: Leaf, sounds: { wind: .45, stream: .5 } },
  { name: '海边漫步', Icon: Waves, sounds: { waves: .6 } },
  { name: '深夜篝火', Icon: Flame, sounds: { fire: .55, crickets: .35 } },
  { name: '安眠雨夜', Icon: CloudRain, sounds: { rain: .5, crickets: .25 } },
];
const ICONS = {
  whiteNoise: Radio, pinkNoise: AudioLines, rain: CloudRain, waves: Waves,
  fire: Flame, wind: Wind, stream: Droplets, crickets: MoonStar,
};
const percent = value => Math.round(value * 100) + '%';

function Presets({ sound, allowed }) {
  const { playing, volumes, stopAll, setVolume, play } = sound;
  const count = Object.keys(playing).length;
  return (
    <section>
      <WarmHeading eyebrow="SOUND PRESETS" title="一键音景预设"
        action={<button className="warm-btn" onClick={stopAll} disabled={!count}>
          <Square size={15} />停止全部{count > 0 && ' · ' + count}
        </button>} />
      <div className="warm-grid music-presets">
        {PRESETS.map(({ name, Icon, sounds }) => {
          const ids = Object.keys(sounds);
          const tracks = ids.filter(allowed);
          const locked = tracks.length === 0;
          const active = !locked && count === tracks.length &&
            tracks.every(id => playing[id] && volumes[id] === sounds[id]);
          function togglePreset() {
            stopAll();
            if (active) return;
            for (const id of tracks) {
              setVolume(id, sounds[id]);
              play(id);
            }
          }
          return (
            <button className="warm-card music-preset" key={name} aria-pressed={active}
              disabled={locked} onClick={togglePreset} title={locked ? 'Plus 会员音景' : active ? '停止音景' : '播放音景'}>
              <span className="warm-icon"><Icon size={22} /></span>
              <span className="music-name">{name}</span>
              <span className="music-layer">{(locked ? ids : tracks).map(id => SOUNDS[id].name).join(' · ')}</span>
              <span className="music-state">
                {locked ? <><LockKeyhole size={14} />Plus</> : active
                  ? <span className="music-wave" aria-label="播放中"><i /><i /><i /><i /><i /></span>
                  : <Play size={17} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function MusicMixer({ sound, allowed }) {
  const { playing, volumes, masterVol, setMaster, setVolume, toggle } = sound;
  return (
    <section>
      <WarmHeading eyebrow="SOUND MIXER" title="环境音混音台"
        action={<div className="music-master">
          <Volume2 size={18} />总音量
          <WarmSlider label="总音量" value={masterVol} onChange={setMaster} />
          <span>{percent(masterVol)}</span>
        </div>} />
      <div className="warm-grid music-tracks">
        {Object.values(SOUNDS).map(track => {
          const { id, name } = track;
          const Icon = ICONS[id];
          const locked = !allowed(id);
          const on = Boolean(playing[id]);
          const level = volumes[id] ?? (on ? .5 : track.default);
          function toggleTrack(checked) {
            if (checked && volumes[id] == null) setVolume(id, level);
            toggle(id);
          }
          return (
            <div key={id} className="warm-card music-track" data-active={on} title={track.desc}>
              <div>
                <Icon size={19} />
                <span>{name}</span>
                {locked && <LockKeyhole size={13} aria-label="Plus 专属" />}
                <WarmToggle label={name} checked={on} onChange={toggleTrack} disabled={locked && !on} />
              </div>
              <div>
                <WarmSlider label={name + '音量'} value={level} disabled={locked} onChange={v => setVolume(id, v)} />
                <span>{locked ? 'Plus' : percent(level)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LocalMusic() {
  const { list, add, remove } = useUploadedAudio();
  const fileRef = useRef(null);
  const audioRef = useRef(null);
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio.pause();
  }, []);

  function pick(item) {
    const audio = audioRef.current;
    if (current !== item) {
      audio.src = item.url;
      setCurrent(item);
      setProgress(0);
    } else if (!audio.paused) {
      audio.pause();
      return;
    }
    setError(false);
    audio.play().catch(reason => { if (reason.name !== 'AbortError') setError(true); });
  }

  return (
    <section>
      <WarmHeading eyebrow="LOCAL MUSIC" title="本地音乐"
        action={<button className="warm-btn warm-primary" onClick={() => fileRef.current.click()}>
          <Plus size={18} />添加音乐文件
        </button>} />
      <input ref={fileRef} type="file" accept="audio/*" multiple hidden
        onChange={e => { add(e.target.files); e.target.value = ''; }} />
      {!list.length && <p className="music-empty"><SlidersHorizontal size={17} />
        可与环境音叠加播放，文件仅在本机打开。</p>}
      {list.map((item, i) => {
        const selected = current === item;
        const active = selected && playing;
        const Icon = !item.url ? FileAudio : active ? Pause : Play;
        return (
          <div key={item.url || item.name + i} className="music-file">
            <button className="warm-icon-btn" disabled={!item.url} onClick={() => pick(item)}
              aria-label={(active ? '暂停 ' : '播放 ') + item.name}><Icon size={17} /></button>
            <div>
              <p>{item.name}</p>
              <small>{!item.url ? '请重新添加文件' : selected && error ? '无法播放此文件' :
                active ? '正在播放' : selected ? '已暂停' : '本地文件'}</small>
              {selected && <span style={{ width: progress * 100 + '%' }} />}
            </div>
            <button className="warm-icon-btn" aria-label={'移除 ' + item.name}
              onClick={() => {
                if (selected) { audioRef.current.pause(); setCurrent(null); }
                remove(item);
              }}><Trash2 size={17} /></button>
          </div>
        );
      })}
      <audio ref={audioRef} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={e => setProgress(e.target.currentTime / (e.target.duration || 1))} />
    </section>
  );
}

export default function Music() {
  const sound = useSoundEngine();
  const { state } = useApp();
  const allowed = id => SOUNDS[id].free || state.plan !== 'free';
  return (
    <SubpageBackdrop className="music-page">
      <Presets sound={sound} allowed={allowed} />
      <MusicMixer sound={sound} allowed={allowed} />
      <LocalMusic />
    </SubpageBackdrop>
  );
}
