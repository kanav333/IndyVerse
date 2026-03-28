import type { HTMLAttributes } from 'react'

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padding?: 'none' | 'sm' | 'md' | 'lg' | 'xl'
}

const pad = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
  xl: 'p-6 sm:p-7 lg:p-8',
}

export function Card({
  className = '',
  padding = 'md',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-card)] border border-iv-border bg-iv-elevated/85 shadow-[0_0_0_1px_rgba(255,255,255,0.03)_inset,0_16px_48px_-20px_rgba(0,0,0,0.45)] backdrop-blur-md ${pad[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  )
}
