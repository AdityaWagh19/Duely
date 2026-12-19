import Icon from './Icon';
import Modal from './Modal';
import Spinner from './Spinner';

export default function ConnectorModal({
  service,
  gmail,
  busyAction,
  onClose,
  onConnectGmail,
  onScanMailbox,
  onScanSample,
  onManual,
}) {
  const busy = Boolean(busyAction);
  const gmailScanId = `scan-gmail-${service.key}`;
  const gmailReady = Boolean(gmail?.connected && !gmail?.needsReconnect);
  const gmailNeedsReconnect = Boolean(gmail?.connected && gmail?.needsReconnect);
  const canConnectGmail = Boolean(gmail?.configured && !gmailReady);
  const gmailConnectId = 'connect-gmail';

  return (
    <Modal
      title={`Add ${service.name}`}
      onClose={onClose}
      pending={busy}
      footer={
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
      }
    >
      <div className="connect-modal">
        <p className="connect-modal__lead">
          Choose how Duely should get the billing details for {service.name}. No {service.vendor}{' '}
          password is ever requested.
        </p>
        <div className="connect-options">
          {gmailReady ? (
            <button
              type="button"
              className="connect-option"
              onClick={() => onScanMailbox(service)}
              disabled={busy}
            >
              <span className="connect-option__icon" aria-hidden="true">
                <Icon name="mail" size={19} />
              </span>
              <span className="connect-option__copy">
                <b>Scan Gmail for {service.name} receipts</b>
                <small>Search {gmail.email} for billing emails from {service.vendor}.</small>
              </span>
              {busyAction === gmailScanId ? (
                <Spinner size={16} />
              ) : (
                <Icon name="arrow-right" size={17} />
              )}
            </button>
          ) : null}

          {canConnectGmail ? (
            <button
              type="button"
              className="connect-option"
              onClick={onConnectGmail}
              disabled={busy}
            >
              <span className="connect-option__icon" aria-hidden="true">
                <Icon name="mail" size={19} />
              </span>
              <span className="connect-option__copy">
                <b>{gmailNeedsReconnect ? 'Reconnect Gmail' : 'Connect Gmail'}</b>
                <small>
                  {gmailNeedsReconnect
                    ? 'Gmail access expired. Reconnect to scan receipts from your inbox.'
                    : `Read-only access. Connect Gmail, then scan receipts for ${service.name}.`}
                </small>
              </span>
              {busyAction === gmailConnectId ? (
                <Spinner size={16} />
              ) : (
                <Icon name="arrow-right" size={17} />
              )}
            </button>
          ) : null}

          <button
            type="button"
            className="connect-option"
            onClick={() => onScanSample(service)}
            disabled={busy}
          >
            <span className="connect-option__icon" aria-hidden="true">
              <Icon name="receipt" size={19} />
            </span>
            <span className="connect-option__copy">
              <b>Scan a sample receipt</b>
              <small>
                See how Duely reads a {service.name} receipt. Uses a clearly labelled sample.
              </small>
            </span>
            {busyAction === `sample-${service.key}` ? (
              <Spinner size={16} />
            ) : (
              <Icon name="arrow-right" size={17} />
            )}
          </button>

          <button
            type="button"
            className="connect-option"
            onClick={() => onManual(service)}
            disabled={busy}
          >
            <span className="connect-option__icon" aria-hidden="true">
              <Icon name="edit" size={19} />
            </span>
            <span className="connect-option__copy">
              <b>Enter details manually</b>
              <small>Open the subscription form with name, vendor and category filled in.</small>
            </span>
            <Icon name="arrow-right" size={17} />
          </button>
        </div>

        {!gmail?.configured ? (
          <p className="connect-modal__note">
            <Icon name="info" size={15} />
            You can also scan your own receipt or bank statement from the tabs above. Gmail inbox
            scanning appears under Sources when connected.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
