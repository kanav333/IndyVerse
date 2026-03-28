import type { HTMLAttributes } from 'react'

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: 'neutral' | 'accent' | 'success' | 'warning'
}

const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
  neutral: 'bg-iv-surface/80 text-iv-muted border-iv-border',
  accent: 'bg-blue-500/8 text-sky-200/90 border-blue-400/15',
  success: 'bg-online/10 text-emerald-200/90 border-emerald-400/14',
  warning: 'bg-amber-500/8 text-amber-100/90 border-amber-400/14',
}

export function Badge({
  className = '',
  variant = 'neutral',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium tracking-[0.06em] ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  )
}
