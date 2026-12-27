import { useEffect, useRef, useState } from 'react';
import { GlassCard, GlassButton, GlassSlider, SectionTitle } from '../components/ui';
import { useSoundEngine, engine, SOUNDS } from '../audio/engine';
import Meditation from './Meditation';
import TiltCard from '../motion/TiltCard';

/* ============================================================
   运动模块 — 音乐适配运动 / 秒表 / 附近路线推荐
   健身 / 骑行 / 爬山 / 跑步，配节奏音景与节拍器
   ============================================================ */

const SPORTS = [
  {
    id: 'gym', name: '健身', emoji: '🏋️', color: '#ff7a9d',
    desc: '力量训练 / 高强度间歇', bpm: 128,
    tips: '节奏感强的节拍帮你数呼吸与组间间隔，白噪音隔离健身房的嘈杂。',
    sounds: { whiteNoise: 0.5, fire: 0.3 },
  },
  {
    id: 'cycling', name: '骑行', emoji: '🚴', color: '#4f7cff',
    desc: '公路 / 山地 / 通勤', bpm: 112,
    tips: '踏频稳定的节拍让你保持均匀输出，山风音景与户外融为一体。',
    sounds: { pinkNoise: 0.45, wind: 0.4 },
  },
  {
    id: 'hiking', name: '爬山', emoji: '🥾', color: '#34d399',
    desc: '徒步 / 登山 / 越野', bpm: 100,
    tips: '舒缓的溪流与自然音陪伴漫长爬升，节奏提示保持稳定步频。',
    sounds: { stream: 0.5, crickets: 0.3 },
  },
  {
    id: 'running', name: '跑步', emoji: '🏃', color: '#f5a623',
    desc: '慢跑 / 节奏跑 / 长距离', bpm: 158,
    tips: '稳定的节拍器对齐步频（180 步/分最佳），海浪声景陪你跑完每一公里。',
    sounds: { rain: 0.5, waves: 0.4 },
  },
];

/* —— 节拍器：Web Audio 合成节拍 —— */
function useMetronome(bpm, enabled) {
  const timerRef = useRef(null);
  const ctxRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    engine.ensure();
    ctxRef.current = engine.ctx;
    const interval = 60 / bpm * 1000;
    const playTick = (strong) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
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
    timerRef.current = setInterval(() => {
      beat++;
      playTick(beat % 4 === 0);
    }, interval);
    return () => clearInterval(timerRef.current);
  }, [bpm, enabled]);

  return null;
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
    <div style={{ textAlign: 'center' }}>
      <div className="stopwatch-digits">{fmt(ms)}</div>
      <div style={{ marginTop: 'var(--sp-4)', display: 'flex', gap: 'var(--sp-2)', justifyContent: 'center', flexWrap: 'wrap' }}>
        {!running ? (
          <GlassButton variant="solid" onClick={() => { baseRef.current = ms; setRunning(true); }}>▶ 开始</GlassButton>
        ) : (
          <GlassButton variant="glass" onClick={() => { baseRef.current = ms; setRunning(false); }}>❚❚ 暂停</GlassButton>
        )}
        {running && (
          <GlassButton variant="glass" onClick={() => setLaps((l) => [...l, ms])}>⏱ 记圈</GlassButton>
        )}
        <GlassButton variant="ghost" onClick={() => { setRunning(false); setMs(0); setLaps([]); }}>↺ 重置</GlassButton>
      </div>
      {laps.length > 0 && (
        <div className="lap-list">
          {laps.map((l, i) => (
            <div key={i} className="lap-row">
              <span style={{ color: 'var(--text-3)' }}>第 {i + 1} 圈</span>
              <span className="tabular">{fmt(l)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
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
          setRoutes(FEATURED_ROUTES);
          setStatus('fallback');
        }
      },
      () => setStatus('denied'),
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap', marginBottom: 'var(--sp-2)' }}>
        <GlassButton variant="solid" onClick={locate} disabled={status === 'locating'}>
          {status === 'locating' ? '定位中…' : '📍 定位我的位置'}
        </GlassButton>
        {status === 'denied' && <span className="route-status" data-tone="warn">定位被拒绝或不可用，以下为精选路线</span>}
        {status === 'fallback' && <span className="route-status" data-tone="muted">附近实时路线暂不可用，以下为精选路线</span>}
        {status === 'done' && <span className="route-status" data-tone="ok">已找到附近路线 ✓</span>}
      </div>
      {city && (
        <div style={{ fontSize: 'var(--fs-3)', color: 'var(--text-2)', margin: 'var(--sp-1) 0 var(--sp-3)' }}>
          当前位置：{city}
        </div>
      )}
      {status !== 'idle' && status !== 'locating' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--sp-3)' }}>
          {routes.map((r, i) => (
            <div key={`${r.name}${i}`} className="route-card fade-up" style={{ animationDelay: `${i * 0.05}s` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                <span style={{ fontSize: 18 }} aria-hidden="true">{r.type === 'cycling' ? '🚴' : r.type === 'hiking' ? '🥾' : '🏃'}</span>
                <span style={{ fontSize: 'var(--fs-4)', fontWeight: 650, flex: 1 }}>{r.name}</span>
              </div>
              <div style={{ marginTop: 'var(--sp-2)', display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                <span className="route-chip" data-kind="km">{r.km}</span>
                <span className="route-chip" data-kind="level">{r.level}</span>
              </div>
              <div style={{ marginTop: 'var(--sp-1)', fontSize: 'var(--fs-2)', color: 'var(--text-3)', lineHeight: 1.6 }}>{r.note}</div>
            </div>
          ))}
        </div>
      )}
      {status === 'idle' && (
        <div style={{ padding: 'var(--sp-3) 0', fontSize: 'var(--fs-3)', color: 'var(--text-3)', lineHeight: 1.8 }}>
          点击上方按钮授权定位，即可看到你附近的骑行、徒步与跑步路线。
          <br />（定位与路线数据来自 OpenStreetMap，仅用于展示；无法定位时会展示精选路线）
        </div>
      )}
    </div>
  );
}

/* —— 运动模块主界面 —— */
export default function Sport() {
  const { playing, toggle, setVolume, stopAll } = useSoundEngine();
  const [active, setActive] = useState(SPORTS[3].id); // 默认跑步
  const [bpm, setBpm] = useState(SPORTS[3].bpm);
  const [metroOn, setMetroOn] = useState(false);

  const sport = SPORTS.find((s) => s.id === active);

  const selectSport = (s) => {
    setActive(s.id);
    setBpm(s.bpm);
    setMetroOn(false);
    stopAll();
  };

  const playSoundscape = () => {
    stopAll();
    Object.entries(sport.sounds).forEach(([id, vol]) => {
      const meta = SOUNDS[id];
      if (!meta) return;
      if (!meta.free) { /* 付费音源同样可试听一次 */ }
      setVolume(id, vol);
      toggle(id);
    });
  };

  useMetronome(bpm, metroOn);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
      <GlassCard className="fade-up">
        <SectionTitle icon="🚴" tag="SPORT · 运动" title="运动 · 律动声途"
          sub="让音乐与节奏陪你运动：健身、骑行、爬山、跑步，各有专属音景与节拍。" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(196px, 1fr))', gap: 'var(--sp-3)' }}>
          {SPORTS.map((s, i) => (
            <TiltCard key={s.id} as="button" max={8} onClick={() => selectSport(s)}
              className="sport-card fade-up" data-active={active === s.id ? 'true' : 'false'}
              style={{ '--sport-color': s.color, animationDelay: `${i * 0.05}s` }}>
              <div className="sport-emoji" aria-hidden="true">{s.emoji}</div>
              <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-6)', fontWeight: 700 }}>{s.name}</div>
              <div style={{ marginTop: 3, fontSize: 'var(--fs-2)', color: 'var(--text-3)' }}>{s.desc}</div>
              <div className="sport-bpm">♪ {s.bpm} BPM</div>
            </TiltCard>
          ))}
        </div>

        {/* 当前运动详情 */}
        <div className="fade-up sport-detail" key={sport.id}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 26 }} aria-hidden="true">{sport.emoji}</span>
            <span style={{ fontSize: 'var(--fs-6)', fontWeight: 700 }}>{sport.name} · 专属音景</span>
            <span style={{ fontSize: 'var(--fs-3)', color: 'var(--text-3)', flex: 1, minWidth: 180 }}>
              {Object.entries(sport.sounds).map(([id]) => SOUNDS[id]?.name).join(' + ')}
            </span>
            <GlassButton variant="solid" onClick={playSoundscape}>
              {Object.keys(sport.sounds).some((id) => playing[id]) ? '🔊 音景播放中' : '▶ 播放推荐音景'}
            </GlassButton>
          </div>
          <p style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-3)', color: 'var(--text-2)', lineHeight: 1.8 }}>{sport.tips}</p>

          {/* 节拍器 */}
          <div className="metronome-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--fs-4)', fontWeight: 650 }}>🎵 节拍器</span>
              <div style={{ width: 240, flex: '1 1 200px', maxWidth: 280 }}>
                <GlassSlider label="BPM" value={bpm} min={60} max={200} step={1}
                  hint={`${bpm} BPM`} onChange={setBpm} />
              </div>
              <GlassButton variant={metroOn ? 'glass' : 'gold'} onClick={() => setMetroOn((v) => !v)}>
                {metroOn ? '❚❚ 停止节拍' : '▶ 开始节拍'}
              </GlassButton>
            </div>
          </div>
        </div>
      </GlassCard>

      <Meditation />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 'var(--sp-5)' }}>
        <GlassCard className="fade-up" style={{ animationDelay: '0.08s' }}>
          <SectionTitle icon="⏱️" tag="TIMER · 计时" title="运动计时" sub="记录每次训练的用时与圈数。" />
          <Stopwatch />
        </GlassCard>

        <GlassCard className="fade-up" style={{ animationDelay: '0.12s' }}>
          <SectionTitle icon="🗺️" tag="ROUTES · 路线" title="附近路线" sub="按你的位置推荐附近的骑行、徒步与跑步路线。" />
          <NearbyRoutes />
        </GlassCard>
      </div>
    </div>
  );
}
