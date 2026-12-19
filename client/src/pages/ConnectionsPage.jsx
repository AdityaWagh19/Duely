import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  disconnectMailbox,
  getConnections,
  getConnectorCatalog,
  getMailboxConnectUrl,
  scanMailbox,
  scanReceiptFile,
  scanReceiptText,
  scanStatement,
} from '../api/discover.api';
import { listSubscriptions } from '../api/subscriptions.api';
import ConfirmDialog from '../components/ConfirmDialog';
import ConnectorModal from '../components/ConnectorModal';
import CsvExportPanel from '../components/CsvExportPanel';
import CsvImportPanel from '../components/CsvImportPanel';
import DiscoveryReview from '../components/DiscoveryReview';
import ErrorPanel from '../components/ErrorPanel';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import ServiceLogo from '../components/ServiceLogo';
import Skeleton from '../components/Skeleton';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CATEGORY_COLOR_VAR } from '../utils/constants';
import {
  POPULAR_SERVICE_KEYS,
  buildSampleReceipt,
  findTrackedService,
  pluralize,
  validateReceiptFile,
  validateStatementFile,
} from '../utils/discovery';
import { getApiError } from '../utils/errors';
import { formatDateTime } from '../utils/format';

const TABS = [
  { id: 'connect', label: 'Find subscriptions', icon: 'connectors' },
  { id: 'receipts', label: 'Receipts & email', icon: 'receipt' },
  { id: 'statement', label: 'Bank statement', icon: 'bank' },
  { id: 'csv', label: 'CSV & export', icon: 'upload' },
];
const TAB_IDS = new Set(TABS.map((tab) => tab.id));

const HOW_STEPS = [
  {
    title: 'Pick a source',
    copy: 'Connect Gmail for read-only inbox scanning, or give Duely a receipt email or a bank statement CSV.',
  },
  {
    title: 'Duely reads the billing details',
    copy: 'It extracts the service, amount, billing cycle and next renewal date, then suggests a category.',
  },
  {
    title: 'You review every match',
    copy: 'Edit anything, untick what you do not want, and add only the subscriptions you approve.',
  },
];

function useDropzone(onFile, disabled) {
  const depth = useRef(0);
  const [active, setActive] = useState(false);

  function handleDragEnter(event) {
    event.preventDefault();
    if (disabled) return;
    depth.current += 1;
    setActive(true);
  }
  function handleDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
  }
  function handleDragLeave(event) {
    event.preventDefault();
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setActive(false);
  }
  function handleDrop(event) {
    event.preventDefault();
    depth.current = 0;
    setActive(false);
    if (disabled) return;
    const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (dropped) onFile(dropped);
  }

  return {
    active,
    dropProps: {
      onDragEnter: handleDragEnter,
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
    },
  };
}

function formatSyncTime(value) {
  if (!value) return 'Not scanned yet';
  return formatDateTime(value);
}

export default function ConnectionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const currency = user?.currency || 'INR';
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = TAB_IDS.has(tabParam) ? tabParam : 'connect';

  const [gmail, setGmail] = useState(null);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [connectionsError, setConnectionsError] = useState('');
  const [catalog, setCatalog] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [tracked, setTracked] = useState([]);
  const [serviceQuery, setServiceQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [connectorModal, setConnectorModal] = useState(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [review, setReview] = useState(null);

  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptFileError, setReceiptFileError] = useState('');
  const [receiptText, setReceiptText] = useState('');
  const [receiptError, setReceiptError] = useState('');
  const [receiptPending, setReceiptPending] = useState(false);
  const [sampleKey, setSampleKey] = useState('openai');

  const [statementFile, setStatementFile] = useState(null);
  const [statementError, setStatementError] = useState('');
  const [statementDate, setStatementDate] = useState('auto');
  const [statementPending, setStatementPending] = useState(false);

  const receiptInputId = useId();
  const receiptHintId = useId();
  const statementInputId = useId();
  const statementHintId = useId();
  const reviewRef = useRef(null);
  const callbackHandled = useRef(false);
  const trackedWarningShown = useRef(false);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const loadConnections = useCallback(async () => {
    try {
      const data = await getConnections();
      setGmail(data.gmail || null);
      setConnectionsError('');
    } catch (error) {
      setConnectionsError(getApiError(error).message);
    } finally {
      setConnectionsLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const data = await getConnectorCatalog();
      setCatalog(Array.isArray(data) ? data : []);
      setCatalogError('');
    } catch (error) {
      setCatalogError(getApiError(error).message);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadTracked = useCallback(async () => {
    try {
      const { data } = await listSubscriptions({ limit: 100, sort: 'nextRenewalDate' });
      setTracked(Array.isArray(data) ? data : []);
      trackedWarningShown.current = false;
    } catch {
      // Tracked badges are a progressive enhancement; scanning still works.
      if (!trackedWarningShown.current) {
        trackedWarningShown.current = true;
        toastRef.current.info(
          "Couldn't refresh the services you already track. Duplicate hints may be incomplete.",
        );
      }
    }
  }, []);

  useEffect(() => {
    loadConnections();
    loadCatalog();
    loadTracked();
  }, [loadConnections, loadCatalog, loadTracked]);

  const updateTab = useCallback(
    (tab) => {
      const next = new URLSearchParams(searchParams);
      next.set('tab', tab);
      next.delete('mailbox');
      next.delete('status');
      next.delete('reason');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (callbackHandled.current) return;
    const mailbox = searchParams.get('mailbox');
    const status = searchParams.get('status');
    if (!mailbox || !status) return;
    callbackHandled.current = true;
    const label = mailbox === 'gmail' ? 'Gmail' : 'Mailbox';
    if (status === 'connected') {
      toast.success(`${label} connected. Scan your inbox whenever you are ready.`);
      loadConnections();
    } else if (searchParams.get('reason') === 'denied') {
      toast.info(`${label} connection was cancelled.`);
    } else {
      toast.error(`Could not connect ${label}. Please try again.`);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('mailbox');
    next.delete('status');
    next.delete('reason');
    next.set('tab', 'connect');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, toast, loadConnections]);

  useEffect(() => {
    if (!review || !reviewRef.current) return;
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reviewRef.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [review]);

  const servicesByKey = useMemo(
    () => new Map(catalog.map((service) => [service.key, service])),
    [catalog],
  );
  const popularServices = useMemo(
    () => POPULAR_SERVICE_KEYS.map((key) => servicesByKey.get(key)).filter(Boolean),
    [servicesByKey],
  );
  const filteredServices = useMemo(() => {
    const query = serviceQuery.trim().toLowerCase();
    if (!query) return showAll ? catalog : popularServices.slice(0, 12);
    return catalog.filter((service) =>
      `${service.name} ${service.vendor} ${service.category}`.toLowerCase().includes(query),
    );
  }, [catalog, popularServices, serviceQuery, showAll]);

  const sampleServices = popularServices.length > 0 ? popularServices : catalog;
  const selectedSample = servicesByKey.get(sampleKey) || sampleServices[0] || null;

  function applyReview(result, meta) {
    const candidates = Array.isArray(result?.candidates) ? result.candidates : [];
    setReview({
      candidates,
      source: meta.source,
      contextLabel: meta.contextLabel,
      scanned: result?.scanned ?? null,
      transactionsScanned: result?.transactionsScanned ?? null,
    });
    if (candidates.length > 0) {
      toast.success(
        `${candidates.length} ${pluralize(candidates.length, 'subscription')} found. Review before adding.`,
      );
    }
  }

  async function handleConnect() {
    if (busyAction) return;
    setBusyAction('connect-gmail');
    try {
      const url = await getMailboxConnectUrl('gmail');
      window.location.assign(url);
    } catch (error) {
      toast.error(getApiError(error).message);
      setBusyAction('');
    }
  }

  async function runMailboxScan({ serviceKey, contextLabel } = {}) {
    if (busyAction) return;
    setBusyAction(`scan-gmail-${serviceKey || 'all'}`);
    try {
      const result = await scanMailbox('gmail', { serviceKey });
      setConnectorModal(null);
      setGmail((current) =>
        current
          ? { ...current, lastSyncedAt: result.lastSyncedAt, needsReconnect: false }
          : current,
      );
      applyReview(result, {
        source: 'gmail',
        contextLabel: contextLabel || 'Gmail billing receipts',
      });
    } catch (error) {
      setConnectorModal(null);
      toast.error(getApiError(error).message);
      loadConnections();
    } finally {
      setBusyAction('');
    }
  }

  async function handleScanSample(service) {
    if (busyAction) return;
    setBusyAction(`sample-${service.key}`);
    const sample = buildSampleReceipt(service, { currency, now: new Date() });
    setConnectorModal(null);
    setReceiptText(sample);
    setReceiptFile(null);
    setReceiptFileError('');
    setReceiptError('');
    updateTab('receipts');
    try {
      const result = await scanReceiptText(sample);
      setReceiptText('');
      applyReview(result, {
        source: 'receipt',
        contextLabel: `Sample receipt for ${service.name}`,
      });
    } catch (error) {
      setReceiptError(getApiError(error).message);
    } finally {
      setBusyAction('');
    }
  }

  function handleManual(service) {
    setConnectorModal(null);
    const params = new URLSearchParams({
      new: '1',
      name: service.name,
      vendor: service.vendor,
      category: service.category,
    });
    navigate(`/subscriptions?${params.toString()}`);
  }

  async function handleConfirmDisconnect() {
    if (disconnecting) return;
    setDisconnecting(true);
    try {
      await disconnectMailbox('gmail');
      toast.success('Gmail disconnected.');
      setDisconnectOpen(false);
      await loadConnections();
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setDisconnecting(false);
    }
  }

  function chooseReceiptFile(file) {
    if (!file) return;
    const error = validateReceiptFile(file);
    setReceiptError('');
    if (error) {
      setReceiptFile(null);
      setReceiptFileError(error);
      return;
    }
    setReceiptFileError('');
    setReceiptFile(file);
  }

  function chooseStatementFile(file) {
    if (!file) return;
    const error = validateStatementFile(file);
    setStatementError('');
    if (error) {
      setStatementFile(null);
      setStatementError(error);
      return;
    }
    setStatementError('');
    setStatementFile(file);
  }

  const receiptDrop = useDropzone(chooseReceiptFile, receiptPending);
  const statementDrop = useDropzone(chooseStatementFile, statementPending);

  async function handleReceiptSubmit() {
    if (receiptPending) return;
    setReceiptError('');
    setReceiptFileError('');
    if (!receiptFile) {
      const text = receiptText.trim();
      if (!text) {
        setReceiptError('Upload a receipt file or paste receipt text first.');
        return;
      }
      if (text.length < 12) {
        setReceiptError('Paste a bit more of the receipt so Duely can read it.');
        return;
      }
      setReceiptPending(true);
      try {
        const result = await scanReceiptText(text);
        setReceiptText('');
        applyReview(result, { source: 'receipt', contextLabel: 'Pasted receipt' });
      } catch (error) {
        setReceiptError(getApiError(error).message);
      } finally {
        setReceiptPending(false);
      }
      return;
    }

    const file = receiptFile;
    setReceiptPending(true);
    try {
      const result = await scanReceiptFile(file);
      setReceiptFile(null);
      applyReview(result, { source: 'receipt', contextLabel: file.name });
    } catch (error) {
      setReceiptError(getApiError(error).message);
    } finally {
      setReceiptPending(false);
    }
  }

  function loadSampleIntoTextarea() {
    if (!selectedSample) return;
    setReceiptText(buildSampleReceipt(selectedSample, { currency, now: new Date() }));
    setReceiptFile(null);
    setReceiptFileError('');
    setReceiptError('');
  }

  async function handleStatementSubmit() {
    if (statementPending) return;
    if (!statementFile) {
      setStatementError('Choose a statement CSV file first.');
      return;
    }
    setStatementPending(true);
    setStatementError('');
    try {
      const result = await scanStatement(statementFile, statementDate);
      const filename = statementFile.name;
      setStatementFile(null);
      applyReview(result, { source: 'statement', contextLabel: filename });
    } catch (error) {
      setStatementError(getApiError(error).message);
    } finally {
      setStatementPending(false);
    }
  }

  const gmailAvailable = Boolean(gmail && (gmail.configured || gmail.connected));
  const gmailConnected = Boolean(gmail && gmail.connected);
  const gmailScanning = busyAction === 'scan-gmail-all';
  const gmailConnecting = busyAction === 'connect-gmail';

  return (
    <>
      <PageHeader
        title="Connectors"
        subtitle="Find subscriptions from receipts, statements and Gmail, then review every match before saving."
        actions={
          <Link to="/subscriptions?new=1" className="btn btn--ghost">
            <Icon name="plus" size={17} />
            Add manually
          </Link>
        }
      />

      <div className="connector-tabs" role="tablist" aria-label="Ways to add subscriptions">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`connector-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls="connector-panel"
            className={`connector-tab${activeTab === tab.id ? ' connector-tab--active' : ''}`}
            onClick={() => updateTab(tab.id)}
          >
            <Icon name={tab.icon} size={17} />
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id="connector-panel"
        role="tabpanel"
        aria-labelledby={`connector-tab-${activeTab}`}
        className="connector-panel"
      >
        {activeTab === 'connect' ? (
          <>
            <section className="connectors-how" aria-labelledby="how-discovery-heading">
              <div className="connectors-how__intro">
                <span className="connectors-kicker">How it works</span>
                <h2 id="how-discovery-heading" className="card__title">
                  Where Duely gets your subscription details
                </h2>
                <p className="card__subtitle">
                  Duely never asks for the password of a tool you track. It reads billing receipts
                  you choose to share, then lets you approve every match.
                </p>
              </div>
              <ol className="how-steps">
                {HOW_STEPS.map((step, index) => (
                  <li key={step.title} className="how-step">
                    <span className="how-step__num" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <b>{step.title}</b>
                      <p>{step.copy}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="card connectors-section" aria-labelledby="sources-heading">
              <div className="connectors-section__head">
                <div>
                  <span className="connectors-kicker">Sources</span>
                  <h2 id="sources-heading" className="card__title">
                    Choose where to look
                  </h2>
                  <p className="card__subtitle">
                    Start with any source below. Every match lands in the same review list before
                    anything is saved.
                  </p>
                </div>
              </div>

              {connectionsLoading ? (
                <div className="source-grid" aria-hidden="true">
                  <div className="source-card source-card--loading">
                    <Skeleton width={42} height={42} radius={12} />
                    <Skeleton width="55%" height={16} />
                    <Skeleton width="85%" height={12} />
                  </div>
                  <div className="source-card source-card--loading">
                    <Skeleton width={42} height={42} radius={12} />
                    <Skeleton width="55%" height={16} />
                    <Skeleton width="85%" height={12} />
                  </div>
                </div>
              ) : connectionsError ? (
                <ErrorPanel
                  title="Couldn't check Gmail connection"
                  message={connectionsError}
                  onRetry={() => {
                    setConnectionsLoading(true);
                    loadConnections();
                  }}
                />
              ) : (
                <div className="source-grid">
                  {gmailAvailable ? (
                    <article className="source-card source-card--gmail">
                      <div className="source-card__head">
                        <ServiceLogo logoKey="gmail" name="Gmail" size={42} />
                        <div>
                          <h3>Gmail inbox</h3>
                          <p>{gmailConnected ? gmail.email : 'Read-only access'}</p>
                        </div>
                        {gmailConnected ? (
                          <span
                            className={`source-badge ${
                              gmail.needsReconnect ? 'source-badge--warn' : 'source-badge--ok'
                            }`}
                          >
                            {gmail.needsReconnect ? 'Reconnect needed' : 'Connected'}
                          </span>
                        ) : null}
                      </div>
                      <p className="source-card__copy">
                        {gmailConnected
                          ? 'Duely scans billing receipts and renewal notices from the last 18 months. Email bodies are never stored.'
                          : 'Connect Gmail to find subscription receipts automatically. Read-only access, encrypted tokens, disconnect any time.'}
                      </p>
                      {gmailConnected ? (
                        <p className="source-card__meta">
                          Last scan: {formatSyncTime(gmail.lastSyncedAt)}
                        </p>
                      ) : null}
                      <div className="source-card__actions">
                        {!gmailConnected ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={handleConnect}
                            disabled={Boolean(busyAction)}
                          >
                            {gmailConnecting ? (
                              <Spinner size={15} />
                            ) : (
                              <Icon name="mail" size={16} />
                            )}
                            {gmailConnecting ? 'Opening…' : 'Connect Gmail'}
                          </button>
                        ) : null}
                        {gmailConnected && gmail.needsReconnect ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={handleConnect}
                            disabled={Boolean(busyAction)}
                          >
                            {gmailConnecting ? (
                              <Spinner size={15} />
                            ) : (
                              <Icon name="refresh" size={16} />
                            )}
                            {gmailConnecting ? 'Opening…' : 'Reconnect Gmail'}
                          </button>
                        ) : null}
                        {gmailConnected && !gmail.needsReconnect ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => runMailboxScan()}
                            disabled={Boolean(busyAction)}
                          >
                            {gmailScanning ? (
                              <Spinner size={15} />
                            ) : (
                              <Icon name="refresh" size={16} />
                            )}
                            {gmailScanning ? 'Scanning…' : 'Scan inbox'}
                          </button>
                        ) : null}
                        {gmailConnected ? (
                          <button
                            type="button"
                            className="btn btn--text btn--danger-text"
                            onClick={() => setDisconnectOpen(true)}
                            disabled={Boolean(busyAction)}
                          >
                            Disconnect
                          </button>
                        ) : null}
                      </div>
                    </article>
                  ) : null}

                  <article className="source-card">
                    <div className="source-card__head">
                      <span className="source-card__icon" aria-hidden="true">
                        <Icon name="receipt" size={21} />
                      </span>
                      <div>
                        <h3>Receipt or email</h3>
                        <p>Upload or paste a receipt</p>
                      </div>
                    </div>
                    <p className="source-card__copy">
                      Give Duely an exported email (.eml) or paste receipt text. It reads the plan,
                      amount, billing cycle and renewal date.
                    </p>
                    <div className="source-card__actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => updateTab('receipts')}
                      >
                        Open receipt scan
                        <Icon name="arrow-right" size={15} />
                      </button>
                    </div>
                  </article>

                  <article className="source-card">
                    <div className="source-card__head">
                      <span className="source-card__icon" aria-hidden="true">
                        <Icon name="bank" size={21} />
                      </span>
                      <div>
                        <h3>Bank statement</h3>
                        <p>Upload a transaction CSV</p>
                      </div>
                    </div>
                    <p className="source-card__copy">
                      Upload a CSV from your bank or card. Duely groups repeating amounts and
                      regular intervals into candidate subscriptions.
                    </p>
                    <div className="source-card__actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => updateTab('statement')}
                      >
                        Open statement scan
                        <Icon name="arrow-right" size={15} />
                      </button>
                    </div>
                  </article>
                </div>
              )}
            </section>

            <section className="card connectors-section" aria-labelledby="services-heading">
              <div className="connectors-section__head connectors-section__head--wrap">
                <div>
                  <span className="connectors-kicker">Popular tools</span>
                  <h2 id="services-heading" className="card__title">
                    Add a service faster
                  </h2>
                  <p className="card__subtitle">
                    Duely recognises these 90+ services in receipts and statements. Pick one to
                    scan a matching receipt, try a sample, or enter it manually.
                  </p>
                </div>
                <div className="connector-search input-icon-wrap">
                  <span className="input-icon-wrap__icon" aria-hidden="true">
                    <Icon name="search" size={17} />
                  </span>
                  <label className="sr-only" htmlFor="connector-search">
                    Search services
                  </label>
                  <input
                    id="connector-search"
                    type="search"
                    className="input"
                    placeholder="Search 90+ services"
                    value={serviceQuery}
                    onChange={(event) => setServiceQuery(event.target.value)}
                  />
                </div>
              </div>

              {catalogLoading ? (
                <div className="connector-grid" aria-hidden="true">
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div key={index} className="connector-tile connector-tile--loading">
                      <Skeleton width={40} height={40} radius={12} />
                      <Skeleton width="70%" height={14} />
                      <Skeleton width="45%" height={11} />
                    </div>
                  ))}
                </div>
              ) : catalogError ? (
                <ErrorPanel
                  title="Couldn't load the service list"
                  message={catalogError}
                  onRetry={loadCatalog}
                />
              ) : filteredServices.length === 0 ? (
                <div className="connector-empty">
                  <Icon name="search" size={22} />
                  <p>No services match “{serviceQuery.trim()}”. Try a shorter name.</p>
                </div>
              ) : (
                <div className="connector-grid">
                  {filteredServices.map((service) => {
                    const trackedSub = findTrackedService(tracked, service);
                    const color = CATEGORY_COLOR_VAR[service.category] || 'var(--chart-8)';
                    return (
                      <article key={service.key} className="connector-tile">
                        <div className="connector-tile__top">
                          <ServiceLogo
                            logoKey={service.key}
                            name={service.name}
                            size={42}
                            tileColor={color}
                          />
                          <span className="connector-tile__category">{service.category}</span>
                        </div>
                        <div className="connector-tile__body">
                          <h3>{service.name}</h3>
                          <p>
                            {service.vendor}
                            <span className="connector-tile__inline-cat">
                              {' '}
                              · {service.category}
                            </span>
                          </p>
                        </div>
                        {trackedSub ? (
                          <Link
                            to={`/subscriptions?q=${encodeURIComponent(trackedSub.name)}`}
                            className="connector-tile__tracked"
                          >
                            <Icon name="check" size={14} />
                            Tracked
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="connector-tile__action"
                            aria-label={`Add ${service.name}`}
                            onClick={() => setConnectorModal(service)}
                          >
                            Add
                            <Icon name="arrow-right" size={15} />
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {!catalogLoading && !catalogError && catalog.length > 0 ? (
                <div className="connector-grid__foot">
                  {serviceQuery.trim() ? (
                    <span>
                      {filteredServices.length}{' '}
                      {pluralize(filteredServices.length, 'service')} match “{serviceQuery.trim()}”
                    </span>
                  ) : (
                    <>
                      <span>
                        Showing {filteredServices.length} of {catalog.length} services
                      </span>
                      <button
                        type="button"
                        className="btn btn--text btn--brand"
                        onClick={() => setShowAll((value) => !value)}
                      >
                        {showAll ? 'Show popular only' : `Show all ${catalog.length} services`}
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </section>
          </>
        ) : null}

        {activeTab === 'receipts' ? (
          <div className="connector-columns">
            <section className="card connectors-section" aria-labelledby="receipt-scan-heading">
              <div className="connectors-section__head">
                <div>
                  <span className="connectors-kicker">Receipt scan</span>
                  <h2 id="receipt-scan-heading" className="card__title">
                    Scan a receipt or email
                  </h2>
                  <p className="card__subtitle">
                    Upload an exported email or paste the text. Duely reads the plan, amount,
                    billing cycle and renewal date.
                  </p>
                </div>
              </div>

              <div className="csv-stack">
                <label
                  className={`dropzone${receiptDrop.active ? ' dropzone--active' : ''}${
                    receiptFile ? ' dropzone--selected' : ''
                  }${receiptPending ? ' dropzone--disabled' : ''}`}
                  htmlFor={receiptInputId}
                  {...receiptDrop.dropProps}
                >
                  <input
                    id={receiptInputId}
                    type="file"
                    accept=".eml,.txt,message/rfc822,text/plain"
                    className="sr-only"
                    disabled={receiptPending}
                    onChange={(event) => {
                      chooseReceiptFile(event.target.files && event.target.files[0]);
                      event.target.value = '';
                    }}
                    aria-describedby={receiptHintId}
                  />
                  <span className="dropzone__icon" aria-hidden="true">
                    <Icon name={receiptFile ? 'check' : 'receipt'} size={22} />
                  </span>
                  <span className="dropzone__title">
                    {receiptFile ? receiptFile.name : 'Drop an .eml or .txt file, or browse'}
                  </span>
                  <span id={receiptHintId} className="dropzone__hint">
                    Up to 1 MB · export the email from your inbox or save a plain text receipt
                  </span>
                </label>

                {receiptFileError ? (
                  <p className="form-error" role="alert">
                    {receiptFileError}
                  </p>
                ) : null}

                <div className="connectors-divider">
                  <span>or paste the email</span>
                </div>

                <div className="field">
                  <label className="sr-only" htmlFor="receipt-text">
                    Receipt or email text
                  </label>
                  <textarea
                    id="receipt-text"
                    className="textarea receipt-textarea"
                    rows={7}
                    placeholder="Paste the receipt or renewal email here…"
                    value={receiptText}
                    onChange={(event) => setReceiptText(event.target.value)}
                    disabled={receiptPending}
                  />
                </div>

                <div className="receipt-samples">
                  <label className="sr-only" htmlFor="receipt-sample">
                    Sample service
                  </label>
                  <select
                    id="receipt-sample"
                    className="select"
                    value={selectedSample?.key || ''}
                    onChange={(event) => setSampleKey(event.target.value)}
                    disabled={receiptPending || sampleServices.length === 0}
                  >
                    {sampleServices.slice(0, 16).map((service) => (
                      <option key={service.key} value={service.key}>
                        {service.name}
                        {service.vendor && service.vendor !== service.name
                          ? ` (${service.vendor})`
                          : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={loadSampleIntoTextarea}
                    disabled={receiptPending || !selectedSample}
                  >
                    <Icon name="sparkles" size={15} />
                    Load sample receipt
                  </button>
                </div>
                <p className="form-hint">
                  Sample receipts are clearly labelled and work exactly like real ones.
                </p>

                {receiptError ? (
                  <div className="form-alert" role="alert">
                    <Icon name="alert" size={18} />
                    <span>{receiptError}</span>
                  </div>
                ) : null}

                <div className="connectors-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleReceiptSubmit}
                    disabled={receiptPending || (!receiptFile && !receiptText.trim())}
                  >
                    {receiptPending ? (
                      <Spinner size={16} />
                    ) : (
                      <Icon name="sparkles" size={17} />
                    )}
                    {receiptPending ? 'Reading receipt…' : 'Find subscription'}
                  </button>
                  {receiptFile || receiptText ? (
                    <button
                      type="button"
                      className="btn btn--text"
                      onClick={() => {
                        setReceiptFile(null);
                        setReceiptText('');
                        setReceiptError('');
                        setReceiptFileError('');
                      }}
                      disabled={receiptPending}
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            </section>

            <aside className="card connectors-side-card" aria-labelledby="receipt-tips-heading">
              <span className="connectors-side-card__icon" aria-hidden="true">
                <Icon name="sparkles" size={20} />
              </span>
              <h2 id="receipt-tips-heading" className="card__title">
                What Duely reads
              </h2>
              <ul className="connectors-points">
                <li>Service and plan name, such as ChatGPT Plus or Figma Professional</li>
                <li>Amount charged, ignoring tax and discount lines where possible</li>
                <li>Billing cycle: monthly, quarterly or yearly</li>
                <li>Next renewal date, or the receipt date rolled forward by cycle</li>
                <li>A category suggestion you can change during review</li>
              </ul>
              <p className="connectors-side-card__note">
                Receipt files and pasted text are read in memory and never stored. Only the
                subscription details you confirm are saved.
              </p>
            </aside>
          </div>
        ) : null}

        {activeTab === 'statement' ? (
          <div className="connector-columns">
            <section className="card connectors-section" aria-labelledby="statement-scan-heading">
              <div className="connectors-section__head">
                <div>
                  <span className="connectors-kicker">Statement scan</span>
                  <h2 id="statement-scan-heading" className="card__title">
                    Scan a bank statement
                  </h2>
                  <p className="card__subtitle">
                    Upload a CSV of transactions. Duely groups repeating amounts and regular
                    intervals into candidate subscriptions for you to review.
                  </p>
                </div>
              </div>

              <div className="csv-stack">
                <label
                  className={`dropzone${statementDrop.active ? ' dropzone--active' : ''}${
                    statementFile ? ' dropzone--selected' : ''
                  }${statementPending ? ' dropzone--disabled' : ''}`}
                  htmlFor={statementInputId}
                  {...statementDrop.dropProps}
                >
                  <input
                    id={statementInputId}
                    type="file"
                    accept=".csv,text/csv,application/vnd.ms-excel"
                    className="sr-only"
                    disabled={statementPending}
                    onChange={(event) => {
                      chooseStatementFile(event.target.files && event.target.files[0]);
                      event.target.value = '';
                    }}
                    aria-describedby={statementHintId}
                  />
                  <span className="dropzone__icon" aria-hidden="true">
                    <Icon name={statementFile ? 'check' : 'bank'} size={22} />
                  </span>
                  <span className="dropzone__title">
                    {statementFile ? statementFile.name : 'Drop your statement CSV here, or browse'}
                  </span>
                  <span id={statementHintId} className="dropzone__hint">
                    Up to 1 MB · one transaction per row with date, description and amount
                  </span>
                </label>

                <div className="statement-options">
                  <div className="field">
                    <label className="label" htmlFor="statement-date-format">
                      Date format
                    </label>
                    <select
                      id="statement-date-format"
                      className="select"
                      value={statementDate}
                      onChange={(event) => setStatementDate(event.target.value)}
                      disabled={statementPending}
                    >
                      <option value="auto">Auto-detect</option>
                      <option value="dmy">Day first (31/12/2026)</option>
                      <option value="mdy">Month first (12/31/2026)</option>
                    </select>
                  </div>
                  <a
                    className="btn btn--ghost btn--sm statement-sample-link"
                    href="/duely-sample-statement.csv"
                    download="duely-sample-statement.csv"
                  >
                    <Icon name="download" size={15} />
                    Download sample statement
                  </a>
                </div>

                {statementError ? (
                  <div className="form-alert" role="alert">
                    <Icon name="alert" size={18} />
                    <span>{statementError}</span>
                  </div>
                ) : null}

                <div className="connectors-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleStatementSubmit}
                    disabled={statementPending || !statementFile}
                  >
                    {statementPending ? (
                      <Spinner size={16} />
                    ) : (
                      <Icon name="search" size={17} />
                    )}
                    {statementPending ? 'Reading statement…' : 'Find recurring charges'}
                  </button>
                  {statementFile ? (
                    <button
                      type="button"
                      className="btn btn--text"
                      onClick={() => {
                        setStatementFile(null);
                        setStatementError('');
                      }}
                      disabled={statementPending}
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            </section>

            <aside className="card connectors-side-card" aria-labelledby="statement-tips-heading">
              <span className="connectors-side-card__icon" aria-hidden="true">
                <Icon name="bank" size={20} />
              </span>
              <h2 id="statement-tips-heading" className="card__title">
                How detection works
              </h2>
              <ul className="connectors-points">
                <li>Needs at least two charges with a steady amount and a regular interval</li>
                <li>
                  Recognises monthly, quarterly and yearly cycles, then rolls the next renewal
                  forward to an upcoming date
                </li>
                <li>Skips groceries, utilities and other charges that vary too much</li>
                <li>
                  Uses columns named date, description or narration, and amount, debit or
                  withdrawal. Semicolon files work too.
                </li>
              </ul>
              <p className="connectors-side-card__note">
                The statement is read in memory and never stored. Try the sample statement to see
                the flow without sharing real transactions.
              </p>
            </aside>
          </div>
        ) : null}

        {activeTab === 'csv' ? (
          <div className="csv-grid">
            <CsvImportPanel />
            <CsvExportPanel />
          </div>
        ) : null}
      </div>

      <div ref={reviewRef} className="review-anchor">
        {review ? (
          <DiscoveryReview
            result={review}
            currency={currency}
            onDismiss={() => setReview(null)}
            onAdded={loadTracked}
          />
        ) : null}
      </div>

      {connectorModal ? (
        <ConnectorModal
          service={connectorModal}
          gmail={gmail}
          busyAction={busyAction}
          onClose={() => {
            if (!busyAction) setConnectorModal(null);
          }}
          onConnectGmail={handleConnect}
          onScanMailbox={(service) =>
            runMailboxScan({
              serviceKey: service.key,
              contextLabel: `Gmail receipts for ${service.name}`,
            })
          }
          onScanSample={handleScanSample}
          onManual={handleManual}
        />
      ) : null}

      {disconnectOpen ? (
        <ConfirmDialog
          title="Disconnect Gmail?"
          confirmLabel="Disconnect"
          pendingLabel="Disconnecting…"
          pending={disconnecting}
          onClose={() => {
            if (disconnecting) return;
            setDisconnectOpen(false);
          }}
          onConfirm={handleConfirmDisconnect}
        >
          <p>
            Duely will stop scanning this mailbox and delete the stored access token. Subscription
            alerts you already added stay in your account.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
