import { cn } from '~/lib/cn'

/** §8 Ikon pengaturan: custom SVG hexagon-bulat (stroke 1.75, ujung bulat, grid 24). */
export function HexagonIcon({ className, size = 24 }: { className?: string; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(className)}
    >
      <path d="M10.2 3.3a3.6 3.6 0 0 1 3.6 0l5.1 2.9a3.6 3.6 0 0 1 1.8 3.1v5.4a3.6 3.6 0 0 1-1.8 3.1l-5.1 2.9a3.6 3.6 0 0 1-3.6 0l-5.1-2.9a3.6 3.6 0 0 1-1.8-3.1V9.3a3.6 3.6 0 0 1 1.8-3.1z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}
