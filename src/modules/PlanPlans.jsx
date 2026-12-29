import { useEffect, useState } from 'react';
import {
  CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck,
  ListChecks, Plus, RotateCcw, Trash2, X,
} from 'lucide-react';
import { WarmHeading } from '../components/ui/Warm';

/* ============================================================
   周期计划 — 学期 / 季度 / 周 / 自定义日期范围
   与每日目标分层：周期计划管大目标，每日目标管当天事项
   数据：localStorage 'sound-path-plans-v1'
   [{ id, title, type, start, end, items:[{id,text,done}] }]
   ============================================================ */

const STORE_KEY = 'sound-path-plans-v1';

const PLAN_TYPES = {
  week: { label: '周计划', quick: '本周', range: thisWeekRange },
  semester: { label: '学期', quick: '本学期', range: thisSemesterRange },
  quarter: { label: '季度', quick: '本季度', range: thisQuarterRange },
  custom: { label: '自定义' },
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
  const year = m === 1 ? now.getFullYear() - 1 : now.getFullYear();
  return { start: `${year}-09-01`, end: `${year + 1}-01-15` };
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
function usePeriodPlans() {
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

// The same editor handles daily goals and tasks inside a period.
function Tasks({ items, add, toggle, remove, label, placeholder }) {
  const [draft, setDraft] = useState('');
  function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    add(draft.trim());
    setDraft('');
  }
  return (
    <div className="plan-tasks">
      <form className="plan-row" onSubmit={submit}>
        <input className="plan-input" aria-label={label} placeholder={placeholder}
          value={draft} onChange={e => setDraft(e.target.value)} />
        <button type="submit" className="warm-btn warm-primary" disabled={!draft.trim()}>添加</button>
      </form>
      {!items.length && <p className="plan-empty"><ListChecks size={20} />写下想完成的第一件小事吧</p>}
      {items.map(item => (
        <div key={item.id} className="plan-task">
          <button role="checkbox" aria-checked={item.done} onClick={() => toggle(item.id)}>
            {item.done ? <CircleCheck size={20} /> : <Circle size={20} />}
            <span>{item.text}</span>
          </button>
          <button aria-label={'删除目标 ' + item.text} onClick={() => remove(item.id)}><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}

function TaskProgress({ items }) {
  const done = items.filter(item => item.done).length;
  return (
    <div className="plan-row plan-progress">
      <div aria-hidden="true"><span style={{ width: (items.length ? done / items.length : 0) * 100 + '%' }} /></div>
      <span>已完成 {done} / {items.length}</span>
    </div>
  );
}

function PlanForm({ initialType, create }) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState(initialType);
  const [dates, setDates] = useState(PLAN_TYPES[initialType].range);
  const { start, end } = dates;
  const invalid = Boolean(start && end && end < start);

  function chooseType(next) {
    setType(next);
    if (PLAN_TYPES[next].range) setDates(PLAN_TYPES[next].range());
  }

  return (
    <form className="warm-card plan-form" onSubmit={e => {
      e.preventDefault();
      if (!invalid && title.trim() && start && end) create(title, type, start, end);
    }}>
      <div className="plan-chips" role="group" aria-label="计划类型">
        {Object.entries(PLAN_TYPES).map(([id, meta]) => (
          <button type="button" className="warm-btn" key={id}
            aria-pressed={type === id} onClick={() => chooseType(id)}>{meta.quick || meta.label}</button>
        ))}
      </div>
      <div className="plan-fields">
        <label>计划名称
          <input className="plan-input" value={title} required placeholder="例如，读完一本书"
            onChange={e => setTitle(e.target.value)} />
        </label>
        <label>开始日期
          <input className="plan-input" type="date" value={start} required
            onChange={e => setDates({ ...dates, start: e.target.value })} />
        </label>
        <label>结束日期
          <input className="plan-input" type="date" value={end} min={start} required
            onChange={e => setDates({ ...dates, end: e.target.value })} />
        </label>
        <button type="submit" className="warm-btn warm-primary"
          disabled={invalid || !title.trim() || !start || !end}>创建计划</button>
      </div>
      {invalid && <p role="alert">结束日期不能早于开始日期</p>}
    </form>
  );
}

export function PeriodPlans() {
  const { plans, addPlan, removePlan, addItem, toggleItem, removeItem, plansOnDate } = usePeriodPlans();
  const [filter, setFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const range = PLAN_TYPES[filter]?.range?.();
  const visible = range ? plans.filter(p => p.start <= range.end && p.end >= range.start) : plans;

  function create(title, type, start, end) {
    addPlan(title, type, start, end);
    setShowForm(false);
    if (range && (start > range.end || end < range.start)) setFilter('all');
  }

  return (
    <>
      <section aria-label="周期计划">
        <WarmHeading eyebrow="PERIOD PLAN" title="周期计划"
          action={<button className={showForm ? 'warm-btn' : 'warm-btn warm-primary'}
            aria-expanded={showForm} onClick={() => setShowForm(!showForm)}>
            {showForm ? <><X size={17} />取消</> : <><Plus size={17} />新建周期计划</>}
          </button>} />
        {showForm ? <PlanForm initialType={filter === 'all' ? 'week' : filter} create={create} /> :
          <div className="plan-chips" role="group" aria-label="筛选周期计划">
            {['all', 'week', 'semester', 'quarter'].map(id => (
              <button className="warm-btn" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {id === 'all' ? '全部' : PLAN_TYPES[id].quick}
              </button>
            ))}
          </div>}
        {!visible.length && !showForm && (
          <p className="warm-card plan-empty"><CalendarRange size={22} />
            {filter === 'all' ? '还没有周期计划' : PLAN_TYPES[filter].quick + '没有安排'}
          </p>
        )}
        {visible.map(p => {
          const isOpen = expanded === p.id;
          return (
            <article className="warm-card plan-period" key={p.id}>
              <button className="plan-row plan-summary" onClick={() => setExpanded(isOpen ? null : p.id)}
                aria-expanded={isOpen}>
                <span className="warm-badge">{(PLAN_TYPES[p.type] || PLAN_TYPES.custom).label}</span>
                <span className="plan-details">{p.title}<small>{p.start} — {p.end}</small></span>
                <ChevronDown size={19} />
              </button>
              <TaskProgress items={p.items} />
              {isOpen && <>
                <Tasks items={p.items} add={text => addItem(p.id, text)}
                  toggle={id => toggleItem(p.id, id)} remove={id => removeItem(p.id, id)}
                  label="新增周期目标" placeholder="添加一项目标" />
                <button className="warm-btn plan-remove" onClick={() => removePlan(p.id)}>
                  <Trash2 size={15} />删除计划
                </button>
              </>}
            </article>
          );
        })}
      </section>
      <GoalsCalendar plansOnDate={plansOnDate} />
    </>
  );
}

const GOAL_KEY = 'sound-path-goals-v2';
const WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];

/* 迁移旧版单日数据（sound-path-goals 数组）到按日期存储 */
function migrateOld() {
  try {
    const old = JSON.parse(localStorage.getItem('sound-path-goals') || '[]');
    if (Array.isArray(old) && old.length > 0) {
      return { [keyOf(new Date())]: old };
    }
  } catch { /* 忽略旧数据 */ }
  return {};
}

function loadGoals() {
  try {
    const raw = JSON.parse(localStorage.getItem(GOAL_KEY));
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch { /* 忽略损坏数据 */ }
  return migrateOld();
}

function GoalsCalendar({ plansOnDate }) {
  const [byDate, setByDate] = useState(loadGoals);
  // Follow the app clock over midnight unless the user is browsing another date.
  const [dateOverride, setDateOverride] = useState(null);
  const [monthOverride, setMonthOverride] = useState(null);
  const today = new Date();
  const todayKey = keyOf(today);
  const selected = dateOverride ?? todayKey;
  const view = monthOverride ?? { y: today.getFullYear(), m: today.getMonth() };
  const relatedPlans = plansOnDate(selected);

  useEffect(() => {
    try { localStorage.setItem(GOAL_KEY, JSON.stringify(byDate)); } catch { /* 忽略 */ }
  }, [byDate]);

  const goals = byDate[selected] || [];

  /* —— 目标操作 —— */
  const add = (text) => {
    const v = text.trim();
    if (!v) return;
    setByDate((m) => ({
      ...m,
      [selected]: [...(m[selected] || []), { id: Date.now(), text: v, done: false }],
    }));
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
    setMonthOverride({ y: d.getFullYear(), m: d.getMonth() });
  };

  const isToday = selected === todayKey;
  const sel = parseKey(selected);
  const week = WEEK_CN[(sel.getDay() + 6) % 7];
  const returnToday = () => {
    setDateOverride(null);
    setMonthOverride(null);
  };

  return (
    <section aria-label="目标日历">
      <WarmHeading eyebrow="DAILY GOALS" title="目标日历"
        action={(!isToday || view.y !== today.getFullYear() || view.m !== today.getMonth()) &&
          <button className="warm-btn" onClick={returnToday}><RotateCcw size={16} />回到今天</button>} />
      <div className="warm-grid plan-calendar">
        <div className="warm-card plan-month">
          <div className="plan-row">
            <button aria-label="上一个月" onClick={() => shiftMonth(-1)}><ChevronLeft size={19} /></button>
            <h3>{view.y} 年 {view.m + 1} 月</h3>
            <button aria-label="下一个月" onClick={() => shiftMonth(1)}><ChevronRight size={19} /></button>
          </div>
          <div className="plan-days">
            {WEEK_CN.map(day => <span key={day}>{day}</span>)}
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const key = keyOf(d);
              const hasGoals = Boolean(byDate[key]?.length);
              return (
                <button key={key} onClick={() => key === todayKey ? returnToday() : setDateOverride(key)} aria-pressed={key === selected}
                  aria-current={key === todayKey ? 'date' : undefined}
                  aria-label={`${d.getMonth() + 1}月${d.getDate()}日${hasGoals ? '（有计划）' : ''}`}>
                  {d.getDate()}{hasGoals && <i />}
                </button>
              );
            })}
          </div>
          <p className="plan-legend"><i />有计划</p>
        </div>
        <div className="warm-card plan-goals">
          <h3>{isToday && '今天 · '}{sel.getMonth() + 1} 月 {sel.getDate()} 日 · 星期{week}</h3>
          {relatedPlans.length > 0 && <div className="plan-related">
            {relatedPlans.map(p => <span key={p.id} className="warm-badge">
              <CalendarDays size={14} /><span>{p.title}</span>
            </span>)}
          </div>}
          {goals.length > 0 && <TaskProgress items={goals} />}
          <Tasks key={selected} items={goals} add={add} toggle={toggleGoal} remove={removeGoal}
            label="新增计划内容" placeholder={isToday ? '写下今天的计划' : selected < todayKey ? '补充当天记录' : '提前写下计划'} />
        </div>
      </div>
    </section>
  );
}
