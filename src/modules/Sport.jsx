import { useEffect, useRef, useState } from 'react';
import {
  Activity, Bike, Check, Dumbbell, Flag, Footprints, Headphones, MapPin,
  Mountain, Navigation, Pause, Play, RotateCcw, Square,
} from 'lucide-react';
import { SubpageBackdrop, WarmHeading, WarmSlider } from '../components/ui/Warm';
import { useSoundEngine, engine, SOUNDS } from '../audio/engine';
import Meditation from './Meditation';
import '../styles/sport.css';

const SPORTS = [
  {
    id: 'gym', name: '健身', Icon: Dumbbell, bpm: 128,
    desc: '力量训练与间歇练习',
    tips: '听着篝火的轻响，跟随节拍拍数，留意每组动作之间的呼吸。',
    sounds: { whiteNoise: 0.5, fire: 0.3 },
  },
  {
    id: 'cycling', name: '骑行', Icon: Bike, bpm: 112,
    desc: '公路、山地与通勤',
    tips: '把轻柔的风声带进骑行，找一个能让双脚平稳交替的节奏。',
    sounds: { pinkNoise: 0.45, wind: 0.4 },
  },
  {
    id: 'hiking', name: '爬山', Icon: Mountain, bpm: 100,
    desc: '徒步、登山与越野',
    tips: '听溪流与虫鸣，在缓缓的节拍中找到适合自己的上坡步幅。',
    sounds: { stream: 0.5, crickets: 0.3 },
  },
  {
    id: 'running', name: '跑步', Icon: Footprints, bpm: 158,
    desc: '慢跑与长距离训练',
    tips: '让脚步落在节拍上，听雨声和海浪交叠，陪你跑过每一公里。',
    sounds: { rain: 0.5, waves: 0.4 },
  },
];

/* —— 节拍器：Web Audio 合成节拍 —— */
function useMetronome(bpm, enabled) {
  useEffect(() => {
    if (!enabled || !engine.ensure()) return;
    const ctx = engine.ctx;
    const interval = 60 / bpm * 1000;
    const playTick = (strong) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = strong ? 880 : 660;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(strong ? 0.3 : 0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    };
    let beat = 0;
    playTick(true);
    const intervalId = setInterval(() => {
      beat++;
      playTick(beat % 4 === 0);
    }, interval);
    return () => clearInterval(intervalId);
  }, [bpm, enabled]);
}

/* —— 运动秒表 —— */
function Stopwatch() {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState([]);
  const baseRef = useRef(0);
  const startRef = useRef(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!running) return;
    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setMs(baseRef.current + (Date.now() - startRef.current));
    }, 100);
    return () => clearInterval(timerRef.current);
  }, [running]);

  const fmt = (v) => {
    const m = Math.floor(v / 60000);
    const s = Math.floor((v % 60000) / 1000);
    const d = Math.floor((v % 1000) / 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
  };

  return (
    <section className="sport-tool">
      <WarmHeading eyebrow="STOPWATCH" title="运动计时" />
      <div className="warm-card sport-watch">
        <time className="sport-time" role="timer">{fmt(ms)}</time>
        <div className="sport-actions">
          <button className={running ? 'warm-btn' : 'warm-btn warm-primary'}
            onClick={() => { baseRef.current = ms; setRunning(!running); }}>
            {running ? <><Pause size={16} />暂停</> : <><Play size={16} />{ms ? '继续' : '开始'}</>}
          </button>
          {running && (
            <button className="warm-btn" onClick={() => setLaps((l) => [...l, ms])}>
              <Flag size={16} />记圈
            </button>
          )}
          <button className="warm-btn warm-icon-btn" aria-label="重置秒表" title="重置秒表"
            onClick={() => { setRunning(false); setMs(0); setLaps([]); }}>
            <RotateCcw size={16} />
          </button>
        </div>
        {laps.length > 0 && (
          <ol className="sport-laps" aria-label="记圈时间">
            {laps.map((l, i) => (
              <li key={i}>第 {i + 1} 圈<time>{fmt(l)}</time></li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/* —— 附近路线：定位 + 城市识别 + OSM 附近绿道查询（回退精选） —— */
const FEATURED_ROUTES = [
  { name: '城市滨江骑行道', type: 'cycling', km: '12 km', level: '入门', note: '沿江平缓，风景开阔' },
  { name: '湖畔环线', type: 'cycling', km: '18 km', level: '进阶', note: '绕湖一周，适合周末长骑' },
  { name: '森林公园徒步环线', type: 'hiking', km: '8 km', level: '入门', note: '林荫步道，负氧离子充足' },
  { name: '河滨慢跑道', type: 'running', km: '5 km', level: '入门', note: '塑胶步道，夜间照明良好' },
  { name: '山脊登顶路线', type: 'hiking', km: '10 km', level: '挑战', note: '爬升约 800m，需备足饮水' },
  { name: '校园周边晨跑圈', type: 'running', km: '3 km', level: '入门', note: '绕校园一圈，轻松热身' },
];

function NearbyRoutes() {
  const [status, setStatus] = useState('idle'); // idle | locating | done | denied | fallback
  const [city, setCity] = useState('');
  const [routes, setRoutes] = useState([]);

  const locate = () => {
    setStatus('locating');
    setRoutes([]);
    setCity('');
    if (!navigator.geolocation) {
      setStatus('denied');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        // 1) 城市识别（Nominatim 反向地理编码）
        try {
          const ctl = new AbortController();
          const t1 = setTimeout(() => ctl.abort(), 8000);
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=zh`,
            { signal: ctl.signal }
          );
          clearTimeout(t1);
          const data = await r.json();
          const addr = data.address || {};
          setCity([addr.city || addr.town || addr.county || addr.state, addr.district].filter(Boolean).join(' · '));
        } catch { setCity(`(${latitude.toFixed(3)}, ${longitude.toFixed(3)})`); }

        // 2) 附近路线（Overpass 查询附近步道/绿道）
        try {
          const ctl2 = new AbortController();
          const t2 = setTimeout(() => ctl2.abort(), 9000);
          const q = `[out:json][timeout:8];(way["highway"~"^(path|footway|cycleway|track)$"]["name"](around:5000,${latitude},${longitude});way["leisure"~"park|track"](around:5000,${latitude},${longitude}););out tags 60;`;
          const res = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST', body: `data=${encodeURIComponent(q)}`, signal: ctl2.signal,
          });
          clearTimeout(t2);
          const data = await res.json();
          const found = (data.elements || [])
            .filter((e) => e.tags && e.tags.name)
            .slice(0, 6)
            .map((e) => ({
              name: e.tags.name,
              type: e.tags.leisure === 'park' ? 'hiking' : /cycle/.test(e.tags.highway || '') ? 'cycling' : 'running',
              km: '附近', level: '实时', note: `${e.tags.highway || e.tags.leisure} · ${e.tags.surface || '路况未知'}`,
            }));
          if (found.length) {
            setRoutes(found);
            setStatus('done');
          } else {
            throw new Error('empty');
          }
        } catch {
          setStatus('fallback');
        }
      },
      () => setStatus('denied'),
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  const showExamples = status === 'denied' || status === 'fallback';
  return (
    <section className="sport-tool">
      <WarmHeading eyebrow="NEARBY ROUTES" title="附近路线" />
      <div className="warm-card sport-routes">
        <MapPin size={24} />
        <p role="status">
          {status === 'idle' && '允许定位后，通过 OpenStreetMap 查找附近的骑行、徒步和跑步路线。'}
          {status === 'locating' && '正在查找附近路线…'}
          {status === 'denied' && '暂时无法定位，以下为示例路线。'}
          {status === 'fallback' && '附近实时路线暂不可用，以下为示例路线。'}
          {status === 'done' && '已找到附近路线'}
          {city && <span>{city}</span>}
        </p>
        <button className="warm-btn" onClick={locate} disabled={status === 'locating'}>
          <Navigation size={16} />{status === 'locating' ? '定位中…' : '定位我的位置'}
        </button>
        {(showExamples || routes.length > 0) && (
          <ul className="sport-route-list">
            {(showExamples ? FEATURED_ROUTES : routes).map((r, i) => {
              const Icon = SPORTS.find(s => s.id === r.type).Icon;
              return (
                <li key={i}>
                  <div><Icon size={17} />{r.name}</div>
                  <span>{r.km} · {r.level} · {r.note}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function RhythmConsole({ sport, bpm, setBpm, metroOn, setMetroOn }) {
  const { playing, play, setVolume, stopAll } = useSoundEngine();
  const sources = Object.keys(sport.sounds);
  const listening = sources.every(id => playing[id]) && sources.length === Object.keys(playing).length;

  function toggleSoundscape() {
    stopAll();
    if (listening) return;
    // Sport recommendations include previews of all their original tracks.
    for (const [id, volume] of Object.entries(sport.sounds)) {
      setVolume(id, volume);
      play(id);
    }
  }

  useMetronome(bpm, metroOn);

  return (
    <div className="warm-card sport-console">
      <div className="sport-listening">
        <h3><Headphones size={20} />{sport.name}音景</h3>
        <p className="sport-sources">{sources.map(id => SOUNDS[id].name).join(' · ')}</p>
        <p className="sport-tip">{sport.tips}</p>
        <button className={listening ? 'warm-btn' : 'warm-btn warm-primary'}
          aria-pressed={listening} onClick={toggleSoundscape}>
          {listening ? <><Square size={16} />停止音景</> : <><Play size={16} />播放推荐音景</>}
        </button>
      </div>
      <div className="sport-meter">
        <div className="sport-pace">
          <h3><Activity size={20} />节拍器</h3>
          <output>
            <span className="sport-beat" key={bpm + '-' + metroOn} data-on={metroOn}
              style={{ animationDuration: 60 / bpm + 's' }} aria-hidden="true" />
            {bpm}<small>BPM</small>
          </output>
        </div>
        <div className="sport-scale">
          <WarmSlider label="节拍速度 BPM" min={60} max={200} step={1} value={bpm} onChange={setBpm} />
          <div aria-hidden="true">
            <span>60</span><span>95</span><span>130</span><span>165</span><span>200</span>
          </div>
        </div>
        <button className="warm-btn" aria-pressed={metroOn} onClick={() => setMetroOn(!metroOn)}>
          {metroOn ? <><Pause size={16} />停止节拍</> : <><Play size={16} />开始节拍</>}
        </button>
      </div>
    </div>
  );
}

export default function Sport() {
  const [sport, setSport] = useState(SPORTS[3]);
  const [bpm, setBpm] = useState(sport.bpm);
  const [metroOn, setMetroOn] = useState(false);

  function selectSport(next) {
    setSport(next);
    setBpm(next.bpm);
    setMetroOn(false);
    engine.stopAll();
  }

  return (
    <SubpageBackdrop className="sport-page">
      <section>
        <WarmHeading eyebrow="RHYTHM & SPORT" title="运动 · 律动声途" />
        <div className="warm-grid sport-modes" role="group" aria-label="运动模式">
          {SPORTS.map(({ id, name, Icon, desc, bpm: pace }, i) => (
            <button key={id} className="warm-card sport-mode" aria-pressed={sport.id === id}
              onClick={() => selectSport(SPORTS[i])}>
              <span className="warm-icon"><Icon size={22} /></span>
              <strong>{name}</strong>
              <span className="sport-mode-pace">{pace} BPM</span>
              <span className="sport-mode-note">{desc}</span>
              {sport.id === id && <Check className="sport-check" size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
        <RhythmConsole sport={sport} bpm={bpm} setBpm={setBpm} metroOn={metroOn} setMetroOn={setMetroOn} />
      </section>
      <Meditation onStart={() => setMetroOn(false)} />
      <div className="sport-tools">
        <Stopwatch />
        <NearbyRoutes />
      </div>
    </SubpageBackdrop>
  );
}
