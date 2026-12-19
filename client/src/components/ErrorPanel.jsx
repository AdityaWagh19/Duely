import Icon from './Icon';

export default function ErrorPanel({
  title = 'Something went wrong',
  message = 'Please try again.',
  onRetry,
  retryLabel = 'Retry',
}) {
  return (
    <div className="error-panel" role="alert">
      <span className="error-panel__icon" aria-hidden="true">
        <Icon name="alert" size={24} />
      </span>
      <h2 className="error-panel__title">{title}</h2>
      {message ? <p className="error-panel__message">{message}</p> : null}
      {onRetry ? (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          <Icon name="refresh" size={16} />
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
