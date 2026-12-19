import { Outlet } from 'react-router-dom';
import Brand from '../components/Brand';
import Icon from '../components/Icon';

const FEATURES = [
  'Monthly-normalized spend across billing cycles',
  'Renewal alerts in the app before charges land',
  'Budget guardrails per category',
];

export default function AuthLayout() {
  return (
    <div className="auth-layout">
      <aside className="auth-brand" aria-label="About Duely">
        <Brand />
        <div className="auth-brand__content">
          <h1 className="auth-brand__headline">Know your burn. Before it renews.</h1>
          <p className="auth-brand__copy">
            Every subscription in one calm place, normalized to a monthly number you can
            actually compare — with alerts and budgets before the next charge lands.
          </p>
          <ul className="auth-brand__features">
            {FEATURES.map((feature) => (
              <li key={feature} className="auth-brand__feature">
                <span className="auth-brand__check" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                {feature}
              </li>
            ))}
          </ul>
        </div>
        <p className="auth-brand__footnote">Built for teams that would rather know than guess.</p>
      </aside>
      <main className="auth-panel">
        <div className="auth-form-wrap">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
