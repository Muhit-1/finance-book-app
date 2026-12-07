// `amount` of colour `b` mixed into colour `a` (0 = a, 1 = b), both #rrggbb. The same rule as the website's card wash
// (finance-books-web/src/lib/themes.ts `mix`), so a card has the same very light gradient in both.
export function mixHex(a: string, b: string, amount: number): string {
  const parse = (hex: string): [number, number, number] => {
    const n = parseInt(hex.replace('#', ''), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const [ar, ag, ab] = parse(a)
  const [br, bg, bb] = parse(b)
  const part = (x: number, y: number) =>
    Math.round(Math.max(0, Math.min(255, x + (y - x) * amount)))
      .toString(16)
      .padStart(2, '0')
  return `#${part(ar, br)}${part(ag, bg)}${part(ab, bb)}`
}
