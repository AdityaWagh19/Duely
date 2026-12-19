import { useState } from 'react';
import { Link } from 'react-router-dom';
import Brand, { BrandMark } from '../components/Brand';
import Icon from '../components/Icon';
import ServiceLogo from '../components/ServiceLogo';
import { useAuth } from '../context/AuthContext';

const PREVIEW_TABS = [
  { id: 'overview', label: 'Dashboard' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'budgets', label: 'Budgets' },
];

const ORBIT_SERVICES = [
  { key: 'openai', name: 'OpenAI', className: 'orbit-chip--openai' },
  { key: 'anthropic', name: 'Anthropic', className: 'orbit-chip--anthropic' },
  { key: 'google-workspace', name: 'Google Workspace', className: 'orbit-chip--google' },
  { key: 'github', name: 'GitHub', className: 'orbit-chip--github' },
  { key: 'figma', name: 'Figma', className: 'orbit-chip--figma' },
  { key: 'slack', name: 'Slack', className: 'orbit-chip--slack' },
  { key: 'notion', name: 'Notion', className: 'orbit-chip--notion' },
  { key: 'aws', name: 'AWS', className: 'orbit-chip--aws' },
];

const SERVICE_STRIP = [
  { key: 'openai', label: 'ChatGPT' },
  { key: 'anthropic', label: 'Claude' },
  { key: 'google-workspace', label: 'Google Workspace' },
  { key: 'github', label: 'GitHub' },
  { key: 'figma', label: 'Figma' },
  { key: 'slack', label: 'Slack' },
  { key: 'notion', label: 'Notion' },
  { key: 'aws', label: 'AWS' },
  { key: 'vercel', label: 'Vercel' },
  { key: 'canva', label: 'Canva' },
  { key: 'hubspot', label: 'HubSpot' },
  { key: 'zoom', label: 'Zoom' },
  { key: 'mixpanel', label: 'Mixpanel' },
  { key: '1password', label: '1Password' },
  { key: 'netflix', label: 'Netflix' },
  { key: 'spotify', label: 'Spotify' },
];

const FAQS = [
  {
    question: 'How does Duely find my subscriptions?',
    answer:
      'Duely reads billing details from one of three sources: a connected Gmail inbox (read-only), a receipt email you upload or paste, or a bank statement CSV. You can also pick a service from the popular tools list or import a spreadsheet. Every match lands in a review list before it is saved.',
  },
  {
    question: 'Does Duely connect directly to OpenAI, Anthropic or my bank?',
    answer:
      'No passwords or bank logins are ever requested. Duely recognises OpenAI, Anthropic, Google, GitHub, Figma, Slack and 90+ other services from the receipts and statements you provide, then builds the subscription for you to review.',
  },
  {
    question: 'What happens to my Gmail data?',
    answer:
      'Gmail access is optional, read-only and limited to billing searches from the last 18 months. Refresh tokens are encrypted at rest, message bodies are never stored, and only the subscription details you confirm are kept. You can disconnect Gmail at any time.',
  },
  {
    question: 'Can I add subscriptions manually or use CSV?',
    answer:
      'Yes. Add any subscription by hand in a few seconds, pick a preset from the popular tools list, or import and export the full list as CSV. All of your existing CSV workflows are still there.',
  },
  {
    question: 'How is the monthly number calculated?',
    answer:
      'Monthly plans count as they are, quarterly plans are divided by three and yearly plans by twelve. Paused and cancelled subscriptions are left out of spend totals and budgets.',
  },
  {
    question: 'Can I try Duely without creating an account?',
    answer:
      'Yes. The live demo opens a ready-made workspace with sample subscriptions, budgets and renewal alerts so you can explore the dashboard, connectors and import tools before signing up.',
  },
];

function PreviewOverview() {
  return (
    <div className="pv pv-dashboard">
      <div className="pv-dash__head">
        <div>
          <span className="pv-eyebrow">Dashboard</span>
          <h3>Good morning, Demo Team</h3>
        </div>
        <span className="pv-pill">December 2026</span>
      </div>
      <div className="pv-metrics">
        <div className="pv-metric pv-metric--blue">
          <span>Monthly spend</span>
          <strong>₹47,600</strong>
          <small>Across 9 active tools</small>
        </div>
        <div className="pv-metric pv-metric--lav">
          <span>Yearly projection</span>
          <strong>₹5,71,200</strong>
          <small>At today&apos;s stack</small>
        </div>
        <div className="pv-metric">
          <span>Renewing in 30 days</span>
          <strong>9</strong>
          <small>Next: GitHub in 2 days</small>
        </div>
      </div>
      <div className="pv-dash__grid">
        <div className="pv-panel">
          <div className="pv-panel__head">
            <span>Spend by category</span>
            <span>Monthly</span>
          </div>
          <div className="pv-donut-wrap">
            <div className="pv-donut">
              <span>
                <small>Monthly</small>
                <b>₹47,600</b>
              </span>
            </div>
            <ul className="pv-legend">
              <li>
                <i style={{ background: 'var(--chart-1)' }} />
                Cloud <b>50.4%</b>
              </li>
              <li>
                <i style={{ background: 'var(--chart-4)' }} />
                Communication <b>16.8%</b>
              </li>
              <li>
                <i style={{ background: 'var(--chart-2)' }} />
                Dev Tools <b>12.4%</b>
              </li>
              <li>
                <i style={{ background: 'var(--chart-3)' }} />
                Design <b>9%</b>
              </li>
            </ul>
          </div>
        </div>
        <div className="pv-panel">
          <div className="pv-panel__head">
            <span>Upcoming renewals</span>
            <span>Next 30 days</span>
          </div>
          <ul className="pv-renewals">
            <li>
              <ServiceLogo logoKey="github" name="GitHub" size={30} />
              <div>
                <b>GitHub Team</b>
                <small>Dev Tools</small>
              </div>
              <span className="pv-amount">
                ₹4,400 <em>In 2 days</em>
              </span>
            </li>
            <li>
              <ServiceLogo logoKey="figma" name="Figma" size={30} />
              <div>
                <b>Figma Organization</b>
                <small>Design</small>
              </div>
              <span className="pv-amount">
                ₹4,000 <em>In 5 days</em>
              </span>
            </li>
            <li>
              <ServiceLogo logoKey="hubspot" name="HubSpot" size={30} />
              <div>
                <b>HubSpot Marketing Hub</b>
                <small>Marketing</small>
              </div>
              <span className="pv-amount">
                ₹1,800 <em>In 6 days</em>
              </span>
            </li>
            <li>
              <ServiceLogo logoKey="1password" name="1Password" size={30} />
              <div>
                <b>1Password Business</b>
                <small>Security</small>
              </div>
              <span className="pv-amount">
                ₹400 <em>In 11 days</em>
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

const PREVIEW_FOUND = [
  { logoKey: 'openai', name: 'ChatGPT Plus', meta: 'OpenAI · $20 / month', source: 'Gmail' },
  { logoKey: 'anthropic', name: 'Claude Pro', meta: 'Anthropic · $20 / month', source: 'Gmail' },
  { logoKey: 'figma', name: 'Figma Professional', meta: 'Figma · ₹1,500 / month', source: 'Receipt' },
  { logoKey: 'github', name: 'GitHub Team', meta: 'GitHub · $16 / month', source: 'Statement' },
];

function PreviewConnectors() {
  return (
    <div className="pv pv-connectors">
      <div className="pv-conn__side">
        <span className="pv-eyebrow">Connectors</span>
        <h3>Find subscriptions without typing them in</h3>
        <div className="pv-conn-list">
          <div className="pv-conn-row">
            <ServiceLogo logoKey="gmail" name="Gmail" size={30} />
            <div>
              <b>Gmail inbox</b>
              <small>Read-only access · Connected</small>
            </div>
            <span className="pv-status pv-status--on">On</span>
          </div>
          <div className="pv-conn-row">
            <span className="pv-mono pv-mono--icon">
              <Icon name="receipt" size={15} />
            </span>
            <div>
              <b>Receipt email</b>
              <small>Upload .eml, .txt or paste text</small>
            </div>
            <span className="pv-status">Scan</span>
          </div>
          <div className="pv-conn-row">
            <span className="pv-mono pv-mono--icon">
              <Icon name="bank" size={15} />
            </span>
            <div>
              <b>Bank statement</b>
              <small>Repeating charges become matches</small>
            </div>
            <span className="pv-status">Scan</span>
          </div>
        </div>
      </div>
      <div className="pv-conn__review">
        <div className="pv-review">
          <div className="pv-review__head">
            <div>
              <b>Found 4 subscriptions</b>
              <small>Review the details before saving</small>
            </div>
            <span className="pv-pill pv-pill--blue">Ready to review</span>
          </div>
          <ul className="pv-found">
            {PREVIEW_FOUND.map((item) => (
              <li key={item.name}>
                <span className="pv-checkbox" aria-hidden="true">
                  <Icon name="check" size={11} />
                </span>
                <ServiceLogo logoKey={item.logoKey} name={item.name} size={28} />
                <div>
                  <b>{item.name}</b>
                  <small>{item.meta}</small>
                </div>
                <span className="pv-source">{item.source}</span>
              </li>
            ))}
          </ul>
          <div className="pv-review__foot">
            <span>Add selected (4)</span>
            <Icon name="arrow-right" size={14} />
          </div>
        </div>
      </div>
    </div>
  );
}

function PreviewBudgets() {
  return (
    <div className="pv pv-budgets">
      <div className="pv-dash__head">
        <div>
          <span className="pv-eyebrow">Budgets</span>
          <h3>Monthly guardrails by category</h3>
        </div>
        <span className="pv-pill">3 active limits</span>
      </div>
      <div className="pv-budget-grid">
        <div className="pv-budget">
          <div className="pv-budget__top">
            <span>
              <i style={{ background: 'var(--chart-2)' }} />
              Dev Tools
            </span>
            <span className="pv-badge pv-badge--danger">Over budget</span>
          </div>
          <div className="pv-budget__amounts">
            <strong>₹5,900</strong> of ₹5,000
            <span className="pv-budget__pct">118%</span>
          </div>
          <div className="pv-bar">
            <span style={{ width: '100%', background: 'var(--color-danger-solid)' }} />
          </div>
          <small>2 active tools · GitHub Team, JetBrains</small>
        </div>
        <div className="pv-budget">
          <div className="pv-budget__top">
            <span>
              <i style={{ background: 'var(--chart-1)' }} />
              Cloud
            </span>
            <span className="pv-badge pv-badge--warning">Near limit</span>
          </div>
          <div className="pv-budget__amounts">
            <strong>₹24,000</strong> of ₹30,000
            <span className="pv-budget__pct">80%</span>
          </div>
          <div className="pv-bar">
            <span style={{ width: '80%', background: 'var(--color-warning-solid)' }} />
          </div>
          <small>1 active tool · AWS Production</small>
        </div>
        <div className="pv-budget">
          <div className="pv-budget__top">
            <span>
              <i style={{ background: 'var(--chart-3)' }} />
              Design
            </span>
            <span className="pv-badge pv-badge--ok">On track</span>
          </div>
          <div className="pv-budget__amounts">
            <strong>₹4,300</strong> of ₹6,000
            <span className="pv-budget__pct">71.67%</span>
          </div>
          <div className="pv-bar">
            <span style={{ width: '71.67%', background: 'var(--color-success)' }} />
          </div>
          <small>2 active tools · Figma, Canva</small>
        </div>
      </div>
      <div className="pv-budget-note">
        <span className="pv-bell">
          <Icon name="bell" size={15} />
        </span>
        <div>
          <b>GitHub Team renews in 2 days</b>
          <small>Alerts arrive in the bell, with a budget nudge when a category gets close.</small>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const { status } = useAuth();
  const authenticated = status === 'authenticated';
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="home">
      <a className="skip-link" href="#home-main">
        Skip to content
      </a>

      <header className="home-nav">
        <div className="home-nav__inner">
          <Link to="/" className="brand-link" aria-label="Duely home">
            <Brand />
          </Link>
          <nav className="home-nav__links" aria-label="Homepage sections">
            <a href="#connectors">Connectors</a>
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="home-nav__actions">
            {authenticated ? (
              <Link to="/dashboard" className="btn btn--primary btn--sm">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="home-nav__login">
                  Log in
                </Link>
                <Link to="/register" className="btn btn--primary btn--sm">
                  Start for free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="home-main">
        <section className="home-hero">
          <div className="home-hero__content">
            <a href="#connectors" className="home-eyebrow-link">
              <span className="home-eyebrow-link__dot" aria-hidden="true" />
              Connectors for Gmail, receipts and 90+ tools
              <Icon name="arrow-right" size={14} />
            </a>
            <h1 className="home-hero__title">
              Every subscription,
              <br />
              finally in one place.
            </h1>
            <p className="home-hero__lead">
              Duely finds the tools you already pay for from your receipts, statements and Gmail
              inbox, then turns every billing cycle into one clear monthly number.
            </p>
            <div className="home-hero__actions">
              {authenticated ? (
                <Link to="/dashboard" className="btn btn--primary btn--lg">
                  Open dashboard
                  <Icon name="arrow-right" size={17} />
                </Link>
              ) : (
                <Link to="/register" className="btn btn--primary btn--lg">
                  Start for free
                  <Icon name="arrow-right" size={17} />
                </Link>
              )}
              <Link to="/login?demo=1" className="btn btn--surface btn--lg">
                Try the live demo
              </Link>
            </div>
            <p className="home-hero__note">
              No card required. Connect Gmail or scan a receipt in under a minute.
            </p>
          </div>

          <div className="home-hero__showcase">
            <div className="home-tabs" role="tablist" aria-label="Product preview">
              {PREVIEW_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`preview-tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls="home-preview-panel"
                  className={`home-tab${activeTab === tab.id ? ' home-tab--active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="home-frame">
              <div className="home-frame__bar">
                <span className="home-frame__dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="home-frame__url">app.duely.app / {activeTab}</span>
                <span className="home-frame__badge">
                  <Icon name="lock" size={12} />
                  Product preview
                </span>
              </div>
              <div
                className="home-frame__body"
                id="home-preview-panel"
                role="tabpanel"
                aria-labelledby={`preview-tab-${activeTab}`}
              >
                {activeTab === 'overview' ? <PreviewOverview /> : null}
                {activeTab === 'connectors' ? <PreviewConnectors /> : null}
                {activeTab === 'budgets' ? <PreviewBudgets /> : null}
              </div>
            </div>
          </div>
        </section>

        <section className="home-section home-why" aria-labelledby="home-why-title">
          <h2 id="home-why-title" className="home-section__center-title">
            Why teams switch to Duely
          </h2>
          <div className="home-why__grid">
            <article className="home-stat home-stat--peach">
              <span className="home-stat__tag">Connect once</span>
              <p className="home-stat__figure home-stat__figure--green">90+ tools</p>
              <p className="home-stat__line">recognised from receipts and statements</p>
              <p className="home-stat__copy">
                OpenAI, Anthropic, Google Workspace, GitHub, Figma, Slack and dozens more are
                matched automatically, with no logins to those tools required.
              </p>
            </article>
            <article className="home-stat home-stat--blue">
              <span className="home-stat__tag">See the real number</span>
              <p className="home-stat__figure home-stat__figure--cobalt">One monthly total</p>
              <p className="home-stat__line">across every billing cycle</p>
              <p className="home-stat__copy">
                Monthly, quarterly and yearly plans are normalized side by side, so you can compare
                what every tool actually costs each month.
              </p>
            </article>
            <article className="home-stat home-stat--lavender">
              <span className="home-stat__tag">Stay ahead</span>
              <p className="home-stat__figure home-stat__figure--violet">Zero surprises</p>
              <p className="home-stat__line">with renewals and budgets in view</p>
              <p className="home-stat__copy">
                Renewal alerts reach you before the charge lands, and category budgets show which
                tools are close to their limit.
              </p>
            </article>
          </div>
        </section>

        <section id="connectors" className="home-section home-connectors" aria-labelledby="home-connectors-title">
          <div className="home-split">
            <div className="home-split__copy">
              <span className="home-eyebrow">Connectors</span>
              <h2 id="home-connectors-title" className="home-section__title">
                Connect your stack.
                <br />
                Duely does the typing.
              </h2>
              <p className="home-section__lead">
                Connect Gmail for read-only inbox scanning, drop in a receipt, or upload a bank
                statement. Duely reads the billing details from those sources and puts every match
                in a review list before anything is saved.
              </p>
              <ul className="home-checks">
                <li>
                  <span className="home-checks__icon" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                  Popular services like OpenAI, Anthropic, Google, GitHub and Figma are recognised
                  automatically
                </li>
                <li>
                  <span className="home-checks__icon" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                  Gmail sync uses read-only access, encrypted tokens and never stores email bodies
                </li>
                <li>
                  <span className="home-checks__icon" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                  Receipt and bank statement scanning work with any provider
                </li>
              </ul>
              <div className="home-split__actions">
                <Link to={authenticated ? '/connections' : '/register'} className="btn btn--primary">
                  Open connectors
                  <Icon name="arrow-right" size={16} />
                </Link>
                <a href="#product" className="btn btn--text">
                  See how scanning works
                </a>
              </div>
            </div>

            <div className="connector-orbit" aria-hidden="true">
              <div className="connector-orbit__ring connector-orbit__ring--outer" />
              <div className="connector-orbit__ring connector-orbit__ring--mid" />
              <div className="connector-orbit__glow" />
              <div className="connector-orbit__core">
                <BrandMark size={62} />
                <span>duely</span>
              </div>
              {ORBIT_SERVICES.map((service) => (
                <span key={service.name} className={`orbit-chip ${service.className}`}>
                  <ServiceLogo logoKey={service.key} name={service.name} size={24} round />
                  {service.name}
                </span>
              ))}
            </div>
          </div>

          <ul className="home-service-strip" aria-label="Services Duely can recognise">
            {SERVICE_STRIP.map((service) => (
              <li key={service.key}>
                <ServiceLogo logoKey={service.key} name={service.label} size={20} plain />
                {service.label}
              </li>
            ))}
          </ul>
        </section>

        <section id="product" className="home-section home-product" aria-labelledby="home-product-title">
          <div className="home-section__head">
            <span className="home-eyebrow">Auto-discovery</span>
            <h2 id="home-product-title" className="home-section__title">
              Find the subscriptions already hiding in your inbox.
            </h2>
            <p className="home-section__lead home-section__lead--center">
              Three sources, one review list. You stay in control of what gets tracked.
            </p>
          </div>

          <div className="home-product__grid">
            <article className="home-feature-card">
              <div className="home-feature-card__visual home-feature-card__visual--blue">
                <div className="mini-mail">
                  <div className="mini-mail__row">
                    <ServiceLogo logoKey="gmail" name="Gmail" size={30} />
                    <div>
                      <b>Gmail inbox</b>
                      <small>reader@studio.com</small>
                    </div>
                    <span className="pv-status pv-status--on">Connected</span>
                  </div>
                  <div className="mini-mail__row">
                    <span className="pv-mono pv-mono--icon">
                      <Icon name="receipt" size={15} />
                    </span>
                    <div>
                      <b>Receipt email</b>
                      <small>Forward or upload .eml</small>
                    </div>
                    <span className="pv-status">Scan</span>
                  </div>
                  <div className="mini-mail__scan">
                    <span className="mini-mail__pulse" />
                    Scanning billing receipts
                    <span>24 found</span>
                  </div>
                </div>
              </div>
              <div className="home-feature-card__body">
                <span className="home-feature-card__eyebrow">Gmail inbox</span>
                <h3>Connect Gmail once</h3>
                <p>
                  Read-only access scans receipts, invoices and renewal notices from the last 18
                  months. Disconnect whenever you like.
                </p>
              </div>
            </article>

            <article className="home-feature-card">
              <div className="home-feature-card__visual home-feature-card__visual--cream">
                <div className="mini-receipt">
                  <div className="mini-receipt__paper">
                    <span className="mini-receipt__brand">
                      <ServiceLogo logoKey="openai" name="OpenAI" size={20} plain />
                      OpenAI
                    </span>
                    <b>ChatGPT Plus</b>
                    <span>$20.00 · Monthly</span>
                    <span className="mini-receipt__line" />
                    <span>Next billing: 12 Jan 2027</span>
                  </div>
                  <div className="mini-receipt__found">
                    <span className="pv-checkbox pv-checkbox--on" aria-hidden="true">
                      <Icon name="check" size={11} />
                    </span>
                    <ServiceLogo logoKey="openai" name="OpenAI" size={26} />
                    <div>
                      <b>Subscription found</b>
                      <small>$20 / month · Other</small>
                    </div>
                  </div>
                </div>
              </div>
              <div className="home-feature-card__body">
                <span className="home-feature-card__eyebrow">Receipts</span>
                <h3>Scan a receipt or email</h3>
                <p>
                  Upload an .eml or paste the email text. Duely extracts the plan, amount, billing
                  cycle and next renewal date for you.
                </p>
              </div>
            </article>

            <article className="home-feature-card">
              <div className="home-feature-card__visual home-feature-card__visual--lavender">
                <div className="mini-statement">
                  <div className="mini-statement__row mini-statement__row--muted">
                    <span>12 Nov</span>
                    <b>BigBasket</b>
                    <span>₹1,890.00</span>
                  </div>
                  <div className="mini-statement__row mini-statement__row--found">
                    <span>01 Dec</span>
                    <b>NETFLIX</b>
                    <span>₹649.00</span>
                  </div>
                  <div className="mini-statement__row mini-statement__row--found">
                    <span>01 Nov</span>
                    <b>NETFLIX</b>
                    <span>₹649.00</span>
                  </div>
                  <div className="mini-statement__found">
                    <span className="pv-checkbox pv-checkbox--on" aria-hidden="true">
                      <Icon name="check" size={11} />
                    </span>
                    <ServiceLogo logoKey="netflix" name="Netflix" size={24} />
                    Netflix · Monthly · ₹649
                  </div>
                </div>
              </div>
              <div className="home-feature-card__body">
                <span className="home-feature-card__eyebrow">Statements</span>
                <h3>Scan a bank statement</h3>
                <p>
                  Upload a CSV export from your bank or card. Repeating amounts and regular
                  intervals become candidate subscriptions.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section className="home-section home-clarity" aria-labelledby="home-clarity-title">
          <div className="home-clarity__panel">
            <div className="home-clarity__copy">
              <span className="home-eyebrow">Spend clarity</span>
              <h2 id="home-clarity-title" className="home-section__title">
                One monthly number
                <br />
                you can actually compare.
              </h2>
              <p className="home-section__lead">
                A yearly plan can look harmless next to a monthly one until you put them on the
                same footing. Duely does that math on every load and keeps the raw costs beside it.
              </p>
              <div className="home-formula-row" aria-label="Billing cycle normalization">
                <span>Monthly × 1</span>
                <span>Quarterly ÷ 3</span>
                <span>Yearly ÷ 12</span>
              </div>
              <Link to="/login?demo=1" className="btn btn--primary">
                See it with real data
                <Icon name="arrow-right" size={16} />
              </Link>
            </div>
            <div className="home-clarity__visual" aria-hidden="true">
              <div className="clarity-card clarity-card--main">
                <div className="pv-panel__head">
                  <span>Monthly spend</span>
                  <span className="pv-pill pv-pill--blue">Live</span>
                </div>
                <div className="clarity-card__amount">₹47,600</div>
                <div className="clarity-card__sub">₹5,71,200 projected per year</div>
                <div className="pv-donut pv-donut--small">
                  <span>
                    <small>9 active</small>
                    <b>tools</b>
                  </span>
                </div>
              </div>
              <div className="clarity-card clarity-card--float clarity-card--budget">
                <div className="pv-budget__top">
                  <span>
                    <i style={{ background: 'var(--chart-2)' }} />
                    Dev Tools
                  </span>
                  <span className="pv-badge pv-badge--danger">Over budget</span>
                </div>
                <div className="pv-budget__amounts">
                  <strong>₹5,900</strong> of ₹5,000
                  <span className="pv-budget__pct">118%</span>
                </div>
                <div className="pv-bar">
                  <span style={{ width: '100%', background: 'var(--color-danger-solid)' }} />
                </div>
              </div>
              <div className="clarity-card clarity-card--float clarity-card--renewal">
                <span className="pv-bell">
                  <Icon name="bell" size={15} />
                </span>
                <div>
                  <b>GitHub Team renews in 2 days</b>
                  <small>₹4,400 · Dev Tools</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="home-section home-steps" aria-labelledby="home-steps-title">
          <div className="home-section__head">
            <span className="home-eyebrow">How it works</span>
            <h2 id="home-steps-title" className="home-section__title">
              From inbox to insight in three steps.
            </h2>
          </div>
          <div className="home-steps__grid">
            <article className="home-step">
              <span className="home-step__number">01</span>
              <span className="home-step__icon" aria-hidden="true">
                <Icon name="connectors" size={20} />
              </span>
              <h3>Connect Gmail</h3>
              <p>
                Link a Gmail inbox with read-only access, upload a receipt or statement, or choose
                a tool from the popular list. Duely reads the billing details for you.
              </p>
            </article>
            <article className="home-step">
              <span className="home-step__number">02</span>
              <span className="home-step__icon" aria-hidden="true">
                <Icon name="receipt" size={20} />
              </span>
              <h3>Review every match</h3>
              <p>
                Check the plan name, amount, billing cycle and renewal date. Already tracked items
                are flagged so nothing gets counted twice.
              </p>
            </article>
            <article className="home-step">
              <span className="home-step__number">03</span>
              <span className="home-step__icon" aria-hidden="true">
                <Icon name="chart" size={20} />
              </span>
              <h3>Track and stay ahead</h3>
              <p>
                See monthly and yearly totals, category budgets and upcoming renewals in one
                dashboard, with alerts before each charge.
              </p>
            </article>
          </div>
        </section>

        <section id="faq" className="home-section home-faq" aria-labelledby="home-faq-title">
          <div className="home-faq__layout">
            <div className="home-faq__intro">
              <span className="home-eyebrow">FAQ</span>
              <h2 id="home-faq-title" className="home-section__title">
                Questions,
                <br />
                answered.
              </h2>
              <p className="home-section__lead">
                Duely is built to be quick to try and easy to trust. If something is not covered
                here, the live demo is the fastest way to see how it behaves.
              </p>
              <Link to="/login?demo=1" className="btn btn--ghost">
                Open the live demo
              </Link>
            </div>
            <div className="home-faq__list">
              {FAQS.map((item, index) => (
                <details key={item.question} className="home-faq__item" open={index === 0}>
                  <summary>
                    <span>{item.question}</span>
                    <span className="home-faq__icon" aria-hidden="true">
                      <Icon name="plus" size={16} />
                    </span>
                  </summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="home-section home-cta-section" aria-labelledby="home-cta-title">
          <div className="home-cta">
            <div className="home-cta__copy">
              <h2 id="home-cta-title">Start seeing what you really pay for.</h2>
              <p>
                Connect your stack, review what Duely finds, and know your burn before it renews.
              </p>
            </div>
            <div className="home-cta__actions">
              <Link
                to={authenticated ? '/connections' : '/register'}
                className="btn btn--primary btn--lg"
              >
                {authenticated ? 'Open connectors' : 'Start for free'}
                <Icon name="arrow-right" size={17} />
              </Link>
              <Link to="/login?demo=1" className="btn btn--surface btn--lg">
                Try the live demo
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-footer__inner">
          <div className="home-footer__brand">
            <Link to="/" className="brand-link" aria-label="Duely home">
              <Brand />
            </Link>
            <p>Every subscription, finally in one place.</p>
          </div>
          <div className="home-footer__columns">
            <div>
              <span className="home-footer__title">Product</span>
              <a href="#connectors">Connectors</a>
              <a href="#product">Auto-discovery</a>
              <a href="#how-it-works">How it works</a>
            </div>
            <div>
              <span className="home-footer__title">Account</span>
              <Link to="/login">Log in</Link>
              <Link to="/register">Create account</Link>
              <Link to="/login?demo=1">Live demo</Link>
            </div>
            <div>
              <span className="home-footer__title">More</span>
              <a href="#faq">FAQ</a>
              <a
                href="https://github.com/AdityaWagh19/Duely"
                target="_blank"
                rel="noreferrer"
              >
                GitHub
              </a>
            </div>
          </div>
        </div>
        <div className="home-footer__bottom">
          <span>© 2026 Duely. All rights reserved.</span>
          <span>Built for teams that would rather know than guess.</span>
        </div>
      </footer>
    </div>
  );
}
