const DAY = 86_400_000
const formats = new Map<string, Intl.DateTimeFormat>()

function format(timeZone: string) {
  let f = formats.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    formats.set(timeZone, f)
  }
  return f
}

function localParts(at: Date, timeZone: string) {
  const parts: Record<string, string> = {}
  for (const { type, value } of format(timeZone).formatToParts(at)) parts[type] = value
  return parts
}

const utc = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Milliseconds the zone's clocks are ahead of UTC at that instant. */
function offset(at: number, timeZone: string) {
  const p = localParts(new Date(at), timeZone)
  return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - at
}

/** The calendar day, YYYY-MM-DD, of an instant in a time zone. */
export function localDay(iso: string, timeZone: string): string {
  const p = localParts(new Date(iso), timeZone)
  return `${p.year}-${p.month}-${p.day}`
}

export const addDays = (day: string, n: number) => new Date(utc(day) + n * DAY).toISOString().slice(0, 10)

export const daysBetween = (a: string, b: string) => (utc(b) - utc(a)) / DAY

/** The Monday of the week that contains `day`. */
export const weekStartOf = (day: string) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7))

/** The instant the next Monday begins in the time zone. */
export function weekEndsAt(weekStart: string, timeZone: string): Date {
  const midnight = utc(addDays(weekStart, 7))
  const guess = midnight - offset(midnight, timeZone)
  return new Date(midnight - offset(guess, timeZone))
}
