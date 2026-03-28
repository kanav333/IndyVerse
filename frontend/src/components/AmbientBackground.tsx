/**
 * Full-viewport layered ambient background.
 *
 * Eight oversized blurred radial-gradient orbs at staggered depths, each
 * drifting on its own ultra-slow animation curve, plus a breathing core
 * and diagonal sheen.  Composites over the base dark surface and stays
 * behind dashboard content via z-index (see App.tsx).
 */
export function AmbientBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--color-iv-bg)]"
      aria-hidden
    >
      {/* Foundation: strong static depth */}
      <div className="ambient-bg-base absolute inset-0" />

      {/* Orb 1 — dominant upper-left indigo wash */}
      <div className="ambient-float-a absolute -left-[30%] -top-[25%] h-[160vh] w-[140vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[160px]"
          style={{
            background:
              'radial-gradient(ellipse 80% 75% at 42% 38%, rgba(38, 68, 128, 0.92), rgba(28, 48, 96, 0.48) 48%, rgba(20, 36, 72, 0.15) 68%, transparent 88%)',
          }}
        />
      </div>

      {/* Orb 2 — lower-right deep navy mass */}
      <div className="ambient-float-b absolute -bottom-[30%] -right-[25%] h-[150vh] w-[135vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[150px]"
          style={{
            background:
              'radial-gradient(ellipse 78% 72% at 55% 52%, rgba(24, 46, 88, 0.88), rgba(18, 32, 64, 0.44) 46%, rgba(14, 24, 50, 0.14) 66%, transparent 86%)',
          }}
        />
      </div>

      {/* Orb 3 — mid-left slate-blue, fills space between panels */}
      <div className="ambient-float-c absolute -left-[15%] top-[10%] h-[120vh] w-[110vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[130px]"
          style={{
            background:
              'radial-gradient(ellipse 82% 68% at 46% 48%, rgba(34, 60, 112, 0.72), rgba(22, 42, 76, 0.3) 50%, rgba(16, 30, 58, 0.1) 68%, transparent 86%)',
          }}
        />
      </div>

      {/* Orb 4 — upper-right cool steel highlight */}
      <div className="ambient-float-d absolute -right-[20%] -top-[15%] h-[120vh] w-[110vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[120px]"
          style={{
            background:
              'radial-gradient(ellipse 74% 68% at 44% 40%, rgba(46, 78, 132, 0.68), rgba(32, 54, 96, 0.28) 50%, rgba(20, 38, 68, 0.08) 68%, transparent 84%)',
          }}
        />
      </div>

      {/* Orb 5 — bottom-center rising blue glow */}
      <div className="ambient-float-e absolute -bottom-[22%] -left-[5%] h-[130vh] w-[120vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[140px]"
          style={{
            background:
              'radial-gradient(ellipse 76% 66% at 52% 58%, rgba(30, 56, 108, 0.78), rgba(20, 38, 74, 0.34) 48%, rgba(14, 28, 56, 0.1) 66%, transparent 86%)',
          }}
        />
      </div>

      {/* Orb 6 — wide right-side azure sweep */}
      <div className="ambient-float-f absolute -right-[28%] top-[15%] h-[140vh] w-[130vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[150px]"
          style={{
            background:
              'radial-gradient(ellipse 80% 70% at 48% 44%, rgba(32, 62, 120, 0.58), rgba(20, 42, 80, 0.22) 52%, rgba(14, 30, 58, 0.06) 70%, transparent 88%)',
          }}
        />
      </div>

      {/* Orb 7 — center-right warm-cool bridge (fills the dashboard middle) */}
      <div className="ambient-float-g absolute -right-[8%] top-[25%] h-[100vh] w-[90vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[120px]"
          style={{
            background:
              'radial-gradient(ellipse 70% 62% at 50% 50%, rgba(36, 64, 116, 0.52), rgba(24, 44, 80, 0.18) 54%, transparent 80%)',
          }}
        />
      </div>

      {/* Breathing core — slow opacity pulse anchored near center */}
      <div className="ambient-breathe absolute left-[5%] top-[5%] h-[110vh] w-[100vw]">
        <div
          className="h-full w-full rounded-[50%] blur-[170px]"
          style={{
            background:
              'radial-gradient(ellipse 70% 65% at 50% 48%, rgba(40, 72, 136, 0.64), rgba(28, 50, 100, 0.24) 52%, rgba(18, 36, 72, 0.06) 70%, transparent 88%)',
          }}
        />
      </div>

      {/* Slow diagonal light sheen */}
      <div
        className="ambient-sheen-layer absolute inset-0 mix-blend-soft-light"
        style={{
          background:
            'linear-gradient(118deg, transparent 20%, rgba(44, 68, 118, 0.24) 40%, rgba(56, 84, 132, 0.18) 60%, transparent 80%)',
          backgroundSize: '280% 280%',
        }}
      />

      {/* Edge vignette — very light so glow fills to the rim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 100% 94% at 50% 48%, transparent 52%, rgba(10, 12, 18, 0.25) 100%)',
        }}
      />
    </div>
  )
}
