import { useEffect, useState } from 'react';
import { GlassCard, GlassButton, SectionTitle } from '../components/ui';

/* ============================================================
   周期计划 — 学期 / 季度 / 周 / 自定义日期范围
   与每日目标分层：周期计划管大目标，每日目标管当天事项
   数据：localStorage 'sound-path-plans-v1'
   [{ id, title, type, start, end, items:[{id,text,done}] }]
   ============================================================ */

const STORE_KEY = 'sound-path-plans-v1';

export const PLAN_TYPES = {
  semester: { label: '学期', color: '#f5a623' },
  quarter:  { label: '季度', color: '#a78bfa' },
  week:     { label: '周计划', color: '#34d399' },
  custom:   { label: '自定义', color: '#4f7cff' },
};

function pad2(n) { return String(n).padStart(2, '0'); }
function keyOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/* —— 快捷日期范围 —— */
function thisWeekRange() {
  const now = new Date();
  const dow = (now.getDay() + 6) % 7; // 周一=0
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: keyOf(mon), end: keyOf(sun) };
}
function thisSemesterRange() {
  const now = new Date();
  const m = now.getMonth() + 1;
  if (m >= 2 && m <= 7) {
    // 春季学期：2月25日 - 7月10日
    return { start: `${now.getFullYear()}-02-25`, end: `${now.getFullYear()}-07-10` };
  }
  // 秋季学期：9月1日 - 次年1月15日
  return { start: `${now.getFullYear()}-09-01`, end: `${now.getFullYear() + 1}-01-15` };
}
function thisQuarterRange() {
  const now = new Date();
  const q = Math.floor(now.getMonth() / 3); // 0-3
  const start = new Date(now.getFullYear(), q * 3, 1);
  const end = new Date(now.getFullYear(), q * 3 + 3, 0);
  return { start: keyOf(start), end: keyOf(end) };
}

function loadPlans() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    if (Array.isArray(raw)) return raw;
  } catch { /* 忽略损坏数据 */ }
  return [];
}

/* —— 数据 hook（供周期卡片与每日日历共享） —— */
export function usePeriodPlans() {
  const [plans, setPlans] = useState(loadPlans);
  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(plans)); } catch { /* 忽略 */ }
  }, [plans]);

  const addPlan = (title, type, start, end) => {
    const v = title.trim();
    if (!v || !start || !end) return;
    if (parseKey(end) < parseKey(start)) return;
    setPlans((p) => [...p, {
      id: `p${Date.now()}`, title: v, type, start, end, items: [],
    }]);
  };
  const removePlan = (id) => setPlans((p) => p.filter((x) => x.id !== id));
  const addItem = (pid, text) => {
    const v = text.trim();
    if (!v) return;
    setPlans((p) => p.map((pl) => (pl.id === pid
      ? { ...pl, items: [...pl.items, { id: Date.now(), text: v, done: false }] } : pl)));
  };
  const toggleItem = (pid, id) => setPlans((p) => p.map((pl) => (pl.id === pid
    ? { ...pl, items: pl.items.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) } : pl)));
  const removeItem = (pid, id) => setPlans((p) => p.map((pl) => (pl.id === pid
    ? { ...pl, items: pl.items.filter((x) => x.id !== id) } : pl)));

  /* 选中日期属于哪些周期 */
  const plansOnDate = (key) => plans.filter((p) => key >= p.start && key <= p.end);

  return { plans, addPlan, removePlan, addItem, toggleItem, removeItem, plansOnDate };
}

/* —— 周期计划卡片 —— */
export function PeriodPlans() {
  const { plans, addPlan, removePlan, addItem, toggleItem, removeItem } = usePeriodPlans();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('semester');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [draft, setDraft] = useState(''); // 展开卡片的输入

  const applyQuick = (kind) => {
    const r = kind === 'week' ? thisWeekRange()
      : kind === 'semester' ? thisSemesterRange() : thisQuarterRange();
    setType(kind);
    setStart(r.start);
    setEnd(r.end);
  };

  const submit = () => {
    addPlan(title, type, start, end);
    setTitle(''); setShowForm(false);
  };

  return (
    <GlassCard className="fade-up" style={{ animationDelay: '0.04s' }}>
      <SectionTitle icon="🗓️" tag="PERIOD · 周期" title="周期计划"
        sub="学期、季度或任意日期的计划，再细化为每周、每日目标，层层落实。" />
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <GlassButton variant="solid" onClick={() => setShowForm((s) => !s)}>
          {showForm ? '收起' : '＋ 新建周期计划'}
        </GlassButton>
        {!showForm && (
          <>
            <GlassButton variant="glass" onClick={() => applyQuick('week')}>📅 本周</GlassButton>
            <GlassButton variant="glass" onClick={() => applyQuick('semester')}>🎓 本学期</GlassButton>
            <GlassButton variant="glass" onClick={() => applyQuick('quarter')}>📆 本季度</GlassButton>
          </>
        )}
      </div>

      {showForm && (
        <div className="fade-in" style={{
          padding: 16, borderRadius: 'var(--r-lg)', marginBottom: 16,
          background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
          display: 'flex', flexDirection: 'column', gap: 12,
        }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="计划名称，如：2026 秋季学期 / 期末冲刺周…"
              style={{ flex: 1, minWidth: 220, padding: '11px 16px', borderRadius: 12, fontSize: 14,
                background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                color: 'var(--text-1)' }} />
            <select value={type} onChange={(e) => setType(e.target.value)}
              style={{ padding: '11px 14px', borderRadius: 12, fontSize: 14,
                background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                color: 'var(--text-1)', cursor: 'pointer' }}>
              {Object.entries(PLAN_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: 13, color: 'var(--text-2)' }}>开始
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)}
                style={{ marginLeft: 8, padding: '9px 12px', borderRadius: 10, fontSize: 13.5,
                  background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                  color: 'var(--text-1)', colorScheme: 'dark' }} />
            </label>
            <label style={{ fontSize: 13, color: 'var(--text-2)' }}>结束
              <input type="date" value={end} onChange={(e) => setEnd(e.target.value)}
                style={{ marginLeft: 8, padding: '9px 12px', borderRadius: 10, fontSize: 13.5,
                  background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                  color: 'var(--text-1)', colorScheme: 'dark' }} />
            </label>
            <GlassButton variant="ghost" onClick={() => applyQuick(type)}>用当前{PLAN_TYPES[type].label}范围</GlassButton>
          </div>
          <div>
            <GlassButton variant="gold" onClick={submit} disabled={!title.trim() || !start || !end}>创建计划</GlassButton>
          </div>
        </div>
      )}

      {plans.length === 0 && !showForm ? (
        <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
          还没有周期计划。点击「本周 / 本学期 / 本季度」快速创建，或新建自定义日期范围 🌱
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {plans.map((p) => {
            const meta = PLAN_TYPES[p.type] || PLAN_TYPES.custom;
            const done = p.items.filter((x) => x.done).length;
            const pct = p.items.length ? done / p.items.length : 0;
            const isOpen = expanded === p.id;
            const rangeText = `${p.start.slice(5).replace('-', '/')} — ${p.end.slice(5).replace('-', '/')}`;
            return (
              <div key={p.id} style={{
                borderRadius: 'var(--r-lg)', overflow: 'hidden',
                border: '1px solid var(--glass-border)',
                background: 'var(--glass-bg-weak)',
              }}>
                <button onClick={() => setExpanded(isOpen ? null : p.id)} style={{
                  width: '100%', padding: '14px 18px', cursor: 'pointer', textAlign: 'left',
                  display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-1)',
                }}>
                  <span style={{
                    fontSize: 11, fontWeight: 700, color: '#fff', flexShrink: 0,
                    background: meta.color, padding: '4px 10px', borderRadius: 999,
                  }}>{meta.label}</span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 650 }}>{p.title}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                    {rangeText} · {p.items.length} 项
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--text-2)', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s ease' }}>›</span>
                </button>
                <div style={{ height: 4, background: 'rgba(120,140,180,0.2)' }}>
                  <div style={{ height: '100%', width: `${pct * 100}%`, background: meta.color, transition: 'width 0.4s ease' }} />
                </div>

                {isOpen && (
                  <div className="fade-in" style={{ padding: '4px 18px 16px' }}>
                    <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
                      <input value={draft} onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { addItem(p.id, draft); setDraft(''); } }}
                        placeholder={`添加「${p.title}」的目标…`}
                        style={{ flex: 1, padding: '10px 14px', borderRadius: 10, fontSize: 13.5,
                          background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                          color: 'var(--text-1)' }} />
                      <GlassButton size="sm" variant="solid"
                        onClick={() => { addItem(p.id, draft); setDraft(''); }}>添加</GlassButton>
                      <GlassButton size="sm" variant="ghost" onClick={() => removePlan(p.id)}>删除</GlassButton>
                    </div>
                    {p.items.length === 0 ? (
                      <div style={{ padding: '12px 0', fontSize: 12.5, color: 'var(--text-3)' }}>
                        还没有目标，写下这个大计划里的第一件事。
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {p.items.map((it) => (
                          <div key={it.id} style={{
                            display: 'flex', alignItems: 'center', gap: 12,
                            padding: '10px 12px', borderRadius: 12,
                            background: 'var(--glass-bg-weak)', border: '1px solid var(--glass-border)',
                            opacity: it.done ? 0.7 : 1,
                          }}>
                            <button onClick={() => toggleItem(p.id, it.id)} style={{
                              width: 24, height: 24, borderRadius: '50%', flexShrink: 0, cursor: 'pointer',
                              display: 'grid', placeItems: 'center', fontSize: 12,
                              background: it.done ? meta.color : 'transparent',
                              border: `2px solid ${it.done ? 'transparent' : 'rgba(120,140,180,0.5)'}`,
                              color: '#fff', transition: 'all 0.2s ease',
                            }}>{it.done && '✓'}</button>
                            <span style={{
                              flex: 1, fontSize: 14, lineHeight: 1.5,
                              textDecoration: it.done ? 'line-through' : 'none',
                              color: it.done ? 'var(--text-3)' : 'var(--text-1)',
                            }}>{it.text}</span>
                            <button onClick={() => removeItem(p.id, it.id)}
                              style={{ color: 'var(--text-3)', fontSize: 13, cursor: 'pointer', padding: 4 }}>✕</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
