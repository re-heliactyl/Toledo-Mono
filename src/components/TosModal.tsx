import { Button as RawButton } from "@/components/ui/button";
import {
  Dialog as RawDialog,
  DialogContent as RawDialogContent,
  DialogDescription as RawDialogDescription,
  DialogFooter as RawDialogFooter,
  DialogHeader as RawDialogHeader,
  DialogTitle as RawDialogTitle,
} from "@/components/ui/dialog";
import { Check, ExternalLink, FileText } from 'lucide-react';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type HTMLAttributes, type ReactNode } from 'react';
import { useSettings } from '@/hooks/useSettings';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
}

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

const Button = RawButton as unknown as ComponentType<ButtonProps>;
const Dialog = RawDialog as unknown as ComponentType<DialogProps>;
const DialogContent = RawDialogContent as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const DialogDescription = RawDialogDescription as unknown as ComponentType<HTMLAttributes<HTMLParagraphElement>>;
const DialogFooter = RawDialogFooter as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const DialogHeader = RawDialogHeader as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const DialogTitle = RawDialogTitle as unknown as ComponentType<HTMLAttributes<HTMLHeadingElement>>;

export const SESSION_TOS_KEY = 'ov_tos_accepted';

export function clearTosAcceptance(): void {
  try {
    sessionStorage.removeItem(SESSION_TOS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface UseTosGateReturn {
  tosOpen: boolean;
  withTosGate: (action: () => void) => void;
  handleTosAccept: () => void;
  handleTosCancel: () => void;
}

export function useTosGate(): UseTosGateReturn {
  const [tosOpen, setTosOpen] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const withTosGate = (action: () => void): void => {
    let accepted = false;
    try {
      accepted = sessionStorage.getItem(SESSION_TOS_KEY) === 'true';
    } catch {
      accepted = false;
    }

    if (accepted) {
      action();
    } else {
      pendingActionRef.current = action;
      setTosOpen(true);
    }
  };

  const handleTosAccept = (): void => {
    try {
      sessionStorage.setItem(SESSION_TOS_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setTosOpen(false);
    if (pendingActionRef.current) {
      const pending = pendingActionRef.current;
      pendingActionRef.current = null;
      pending();
    }
  };

  const handleTosCancel = (): void => {
    setTosOpen(false);
    pendingActionRef.current = null;
  };

  return {
    tosOpen,
    withTosGate,
    handleTosAccept,
    handleTosCancel,
  };
}

function resolveLegalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export interface TosModalProps {
  open: boolean;
  onAccept: () => void;
  onCancel: () => void;
}

export function TosModal({ open, onAccept, onCancel }: TosModalProps) {
  const { settings } = useSettings();
  const [checked, setChecked] = useState(false);

  const hostName = typeof settings?.name === 'string' && settings.name.trim()
    ? settings.name.trim()
    : 'this platform';
  const legal = settings?.legal && typeof settings.legal === 'object'
    ? (settings.legal as Record<string, unknown>)
    : null;
  const tosUrl = resolveLegalUrl(legal?.tosUrl ?? settings?.tosUrl);
  const termsOfSaleUrl = resolveLegalUrl(legal?.termsOfSaleUrl ?? settings?.termsOfSaleUrl);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="bg-th-raised border border-white/5 text-white sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base">Accept Terms & Conditions</DialogTitle>
          <DialogDescription className="text-th-muted text-xs mt-1">
            Required before any purchase on {hostName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <p className="text-sm text-th-muted leading-relaxed">
            Before proceeding with a purchase (credit or coins), you must accept
            the Terms of Service and Terms of Sale of {hostName}.
          </p>

          {(tosUrl || termsOfSaleUrl) && (
            <div className="flex flex-col gap-2">
              {tosUrl && (
                <a
                  href={tosUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-lg border border-th-line hover:border-white/20 hover:bg-white/5 transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-th-muted" />
                    <span className="text-sm font-medium">Terms of Service (ToS)</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-th-muted group-hover:text-white transition-colors" />
                </a>
              )}
              {termsOfSaleUrl && (
                <a
                  href={termsOfSaleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-lg border border-th-line hover:border-white/20 hover:bg-white/5 transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-th-muted" />
                    <span className="text-sm font-medium">Terms of Sale</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-th-muted group-hover:text-white transition-colors" />
                </a>
              )}
            </div>
          )}

          {/* Big easy-click checkbox row — entire row is clickable */}
          <button
            type="button"
            onClick={() => setChecked(v => !v)}
            className={`w-full flex items-center gap-4 p-4 rounded-lg border transition-all text-left ${
              checked
                ? 'border-white/30 bg-white/5'
                : 'border-th-line hover:border-white/20 hover:bg-white/[0.03]'
            }`}
          >
            <div className={`flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
              checked ? 'bg-white border-white' : 'bg-transparent border-white/30'
            }`}>
              {checked && <Check className="w-3 h-3 text-black" strokeWidth={3} />}
            </div>
            <span className="text-sm text-th-muted leading-relaxed">
              I have read and agree to the{' '}
              {tosUrl ? (
                <a href={tosUrl} target="_blank" rel="noreferrer" className="text-white hover:underline" onClick={e => e.stopPropagation()}>Terms of Service</a>
              ) : (
                <span className="text-white">Terms of Service</span>
              )}
              {' '}and the{' '}
              {termsOfSaleUrl ? (
                <a href={termsOfSaleUrl} target="_blank" rel="noreferrer" className="text-white hover:underline" onClick={e => e.stopPropagation()}>Terms of Sale</a>
              ) : (
                <span className="text-white">Terms of Sale</span>
              )}
              {' '}of {hostName}.
            </span>
          </button>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={onCancel}
            className="text-th-muted hover:text-white hover:bg-white/5"
          >
            Cancel
          </Button>
          <Button
            onClick={() => { if (checked) onAccept(); }}
            disabled={!checked}
            className="bg-white text-black hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4 mr-2" />
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
