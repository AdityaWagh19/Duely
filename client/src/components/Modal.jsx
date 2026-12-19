import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';

/**
 * Accessible modal built on the native <dialog> element (focus trap, Escape,
 * backdrop). Mount it to open; unmount it to close. Closing is blocked while
 * `pending` is true.
 */
export default function Modal({
  title,
  onClose,
  children,
  footer,
  size = 'form',
  pending = false,
  describedBy,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const mouseDownOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    const preferred = dialog.querySelector('[data-autofocus]');
    if (preferred && typeof preferred.focus === 'function') preferred.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  function requestClose() {
    if (!pending) onClose?.();
  }

  function handleCancel(event) {
    event.preventDefault();
    requestClose();
  }

  function handleMouseDown(event) {
    mouseDownOnBackdrop.current = event.target === dialogRef.current;
  }

  function handleClick(event) {
    if (event.target === dialogRef.current && mouseDownOnBackdrop.current) requestClose();
    mouseDownOnBackdrop.current = false;
  }

  return (
    <dialog
      ref={dialogRef}
      className={`modal modal--${size}`}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      aria-busy={pending || undefined}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      <div className="modal__surface">
        <header className="modal__header">
          <h2 id={titleId} className="modal__title">
            {title}
          </h2>
          <button
            type="button"
            className="btn btn--icon btn--ghost"
            aria-label="Close dialog"
            onClick={requestClose}
            disabled={pending}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
