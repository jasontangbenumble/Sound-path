import { GlassCard, GlassButton, SectionTitle } from '../components/ui';
import { useApp, PLANS } from '../store/AppContext';

/* ============================================================
   会员模块 — Plus / Pro 等级
   本地模拟订阅（无真实支付），演示权益与解锁逻辑
   ============================================================ */

/* 权益矩阵：每行显式声明三档是否具备，避免“免费列镜像 Plus 列”这类渲染错误 */
const ALL_FEATURES = [
  { name: '环境音数量', free: '基础 4 种', plus: '全部 8 种', pro: '全部 8 种' },
  { name: '6 组音景预设', free: false, plus: true, pro: true },
  { name: '番茄钟与目标日历', free: true, plus: true, pro: true },
  { name: '附近路线推荐', free: true, plus: true, pro: true },
  { name: '不限时长的专注音景', free: false, plus: true, pro: true },
  { name: '治疗模块完整引导', free: false, plus: true, pro: true },
  { name: '高清无损音质引擎', free: false, plus: false, pro: true },
  { name: '治疗计划个性化定制', free: false, plus: false, pro: true },
  { name: '多设备同步与优先更新', free: false, plus: false, pro: true },
  { name: '专属客服支持', free: false, plus: false, pro: true },
];

function Cell({ v }) {
  if (v === true) return <span style={{ color: 'var(--mint)', fontSize: 'var(--fs-4)' }}>✓</span>;
  if (v === false || v == null) return <span style={{ color: 'var(--text-dim)' }}>—</span>;
  return <span style={{ color: 'var(--text-2)', fontSize: 'var(--fs-3)' }}>{v}</span>;
}

function PlanCard({ plan, current, onSelect }) {
  const isCurrent = current === plan.id;
  const featured = plan.id === 'plus';

  return (
    <GlassCard strong={featured} className="fade-up plan-card"
      data-featured={featured ? 'true' : 'false'} data-current={isCurrent ? 'true' : 'false'}>
      {featured && <div className="plan-badge">推荐</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <span style={{ fontSize: 24 }} aria-hidden="true">{plan.id === 'pro' ? '👑' : plan.id === 'plus' ? '✦' : '🫧'}</span>
        <span style={{ fontSize: 'var(--fs-6)', fontWeight: 700 }}>{plan.name}</span>
        {isCurrent && <span className="plan-current">当前方案</span>}
      </div>
      <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-3)', color: 'var(--text-3)' }}>{plan.tagline}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: 'var(--sp-2) 0 var(--sp-4)' }}>
        <span style={{ fontSize: 38, fontWeight: 750, letterSpacing: 0.5 }}>
          {plan.price === 0 ? '免费' : `¥${plan.price}`}
        </span>
        {plan.period && <span style={{ fontSize: 'var(--fs-3)', color: 'var(--text-3)' }}>/ {plan.period}</span>}
      </div>

      <div className="plan-features">
        {plan.features?.map((f) => (
          <div key={f} className="plan-feature">
            <span style={{ color: 'var(--mint)', fontSize: 'var(--fs-4)' }} aria-hidden="true">✓</span>
            <span>{f}</span>
          </div>
        ))}
      </div>

      {plan.id === 'free' ? (
        <GlassButton variant="glass" style={{ width: '100%' }} disabled>当前为免费版</GlassButton>
      ) : isCurrent ? (
        <GlassButton variant="glass" style={{ width: '100%' }} onClick={() => onSelect('free')}>
          退订并返回免费版
        </GlassButton>
      ) : (
        <GlassButton variant={featured ? 'solid' : 'gold'} style={{ width: '100%' }} onClick={() => onSelect(plan.id)}>
          立即订阅 {plan.name}
        </GlassButton>
      )}
    </GlassCard>
  );
}

export default function Membership() {
  const { state, setPlan } = useApp();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
      <GlassCard>
        <SectionTitle icon="✦" tag="MEMBERSHIP · 会员" title="声途会员"
          sub="订阅后即刻解锁全部环境音与完整治疗引导。当前为本地演示订阅，不涉及真实扣费。" />
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 'var(--sp-4)',
          alignItems: 'stretch',
        }}>
          {Object.values(PLANS).map((p) => (
            <PlanCard key={p.id} plan={p} current={state.plan} onSelect={setPlan} />
          ))}
        </div>
      </GlassCard>

      <GlassCard>
        <SectionTitle icon="📋" title="权益对比" sub="各档权益一目了然，按需选择。" />
        <div style={{ overflowX: 'auto' }}>
          <table className="compare-table">
            <thead>
              <tr>
                <th className="compare-th" style={{ textAlign: 'left' }}>权益</th>
                <th className="compare-th">免费</th>
                <th className="compare-th" data-hl="plus">Plus</th>
                <th className="compare-th" data-hl="pro">Pro</th>
              </tr>
            </thead>
            <tbody>
              {ALL_FEATURES.map((f) => (
                <tr key={f.name} className="compare-row">
                  <td style={{ color: 'var(--text-2)' }}>{f.name}</td>
                  <td style={{ textAlign: 'center' }}><Cell v={f.free} /></td>
                  <td style={{ textAlign: 'center' }}><Cell v={f.plus} /></td>
                  <td style={{ textAlign: 'center' }}><Cell v={f.pro} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* 开发者工具 */}
      <GlassCard style={{ padding: 'var(--sp-5)' }}>
        <SectionTitle icon="🛠️" title="开发者工具" sub="本地开发调试用：一键切换会员等级，便于测试各功能的解锁逻辑。" />
        <div style={{ display: 'flex', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
          <GlassButton variant="glass" onClick={() => setPlan('plus')}>🔓 解锁 Plus（全部环境音）</GlassButton>
          <GlassButton variant="gold" onClick={() => setPlan('pro')}>👑 解锁 Pro（全功能）</GlassButton>
          <GlassButton variant="ghost" onClick={() => setPlan('free')}>↺ 恢复免费版</GlassButton>
        </div>
        <div style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--fs-2)', color: 'var(--text-3)' }}>
          当前等级：<b style={{ color: state.plan === 'free' ? 'var(--text-2)' : 'var(--gold-2)' }}>
          {state.plan === 'free' ? '免费版' : `${state.plan.toUpperCase()} 会员`}</b> · 解锁后立即生效，刷新不丢失
        </div>
      </GlassCard>
    </div>
  );
}
