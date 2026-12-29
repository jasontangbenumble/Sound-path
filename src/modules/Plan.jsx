import { useEffect, useState } from 'react';
import { GlassCard, GlassButton, GlassSlider, RingProgress, SectionTitle, useCountdown, playChime } from '../components/ui';
import { PeriodPlans, PLAN_TYPES, usePeriodPlans } from './PlanPlans';
import { recordFocusSession } from '../store/sceneFocus';

/* ============================================================
   计划模块 — 番茄钟 + 日历式目标规划
   ============================================================ */

const FOCUS_MIN = 25, BREAK_MIN = 5;

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function Pomodoro() {
  const [mode, setMode] = useState('focus'); // focus | break
  const [focusLen, setFocusLen] = useState(FOCUS_MIN * 60);
  const [cycles, setCycles] = useState(0);

  const { left, running, finished, start, pause, reset } = useCountdown(focusLen, {
    onComplete: () => {
      if (mode === 'focus') {
        recordFocusSession();
        setCycles((c) => c + 1);
        setMode('break');
      } else {
        setMode('focus');
        reset(focusLen);
      }
      playChime('done');
    },
  });

  // Let the completed focus interval stop before starting the break. React
  // batches a synchronous reset/start, leaving the cleared timer inactive.
  useEffect(() => {
    if (mode === 'break' && finished) {
      reset(BREAK_MIN * 60);
      start();
    }
  }, [mode, finished, reset, start]);

  const switchMode = (m) => {
    setMode(m);
    reset(m === 'focus' ? focusLen : BREAK_MIN * 60);
  };

  const progress = mode === 'focus'
    ? left / focusLen
    : left / (BREAK_MIN * 60);

  return (
    <GlassCard className="fade-up" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <SectionTitle icon="🍅" tag="FOCUS · 专注" title="番茄钟"
        sub="25 分钟专注 + 5 分钟休息，保持稳定节奏。" />

      {/* 模式切换：分段控件 */}
      <div className="segmented" role="tablist" aria-label="番茄钟模式">
        <button role="tab" aria-selected={mode === 'focus'}
          className="segmented-item" data-active={mode === 'focus' ? 'true' : 'false'}
          data-tone="focus" onClick={() => switchMode('focus')}>专注</button>
        <button role="tab" aria-selected={mode === 'break'}
          className="segmented-item" data-active={mode === 'break' ? 'true' : 'false'}
          data-tone="break" onClick={() => switchMode('break')}>休息</button>
      </div>

      <RingProgress size={196} stroke={12}
        progress={mode === 'focus' ? 1 - progress : progress}
        color={mode === 'focus' ? 'var(--accent)' : 'var(--mint)'}>
        <div className="timer-digits">{formatTime(left)}</div>
        <div style={{ fontSize: 'var(--fs-3)', color: 'var(--text-3)', marginTop: 6 }}>
          {mode === 'focus' ? (running ? '专注中…' : '准备开始') : running ? '休息中…' : '休息一下'}
        </div>
      </RingProgress>

      <div style={{ marginTop: 'var(--sp-6)', display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
        {!running ? (
          <GlassButton size="lg" variant="solid" onClick={start}>▶ {left === (mode === 'focus' ? focusLen : BREAK_MIN * 60) ? '开始' : '继续'}</GlassButton>
        ) : (
          <GlassButton size="lg" variant="glass" onClick={pause}>❚❚ 暂停</GlassButton>
        )}
        <GlassButton size="lg" variant="ghost" onClick={() => switchMode(mode)}>↺ 重置</GlassButton>
      </div>

      <div className="pomodoro-count">
        今日已完成 <b>{cycles}</b> 个番茄
      </div>

      <div style={{ marginTop: 'var(--sp-5)', width: 'min(340px, 100%)' }}>
        <GlassSlider label="专注时长" value={focusLen / 60}
          min={10} max={60} step={5}
          hint={`${focusLen / 60} 分钟`}
          onChange={(v) => { setFocusLen(v * 60); if (!running && mode === 'focus') reset(v * 60); }} />
      </div>
    </GlassCard>
  );
}

/* ============================================================
   日历式目标规划
   数据按日期存储于 localStorage：
   { 'YYYY-MM-DD': [{ id, text, done }] }
   支持回顾过去 / 管理今天 / 提前规划未来
   ============================================================ */

const STORE_KEY = 'sound-path-goals-v2';
const WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];

function pad2(n) { return String(n).padStart(2, '0'); }
function dateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/* 迁移旧版单日数据（sound-path-goals 数组）到按日期存储 */
function migrateOld() {
  try {
    const old = JSON.parse(localStorage.getItem('sound-path-goals') || '[]');
    if (Array.isArray(old) && old.length > 0) {
      return { [dateKey(new Date())]: old };
    }
  } catch { /* 忽略旧数据 */ }
  return {};
}

function loadGoals() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch { /* 忽略损坏数据 */ }
  return migrateOld();
}

function GoalsCalendar() {
  const [byDate, setByDate] = useState(loadGoals);
  const today = new Date();
  const [selected, setSelected] = useState(dateKey(today));
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() }); // 月历当前显示的月份
  const [text, setText] = useState('');
  const { plansOnDate } = usePeriodPlans();
  const relatedPlans = plansOnDate(selected);

  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(byDate)); } catch { /* 忽略 */ }
  }, [byDate]);

  // 跨天时自动把选中日期切到今天
  useEffect(() => {
    const t = setInterval(() => {
      const k = dateKey(new Date());
      setView({ y: new Date().getFullYear(), m: new Date().getMonth() });
      setSelected((s) => (s < k ? k : s));
    }, 30_000);
    return () => clearInterval(t);
  }, []);

  const goals = byDate[selected] || [];
  const doneCount = goals.filter((g) => g.done).length;
  const pct = goals.length ? doneCount / goals.length : 0;

  /* —— 日期判断 —— */
  const selDate = parseKey(selected);
  const diffDays = Math.round((selDate.setHours(0, 0, 0, 0) - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000);
  const isToday = diffDays === 0;
  const isPast = diffDays < 0;
  const isFuture = diffDays > 0;
  const dateLabel = isToday ? '今天' : isPast ? '过去' : '未来';
  const weekName = `星期${WEEK_CN[(selDate.getDay() + 6) % 7]}`;
  const title = isToday
    ? `今天 · ${selDate.getMonth() + 1}月${selDate.getDate()}日`
    : `${dateLabel} · ${selDate.getMonth() + 1}月${selDate.getDate()}日（${weekName}）`;

  /* —— 目标操作 —— */
  const add = () => {
    const v = text.trim();
    if (!v) return;
    setByDate((m) => ({
      ...m,
      [selected]: [...(m[selected] || []), { id: Date.now(), text: v, done: false }],
    }));
    setText('');
  };
  const toggleGoal = (id) => setByDate((m) => ({
    ...m,
    [selected]: (m[selected] || []).map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
  }));
  const removeGoal = (id) => setByDate((m) => ({
    ...m,
    [selected]: (m[selected] || []).filter((x) => x.id !== id),
  }));

  /* —— 月历数据 —— */
  const firstDay = new Date(view.y, view.m, 1);
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const lead = (firstDay.getDay() + 6) % 7; // 周一开头
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(view.y, view.m, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const shiftMonth = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  const hasGoals = (d) => !!byDate[dateKey(d)]?.length;

  return (
    <GlassCard className="fade-up" style={{ animationDelay: '0.08s' }}>
      <SectionTitle icon="📅" tag="PLAN · 计划" title="目标日历"
        sub="回顾过去的完成，管理今天，也可以提前规划未来的日子。" />

      <div className="plan-calendar-row">
        {/* —— 月历 —— */}
        <div className="plan-calendar-col">
          <div className="calendar-head">
            <button className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="上一个月">‹</button>
            <span style={{ fontSize: 'var(--fs-5)', fontWeight: 650 }}>
              {view.y} 年 {view.m + 1} 月
            </span>
            <button className="icon-btn" onClick={() => shiftMonth(1)} aria-label="下一个月">›</button>
          </div>
          <div className="calendar-grid">
            {WEEK_CN.map((w) => (
              <div key={w} className="calendar-week">{w}</div>
            ))}
          </div>
          <div className="calendar-grid">
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const k = dateKey(d);
              const isSel = k === selected;
              const isTod = k === dateKey(today);
              const has = hasGoals(d);
              return (
                <button key={k} onClick={() => setSelected(k)}
                  className="calendar-day"
                  data-selected={isSel ? 'true' : 'false'}
                  data-today={isTod ? 'true' : 'false'}
                  data-muted={d.getMonth() !== view.m ? 'true' : 'false'}
                  aria-label={`${d.getMonth() + 1}月${d.getDate()}日${has ? '（有计划）' : ''}`}
                  aria-pressed={isSel}>
                  {d.getDate()}
                  {has && <span className="calendar-dot" />}
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 'var(--sp-3)', display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', fontSize: 'var(--fs-2)', color: 'var(--text-3)', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span className="legend-dot" data-kind="plan" /> 有计划</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span className="legend-dot" data-kind="today" /> 今天</span>
          </div>
        </div>

        {/* —— 选中日期的目标 —— */}
        <div className="plan-goals-col">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div>
              {relatedPlans.length > 0 && (
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  {relatedPlans.map((p) => (
                    <span key={p.id} style={{
                      fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 999,
                      background: `${(PLAN_TYPES[p.type] || PLAN_TYPES.custom).color}26`,
                      color: (PLAN_TYPES[p.type] || PLAN_TYPES.custom).color,
                      border: `1px solid ${(PLAN_TYPES[p.type] || PLAN_TYPES.custom).color}55`,
                    }}>🗓 {p.title}</span>
                  ))}
                </div>
              )}
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: relatedPlans.length ? 4 : 2 }}>
                {isFuture ? '提前规划，让未来更从容' : isPast ? '回看这一天，见证自己的坚持' : '写下今天想完成的事，完成一个，勾选一个'}
              </div>
            </div>
            {!isToday && (
              <GlassButton size="sm" variant="glass" onClick={() => { setSelected(dateKey(today)); setView({ y: today.getFullYear(), m: today.getMonth() }); }}>
                ↺ 回到今天
              </GlassButton>
            )}
          </div>

          <div style={{ display: 'flex', gap: 'var(--sp-3)', marginBottom: 'var(--sp-4)' }}>
            <input
              className="goal-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              aria-label="新增计划内容"
              placeholder={isFuture ? `规划 ${selDate.getMonth() + 1}月${selDate.getDate()}日的计划…` : isPast ? `补充 ${selDate.getMonth() + 1}月${selDate.getDate()}日的记录…` : '输入今天的计划，如：完成项目文档…'}
            />
            <GlassButton variant="solid" onClick={add}>添加</GlassButton>
          </div>

          {goals.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', marginBottom: 'var(--sp-4)' }}>
              <div className="goal-progress">
                <div className="goal-progress-fill" style={{ width: `${pct * 100}%` }} />
              </div>
              <span style={{ fontSize: 'var(--fs-3)', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>
                {doneCount} / {goals.length} 已完成
              </span>
            </div>
          )}

          {goals.length === 0 ? (
            <div className="empty-hint">
              {isToday ? '今天还没有计划，写下第一件小事吧 ✨' : `${dateLabel}这一天还没有安排`}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
              {goals.map((g, i) => (
                <div key={g.id} className="goal-row fade-up" data-done={g.done ? 'true' : 'false'}
                  style={{ animationDelay: `${i * 0.04}s` }}>
                  <button className="goal-check" onClick={() => toggleGoal(g.id)}
                    role="checkbox" aria-checked={g.done} aria-label={`${g.done ? '取消完成' : '标记完成'}：${g.text}`}>
                    {g.done && '✓'}
                  </button>
                  <span className="goal-text">{g.text}</span>
                  <button className="goal-remove" aria-label={`删除：${g.text}`} onClick={() => removeGoal(g.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  );
}

export default function Plan() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <Pomodoro />
      <PeriodPlans />
      <GoalsCalendar />
    </div>
  );
}
