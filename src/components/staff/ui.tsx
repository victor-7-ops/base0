// Shared primitives for staff/admin screens. One place to fix consistency,
// touch targets, and focus states instead of per-screen copies.
import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-staff-nav text-white',
  good: 'bg-staff-good text-white',
  danger: 'border-[1.5px] border-staff-danger text-staff-danger',
  gcash: 'bg-staff-gcash text-white',
  outline: 'border-[1.5px] border-staff-line text-[#4A4A45]',
  navOutline: 'border-[1.5px] border-staff-nav text-staff-nav bg-transparent',
} as const;

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      className={`h-11 min-w-[44px] cursor-pointer rounded-md text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-11 w-full rounded-md border border-staff-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav disabled:cursor-not-allowed disabled:opacity-50 ${props.className ?? ''}`}
    />
  );
}

export function Card({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-lg bg-staff-card p-3.5 ${className}`} {...props} />;
}

export function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-6 text-sm text-staff-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg bg-staff-card p-6 text-center text-sm text-staff-muted">{message}</div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-lg border-[1.5px] border-staff-danger bg-staff-card p-4 text-sm text-staff-danger"
    >
      <p>{message}</p>
      {onRetry && (
        <Button variant="danger" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
