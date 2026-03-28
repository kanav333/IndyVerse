import { Badge } from '../ui/Badge'
import type { Operator, SystemHealth } from '../../types/incident'

function BellIcon() {
  return (
    <svg
      className="h-[17px] w-[17px]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
      />
    </svg>
  )
}

function CogIcon() {
  return (
    <svg
      className="h-[17px] w-[17px]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.28Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
      />
    </svg>
  )
}

function healthLabel(h: SystemHealth): string {
  if (h === 'online') return 'System Online'
  if (h === 'degraded') return 'Degraded'
  return 'Offline'
}

type AppHeaderProps = {
  clock: string
  systemHealth: SystemHealth
  camerasActive: number
  operator: Operator
}

export function AppHeader({
  clock,
  systemHealth,
  camerasActive,
  operator,
}: AppHeaderProps) {
  const initials =
    operator.name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'OP'

  const headerPillClass =
    'inline-flex h-7 min-h-[28px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-[10px] font-medium tracking-[0.06em] shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]'

  return (
    <header className="relative flex min-h-[4rem] shrink-0 items-stretch overflow-hidden border-b border-iv-border/50 bg-[#0e1118] shadow-[0_10px_36px_-14px_rgba(0,0,0,0.65)] backdrop-blur-xl">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#161b26] via-[#12151d] to-[#0c0e12]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(100%_140%_at_0%_-30%,rgba(59,130,246,0.11),transparent_52%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,rgba(255,255,255,0.045)_0%,transparent_38%,transparent_62%,rgba(255,255,255,0.02)_100%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/22 to-transparent"
        aria-hidden
      />
      <div className="relative mx-auto flex w-full max-w-[1920px] flex-wrap items-center gap-x-6 gap-y-3.5 px-5 py-3.5 sm:gap-x-7 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-x-12 lg:px-8 lg:py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-4 lg:flex-none lg:gap-5">
          <div
            className="relative shrink-0 rounded-[13px] bg-gradient-to-b from-white/[0.12] to-white/[0.03] p-[1px] shadow-[0_4px_20px_-8px_rgba(30,64,175,0.45)]"
            aria-hidden
          >
            <div className="flex h-[2.875rem] w-[2.875rem] items-center justify-center rounded-[12px] bg-gradient-to-br from-sky-400/[0.18] via-blue-700/25 to-[#070a10]">
              <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-gradient-to-br from-sky-500/95 via-blue-700/95 to-[#0a1020] text-[14px] font-semibold tracking-tight text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_6px_16px_-6px_rgba(37,99,235,0.65)] ring-1 ring-white/15">
                IV
              </div>
            </div>
          </div>
          <div className="min-w-0 border-l border-white/[0.08] pl-4 text-left leading-[1.15] lg:pl-5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-sky-300/75">
              Operations
            </p>
            <h1 className="mt-1 truncate text-[17px] font-semibold tracking-[-0.02em] text-iv-text">
              IndyVerse Response
            </h1>
            <p className="mt-0.5 truncate text-[11px] leading-snug text-iv-muted">
              AI Emergency Coordination
            </p>
          </div>
        </div>

        <div className="order-last flex w-full items-center justify-start lg:order-none lg:w-auto lg:justify-center">
          <div
            className="flex w-full flex-wrap items-center gap-2 rounded-[14px] border border-white/[0.07] bg-[#0a0c11]/80 px-2.5 py-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_8px_24px_-16px_rgba(0,0,0,0.5)] backdrop-blur-sm sm:inline-flex sm:w-auto sm:flex-nowrap sm:gap-0 sm:px-1 sm:py-1.5"
            role="group"
            aria-label="System status"
          >
            {systemHealth === 'online' ? (
              <Badge
                variant="success"
                className={`${headerPillClass} !h-7 !min-h-[28px] !px-3 !py-0`}
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-online opacity-20" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-online/90" />
                </span>
                {healthLabel(systemHealth)}
              </Badge>
            ) : (
              <Badge variant="warning" className={`${headerPillClass} !h-7 !min-h-[28px] !px-3 !py-0`}>
                {healthLabel(systemHealth)}
              </Badge>
            )}

            <span
              className="hidden h-4 w-px shrink-0 bg-white/[0.08] sm:block"
              aria-hidden
            />

            <Badge
              variant="accent"
              className={`${headerPillClass} !h-7 !min-h-[28px] !px-3 !py-0`}
            >
              <span className="tabular-nums">{camerasActive}</span>
              <span className="ml-0.5 opacity-90">cams</span>
            </Badge>

            <span
              className="hidden h-4 w-px shrink-0 bg-white/[0.08] sm:block"
              aria-hidden
            />

            <div
              className={`${headerPillClass} ml-auto border-iv-border/50 bg-iv-elevated/85 font-mono tabular-nums tracking-wide text-iv-text sm:ml-0`}
              aria-live="polite"
            >
              {clock}
            </div>
          </div>
        </div>

        <div className="ml-auto flex flex-1 items-center justify-end gap-2 sm:gap-2.5 lg:flex-none">
          <div
            className="mr-0.5 hidden h-9 w-px shrink-0 bg-gradient-to-b from-transparent via-white/12 to-transparent sm:block lg:mr-1"
            aria-hidden
          />

          <div className="flex h-[30px] items-center rounded-[10px] border border-white/[0.07] bg-[#0a0c11]/60 p-0.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
            <button
              type="button"
              className="flex h-[26px] w-[26px] items-center justify-center rounded-lg text-iv-muted transition-colors hover:bg-white/[0.07] hover:text-iv-text"
              aria-label="Notifications"
            >
              <BellIcon />
            </button>
            <button
              type="button"
              className="flex h-[26px] w-[26px] items-center justify-center rounded-lg text-iv-muted transition-colors hover:bg-white/[0.07] hover:text-iv-text"
              aria-label="Settings"
            >
              <CogIcon />
            </button>
          </div>

          <div className="flex min-w-0 items-center gap-3 rounded-[14px] border border-white/[0.09] bg-gradient-to-r from-iv-elevated/95 via-iv-elevated/70 to-[#0d1018]/90 py-1.5 pl-1.5 pr-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_4px_18px_-10px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04]">
            <div className="relative shrink-0">
              <div
                className="absolute -inset-0.5 rounded-[11px] bg-gradient-to-br from-sky-500/25 via-transparent to-slate-900/40 opacity-80 blur-[1px]"
                aria-hidden
              />
              <div className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-gradient-to-br from-slate-500/95 to-slate-950 text-[10px] font-semibold text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-white/12">
                {initials}
              </div>
            </div>
            <div className="hidden min-w-0 text-left leading-tight sm:block">
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-iv-muted">
                Operator
              </p>
              <p className="truncate text-[12px] font-medium text-iv-text">{operator.name}</p>
              {operator.role ? (
                <p className="truncate text-[10px] text-iv-muted/95">{operator.role}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
