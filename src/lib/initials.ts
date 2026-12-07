// The badge letters of a business or a person: "Linen Shop" -> LS, "Vantage" -> VA. The same rule as the website
// (finance-books-web/src/lib/side-menu.ts), so the badge reads the same on both.
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}
