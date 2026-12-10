import React from 'react';

export interface UiButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'accent'
    | 'outline'
    | 'ghost'
    | 'danger'
    | 'hero';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  extraClass?: string;
}

export const UiButton: React.FC<UiButtonProps> = ({
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  disabled = false,
  extraClass = '',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const variantClass = `btn-${variant}`;
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  const blockClass = block ? 'btn-block' : '';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`btn ${variantClass} ${sizeClass} ${blockClass} ${extraClass} ${className}`.trim()}
      {...rest}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
};

export interface UiCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'compact'
    | 'interactive'
    | 'subtle'
    | 'hero'
    | 'hero-secondary'
    | 'admin';
  extraClass?: string;
}

export const UiCard: React.FC<UiCardProps> = ({
  variant = 'default',
  extraClass = '',
  className = '',
  children,
  ...rest
}) => {
  const variantClass =
    variant === 'default'
      ? 'card'
      : variant === 'compact'
        ? 'card-compact'
        : variant === 'interactive'
          ? 'card-interactive'
          : variant === 'subtle'
            ? 'card-subtle'
            : variant === 'hero'
              ? 'card-hero'
              : variant === 'hero-secondary'
                ? 'card-hero-secondary'
                : 'card-admin';

  return (
    <div
      className={`${variantClass} ${extraClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
};

export interface UiAvatarProps {
  name?: string | null;
  color?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  extraClass?: string;
}

export const UiAvatar: React.FC<UiAvatarProps> = ({
  name,
  color,
  size = 'md',
  extraClass = '',
}) => {
  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
        ? 'w-7 h-7 text-xs'
        : size === 'lg'
          ? 'w-12 h-12 text-lg'
          : 'w-10 h-10 text-sm';

  const initial = (name?.trim().charAt(0) || 'F').toUpperCase();

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-sm select-none ${sizeClass} ${extraClass}`.trim()}
      style={{ backgroundColor: color || 'rgb(var(--color-primary))' }}
    >
      {initial}
    </div>
  );
};

export interface UiBadgeProps {
  variant?:
    | 'primary'
    | 'secondary'
    | 'accent'
    | 'success'
    | 'warning'
    | 'danger'
    | 'neutral';
  extraClass?: string;
  children: React.ReactNode;
}

export const UiBadge: React.FC<UiBadgeProps> = ({
  variant = 'neutral',
  extraClass = '',
  children,
}) => {
  return (
    <span className={`badge badge-${variant} ${extraClass}`.trim()}>
      {children}
    </span>
  );
};

export interface UiAlertProps {
  type?: 'error' | 'success' | 'info';
  message?: string | null;
  dismissible?: boolean;
  onDismiss?: () => void;
}

export const UiAlert: React.FC<UiAlertProps> = ({
  type = 'info',
  message,
  dismissible = false,
  onDismiss,
}) => {
  if (!message) return null;

  return (
    <div className={`alert-${type}`} role="alert">
      <svg
        className="mt-0.5 h-5 w-5 shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        {type === 'error' ? (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        ) : type === 'success' ? (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        ) : (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        )}
      </svg>
      <span className="flex-1">{message}</span>
      {dismissible && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="ml-2 shrink-0 rounded p-0.5 opacity-70 transition hover:opacity-100"
          aria-label="Schließen"
        >
          ✕
        </button>
      )}
    </div>
  );
};

export interface UiConfirmModalProps {
  open: boolean;
  icon?: string;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const UiConfirmModal: React.FC<UiConfirmModalProps> = ({
  open,
  icon = '⚠️',
  title,
  message,
  confirmLabel = 'Bestätigen',
  cancelLabel = 'Abbrechen',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="card w-full max-w-md max-h-[90dvh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="text-2xl leading-none">{icon}</span>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-main">{title}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted">
              {message}
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <UiButton
            variant="outline"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </UiButton>
          <UiButton
            variant={variant === 'danger' ? 'danger' : 'primary'}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </UiButton>
        </div>
      </div>
    </div>
  );
};
