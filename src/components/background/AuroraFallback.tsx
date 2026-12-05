/** Cheap CSS-only background in the logo colours. Used while WebGL loads and whenever it can't run. */
export function AuroraFallback({ active }: { active: boolean }) {
  return (
    <div className="aurora" data-active={active} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}
