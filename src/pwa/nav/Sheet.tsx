import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useIsPresent, type PanInfo } from 'framer-motion';
import { LoaderCircle } from 'lucide-react';
import { haptic } from '../haptics';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  ariaLabel?: string;
  children: ReactNode;
}

function sheetRoot(): HTMLElement {
  return document.querySelector<HTMLElement>('.app') ?? document.body;
}

/** Stops catching taps as soon as the sheet starts closing, so the screen below is usable at once. */
function SheetRoot({ children }: { children: ReactNode }) {
  const present = useIsPresent();
  return (
    <div className="app-sheet-root" style={{ pointerEvents: present ? 'auto' : 'none' }}>
      {children}
    </div>
  );
}

/** iOS-style bottom sheet: slides up, dims the screen, drag down to dismiss. */
export function Sheet({ open, onClose, title, ariaLabel, children }: SheetProps) {
  const controls = useDragControls();
  const [mounted, setMounted] = useState(open);

  if (open && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const container = useMemo(() => (mounted ? sheetRoot() : null), [mounted]);

  if (!mounted || !container) {
    return null;
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return (
    <>
      {createPortal(
        <AnimatePresence onExitComplete={() => setMounted(false)}>
          {open && (
            <SheetRoot>
              <motion.div
                className="app-sheet-backdrop"
                onClick={onClose}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              />
              <motion.div
                className="app-sheet"
                role="dialog"
                aria-modal
                aria-label={title ?? ariaLabel}
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 34, stiffness: 380, mass: 0.9 }}
                drag="y"
                dragControls={controls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0.05, bottom: 0.9 }}
                onDragEnd={onDragEnd}
              >
                <div className="app-sheet-grabber" onPointerDown={(e) => controls.start(e)}>
                  <span />
                </div>
                {title && (
                  <div className="app-sheet-title" onPointerDown={(e) => controls.start(e)}>
                    {title}
                  </div>
                )}
                <div className="app-sheet-body">{children}</div>
              </motion.div>
            </SheetRoot>
          )}
        </AnimatePresence>,
        container
      )}
    </>
  );
}

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | void;
  children?: ReactNode;
  confirmDisabled?: boolean;
}

/** Confirmation sheet for anything irreversible or disruptive. */
export function ConfirmSheet({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  children,
  confirmDisabled = false,
}: ConfirmProps) {
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    try {
      await onConfirm();
      haptic(destructive ? 'warning' : 'success');
      onClose();
    } catch {
      // The caller reports the error.
    } finally {
      setPending(false);
    }
  };

  return (
    <Sheet open={open} onClose={pending ? () => undefined : onClose} title={title}>
      {message && <p className="app-sheet-message">{message}</p>}
      {children}
      <div className="app-sheet-actions">
        <button
          className={destructive ? 'app-button app-button--destructive app-button--block' : 'app-button app-button--primary app-button--block'}
          onClick={confirm}
          disabled={pending || confirmDisabled}
        >
          {pending && <LoaderCircle size={16} className="app-spin" />}
          {confirmLabel}
        </button>
        <button className="app-button app-button--ghost app-button--block" onClick={onClose} disabled={pending}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

export interface SheetAction {
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  onSelect: () => void;
}

/** List of actions, like the iOS action sheet. */
export function ActionSheet({ open, onClose, title, actions }: {
  open: boolean;
  onClose: () => void;
  title?: string;
  actions: SheetAction[];
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="app-panel">
        {actions.map((action) => (
          <button
            key={action.label}
            className={action.destructive ? 'app-row app-row--destructive' : 'app-row'}
            onClick={() => {
              haptic();
              onClose();
              action.onSelect();
            }}
          >
            {action.icon && <span className="app-row-icon">{action.icon}</span>}
            <span className="app-row-main app-row-name">{action.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}


interface PromptProps {
  open: boolean;
  onClose: () => void;
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  hint?: ReactNode;
  confirmLabel: string;
  /** Returns an error message, or null when the value is valid. */
  validate?: (value: string) => string | null;
  onConfirm: (value: string) => Promise<unknown>;
  inputMode?: 'text' | 'numeric' | 'email';
}

/** Sheet with a single text field (rename, new folder, move…). */
export function PromptSheet({
  open,
  onClose,
  title,
  label,
  initialValue = '',
  placeholder,
  hint,
  confirmLabel,
  validate,
  onConfirm,
  inputMode = 'text',
}: PromptProps) {
  const [value, setValue] = useState(initialValue);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) setValue(initialValue);
  }, [open, initialValue]);

  const error = value.trim() && validate ? validate(value.trim()) : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || error) return;
    setPending(true);
    try {
      await onConfirm(trimmed);
      onClose();
    } catch {
      // The caller reports the error.
    } finally {
      setPending(false);
    }
  };

  return (
    <Sheet open={open} onClose={pending ? () => undefined : onClose} title={title}>
      <form onSubmit={submit}>
        <label className="app-field">
          <span className="app-field-label">{label}</span>
          <input
            className="app-input"
            value={value}
            placeholder={placeholder}
            inputMode={inputMode}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            onChange={(e) => setValue(e.target.value)}
          />
          {(error || hint) && <span className={error ? 'app-field-hint app-field-hint--error' : 'app-field-hint'}>{error ?? hint}</span>}
        </label>
        <div className="app-sheet-actions">
          <button type="submit" className="app-button app-button--primary app-button--block" disabled={pending || !value.trim() || Boolean(error)}>
            {pending && <LoaderCircle size={16} className="app-spin" />}
            {confirmLabel}
          </button>
          <button type="button" className="app-button app-button--ghost app-button--block" onClick={onClose} disabled={pending}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}
