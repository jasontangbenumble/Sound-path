import { Check, Crown, Gem, Leaf, Minus, Settings2 } from 'lucide-react';
import { SubpageBackdrop, WarmHeading, WarmSegmented } from '../components/ui/Warm';
import { useApp, PLANS } from '../store/AppContext';
import '../styles/membership.css';

const ICONS = { free: Leaf, plus: Gem, pro: Crown };
const plans = Object.values(PLANS);
const ALL_FEATURES = [
  { name: '环境音数量', free: '基础 4 种', plus: '全部 8 种', pro: '全部 8 种' },
  { name: '全部 6 组音景预设', free: false, plus: true, pro: true },
  { name: '番茄钟与目标日历', free: true, plus: true, pro: true },
  { name: '附近路线推荐', free: true, plus: true, pro: true },
  { name: '不限时长的专注音景', free: false, plus: true, pro: true },
  { name: '治疗模块完整引导', free: false, plus: true, pro: true },
  { name: '高清无损音质引擎', free: false, plus: false, pro: true },
  { name: '治疗计划个性化定制', free: false, plus: false, pro: true },
  { name: '多设备同步与优先更新', free: false, plus: false, pro: true },
  { name: '专属客服支持', free: false, plus: false, pro: true },
];

function PriceCard({ plan, current, onSelect }) {
  const { id, name, price, period, tagline, features } = plan;
  const Icon = ICONS[id];
  const selected = current === id;
  const featured = id === 'plus';
  const reset = selected || id === 'free';
  return (
    <article className="warm-card member-offer" data-featured={featured}>
      <header>
        <Icon size={24} /><h3>{name}</h3>
        {featured && <span className="warm-badge">推荐</span>}
      </header>
      <p>{tagline}</p>
      <div className="member-price"><span>¥</span>{price}{period && <small>/ {period}</small>}</div>
      <ul>
        {features.map(feature => (
          <li key={feature}><Check size={16} aria-hidden="true" />{feature}</li>
        ))}
      </ul>
      <button className={'warm-btn' + (featured && !selected ? ' warm-primary' : '')}
        disabled={id === 'free' && selected} onClick={() => onSelect(reset ? 'free' : id)}>
        {id === 'free' ? selected ? '当前方案' : '返回免费版'
          : selected ? '退订并返回免费版' : '立即订阅 ' + name}
      </button>
    </article>
  );
}

function Feature({ value }) {
  if (typeof value === 'string') return value;
  return value ? <Check size={18} aria-label="包含" /> : <Minus size={17} aria-label="不包含" />;
}

export default function Membership() {
  const { state, setPlan } = useApp();
  const current = state.plan;
  return (
    <SubpageBackdrop className="member-page">
      <section>
        <WarmHeading eyebrow="MEMBERSHIP" title="声途会员" subtitle="本地演示订阅，仅在此浏览器生效，不会扣费。"
          action={<span className="warm-badge" role="status">当前方案 · {PLANS[current].name}</span>} />
        <div className="warm-grid member-offers">
          {plans.map(plan => <PriceCard key={plan.id} plan={plan} current={current} onSelect={setPlan} />)}
        </div>
      </section>

      <section>
        <WarmHeading eyebrow="COMPARISON" title="权益对比" />
        <table className="member-compare" aria-label="会员权益对比">
          <thead>
            <tr><th scope="col">权益</th>{plans.map(plan => <th scope="col" key={plan.id}>{plan.name}</th>)}</tr>
          </thead>
          <tbody>
            {ALL_FEATURES.map(feature => (
              <tr key={feature.name}>
                <th scope="row">{feature.name}</th>
                {plans.map(({ id }) => <td key={id}><Feature value={feature[id]} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <details className="member-preview">
        <summary><Settings2 size={16} />开发者工具</summary>
        <WarmSegmented label="切换本地会员等级" value={current} onChange={setPlan}
          options={plans.map(plan => ({ label: plan.name, value: plan.id }))} />
      </details>
    </SubpageBackdrop>
  );
}
