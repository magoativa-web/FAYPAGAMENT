import type { ReactElement } from 'react'

export function AppleIcon({ size = 20, className }: { size?: number; className?: string }): ReactElement {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.63-2.2.45-3.06-.35C2.79 15.2 3.57 7.62 9.1 7.34c1.34.07 2.27.73 3.05.79 1.17-.24 2.29-.92 3.54-.83 1.5.12 2.63.71 3.38 1.77-3.1 1.86-2.37 5.95.48 7.09-.57 1.5-1.3 2.98-2.5 4.13zM12.03 7.25c-.15-2.23 1.66-4.07 3.75-4.25.29 2.58-2.34 4.51-3.75 4.25z" />
    </svg>
  )
}
