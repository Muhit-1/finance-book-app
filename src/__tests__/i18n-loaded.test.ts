import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The English texts are started by importing '@/lib/i18n' once, at the root. Forgetting it makes every word show as its
// key ("signIn.title") on the phone while all the other tests still pass, so this guards the one line.
describe('the root layout', () => {
  it('starts the English texts', () => {
    const layout = readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8')
    expect(layout).toMatch(/^import '@\/lib\/i18n'\s*$/m)
  })
})
