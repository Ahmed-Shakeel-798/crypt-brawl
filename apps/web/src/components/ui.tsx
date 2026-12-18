import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary:
    'bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:bg-stone-700 disabled:text-stone-400',
  secondary: 'bg-stone-800 text-stone-100 hover:bg-stone-700 disabled:text-stone-500',
  danger: 'bg-red-900/70 text-red-100 hover:bg-red-800 disabled:opacity-50',
  ghost: 'text-stone-300 hover:bg-stone-800 hover:text-stone-100 disabled:opacity-50',
};

export function Button({
  variant = 'primary',
  className = '',
  ref,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      className={`rounded-lg px-4 py-2 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-stone-800 bg-stone-900/80 p-5 ${className}`}>
      {children}
    </div>
  );
}
