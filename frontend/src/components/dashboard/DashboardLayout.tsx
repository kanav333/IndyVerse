import type { ReactNode } from 'react'

type DashboardLayoutProps = {
  header: ReactNode
  left: ReactNode
  center: ReactNode
  right: ReactNode
  bottom: ReactNode
}

export function DashboardLayout({
  header,
  left,
  center,
  right,
  bottom,
}: DashboardLayoutProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {header}
      <main className="mx-auto flex min-h-0 w-full max-w-[1920px] flex-1 flex-col gap-6 overflow-hidden px-5 py-5 lg:gap-8 lg:px-8 lg:py-6">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:min-h-[max(300px,44vh)] lg:grid-cols-[minmax(260px,320px)_1fr_minmax(288px,348px)] lg:gap-6">
          <div className="flex min-h-0 min-h-[280px] flex-col lg:min-h-0">{left}</div>
          <div className="flex min-h-0 min-h-[320px] flex-col lg:min-h-0">{center}</div>
          <div className="flex min-h-0 min-h-[280px] flex-col lg:min-h-0">{right}</div>
        </div>
        <div className="min-h-0 max-h-[min(17rem,32vh)] shrink-0 overflow-y-auto lg:max-h-[min(19rem,34vh)]">
          {bottom}
        </div>
      </main>
    </div>
  )
}
