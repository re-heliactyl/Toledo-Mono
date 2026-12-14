import type { ComponentType, HTMLAttributes, ReactNode } from 'react';
import {
  AlertDialog as RawAlertDialog,
  AlertDialogAction as RawAlertDialogAction,
  AlertDialogCancel as RawAlertDialogCancel,
  AlertDialogContent as RawAlertDialogContent,
  AlertDialogDescription as RawAlertDialogDescription,
  AlertDialogFooter as RawAlertDialogFooter,
  AlertDialogHeader as RawAlertDialogHeader,
  AlertDialogTitle as RawAlertDialogTitle,
  AlertDialogTrigger as RawAlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface AlertDialogProps {
  children?: ReactNode;
}

interface AlertDialogTriggerProps {
  asChild?: boolean;
  children?: ReactNode;
}

const AlertDialog = RawAlertDialog as unknown as ComponentType<AlertDialogProps>;
const AlertDialogTrigger = RawAlertDialogTrigger as unknown as ComponentType<AlertDialogTriggerProps>;
const AlertDialogContent = RawAlertDialogContent as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const AlertDialogHeader = RawAlertDialogHeader as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const AlertDialogTitle = RawAlertDialogTitle as unknown as ComponentType<HTMLAttributes<HTMLHeadingElement>>;
const AlertDialogDescription = RawAlertDialogDescription as unknown as ComponentType<HTMLAttributes<HTMLParagraphElement>>;
const AlertDialogFooter = RawAlertDialogFooter as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const AlertDialogCancel = RawAlertDialogCancel as unknown as ComponentType<HTMLAttributes<HTMLButtonElement>>;
const AlertDialogAction = RawAlertDialogAction as unknown as ComponentType<HTMLAttributes<HTMLButtonElement>>;

export interface ConfirmDialogProps {
  trigger: ReactNode;
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  variant?: 'default' | 'destructive';
}

export function ConfirmDialog({
  trigger,
  title = 'Are you sure?',
  description = 'This action cannot be undone.',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  variant = 'default',
}: ConfirmDialogProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {trigger}
      </AlertDialogTrigger>
      <AlertDialogContent className="bg-neutral-950 border border-neutral-800">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-white">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-neutral-400">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="bg-transparent text-white border-neutral-700 hover:bg-neutral-800">
            {cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={variant === 'destructive' ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-white text-black hover:bg-neutral-200'}
          >
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
