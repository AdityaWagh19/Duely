import { Outlet } from 'react-router-dom';
import Brand from '../components/Brand';
import Icon from '../components/Icon';

const FEATURES = [
  'Find subscriptions from receipts, statements and Gmail',
  'One monthly total across every billing cycle',
  'Renewal alerts and budgets before charges land',
];

export default function AuthLayout() {
  return (
    <div className="auth-layout">
      <aside className="auth-brand" aria-label="About Duely">
        <Brand />
        <div className="auth-brand__content">
          <p className="auth-brand__headline">Every subscription, finally in one place.</p>
          <p className="auth-brand__copy">
            Connect your inbox and receipts, see what each tool really costs each month, and stay
            ahead of every renewal without another spreadsheet.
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
          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview__top">
              <div>
                <span className="auth-preview__label">Monthly spend</span>
                <span className="auth-preview__value">₹47,600</span>
              </div>
              <span className="auth-preview__chip">
                <Icon name="trend" size={14} />
                9 active tools
              </span>
            </div>
            <div className="auth-preview__bars">
              <span style={{ '--bar-width': '78%' }} />
              <span style={{ '--bar-width': '52%' }} />
              <span style={{ '--bar-width': '34%' }} />
            </div>
            <div className="auth-preview__foot">
              <span>Cloud 50%</span>
              <span>Dev Tools 12%</span>
              <span>Design 9%</span>
            </div>
          </div>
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
