/** The app's mark: three board columns, the last one just started. */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0f766e" />
      <rect x="7" y="7" width="4.5" height="18" rx="2.25" fill="#fff" />
      <rect x="13.75" y="7" width="4.5" height="11" rx="2.25" fill="#fff" fillOpacity="0.8" />
      <rect x="20.5" y="7" width="4.5" height="6" rx="2.25" fill="#fbbf24" />
    </svg>
  )
}

export const APP_NAME = 'Lanework'
