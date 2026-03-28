import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'sm' | 'md'
}

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[color,background-color,box-shadow,border-color] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 disabled:pointer-events-none disabled:opacity-45'

const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'border border-blue-500/25 bg-blue-600/95 text-white shadow-[0_1px_0_rgba(255,255,255,0.1)_inset,0_10px_28px_-10px_rgba(37,99,235,0.4)] hover:bg-blue-500/95 active:translate-y-px',
  secondary:
    'border border-iv-border bg-iv-surface/90 text-iv-text hover:border-white/[0.12] hover:bg-iv-elevated-hover/90',
  danger:
    'border border-red-500/20 bg-red-600/92 text-white hover:bg-red-500/95',
  ghost:
    'border border-transparent text-iv-muted hover:bg-white/[0.04] hover:text-iv-text',
}

const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3 py-2 text-xs',
  md: 'px-4 py-2.5 text-sm',
}

export function Button({
  className = '',
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    />
  )
}
