const STEPS = [[86_400, 'day'], [3600, 'hour'], [60, 'minute']] as const

/** "2 hours ago" */
export function agoText(from: string, now: number): string {
  const seconds = (now - Date.parse(from)) / 1000
  for (const [size, name] of STEPS) {
    const n = Math.floor(seconds / size)
    if (n >= 1) return `${n} ${name}${n === 1 ? '' : 's'} ago`
  }
  return 'just now'
}

/** "21 December 2026" */
export const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
