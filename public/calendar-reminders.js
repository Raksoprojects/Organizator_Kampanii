const YEAR = 400
const LAST_DAY = 10000 * YEAR - 1
const byDay = (a, b) => a.day - b.day

export function nextOccurrence(reminder, from) {
  const { day, repeat, interval } = reminder ?? {}
  if (!Number.isInteger(day) || day < YEAR || day > LAST_DAY || !Number.isInteger(from)) return null
  if (repeat === 'once') return day >= from ? day : null

  const step = repeat === 'yearly' ? YEAR : repeat === 'interval' ? interval : null
  if (!Number.isInteger(step) || step < 1 || step > 4000) return null
  if (day >= from) return day

  // Przeskocz pełne cykle sprzed początku widoku.
  const next = day + Math.ceil((from - day) / step) * step
  return next <= LAST_DAY ? next : null
}

export function occurrences(reminders, from, to) {
  if (!Number.isInteger(to) || to < from) return []
  const result = []
  for (const reminder of reminders) {
    let day = nextOccurrence(reminder, from)
    while (day !== null && day <= to) {
      result.push({ reminder, day })
      day = nextOccurrence(reminder, day + 1)
    }
  }
  return result.sort(byDay)
}

export function upcoming(reminders, from, limit = 6) {
  if (limit <= 0) return []
  const result = []
  for (const reminder of reminders) {
    const day = nextOccurrence(reminder, from)
    if (day !== null) result.push({ reminder, day })
  }
  return result.sort(byDay).slice(0, limit)
}
