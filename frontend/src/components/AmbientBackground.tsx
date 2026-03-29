/**
 * Full-viewport base layer behind dashboard content (see App.tsx).
 * Solid black so panel gaps read as neutral void, not tinted blue.
 */
export function AmbientBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 bg-black"
      aria-hidden
    />
  )
}
