import Icon from './Icon';
import Modal from './Modal';
import Spinner from './Spinner';

export default function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Delete',
  pendingLabel = 'Deleting…',
  onConfirm,
  onClose,
  pending = false,
  error = '',
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="confirm"
      pending={pending}
      footer={
        <>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onClose}
            disabled={pending}
            data-autofocus
          >
            Cancel
          </button>
          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={pending}>
            {pending ? <Spinner size={16} /> : <Icon name="trash" size={16} />}
            {pending ? pendingLabel : confirmLabel}
          </button>
        </>
      }
    >
      {children}
      {error ? (
        <p className="form-error modal__error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
