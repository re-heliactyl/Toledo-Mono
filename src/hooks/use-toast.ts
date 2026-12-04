import type { ReactNode } from 'react';
import { toast as sonnerToast } from 'sonner';

export type ToastVariant = 'default' | 'destructive' | 'warning' | 'success' | (string & {});

export interface ToastOptions {
  title?: ReactNode;
  description?: ReactNode;
  variant?: ToastVariant;
  duration?: number;
  errorCode?: string;
  cause?: string;
  suggestion?: string;
  errorDetails?: unknown;
  action?: ReactNode;
}

export interface ToastHandle {
  id: string | number;
  dismiss: () => void;
  update: (props: ToastOptions) => void;
}

function formatErrorDescription(
  description: ReactNode,
  cause?: string,
  suggestion?: string,
): ReactNode {
  if (!cause && !suggestion) {
    return description;
  }

  const base = typeof description === 'string' ? description : '';
  const parts = [base, cause ? `Reason: ${cause}` : '', suggestion ? `Tip: ${suggestion}` : ''].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(' — ') : description;
}

export function toast({
  title,
  description,
  variant = 'default',
  duration,
  errorCode,
  cause,
  suggestion,
}: ToastOptions): ToastHandle {
  const formattedDescription =
    variant === 'destructive' ? formatErrorDescription(description, cause, suggestion) : description;

  const heading = title ?? formattedDescription ?? '';
  const body = title && formattedDescription ? formattedDescription : undefined;
  const label = errorCode && typeof heading === 'string' ? `[${errorCode}] ${heading}` : heading;

  const options = {
    ...(body !== undefined ? { description: body } : {}),
    ...(duration !== undefined ? { duration } : {}),
  };

  let id: string | number;
  if (variant === 'destructive') {
    id = sonnerToast.error(label, options);
  } else if (variant === 'warning') {
    id = sonnerToast.warning(label, options);
  } else if (variant === 'success') {
    id = sonnerToast.success(label, options);
  } else {
    id = sonnerToast(label, options);
  }

  return {
    id,
    dismiss: () => sonnerToast.dismiss(id),
    update: () => {},
  };
}

export function useToast() {
  return {
    toast,
    dismiss: (toastId?: string | number) => sonnerToast.dismiss(toastId),
    toasts: [] as const,
  };
}
