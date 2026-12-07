/** "just now", "5 min ago", "3 h ago", "2 days ago", with the wording from the translation file. */
export function sinceText(
  iso: string,
  now: number,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return t('offline.justNow')
  if (minutes < 60) return t('offline.minutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('offline.hoursAgo', { count: hours })
  return t('offline.daysAgo', { count: Math.floor(hours / 24) })
}
