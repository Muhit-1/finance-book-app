import { hrefFromNotification } from './push'

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: {}, easConfig: {} } }))
jest.mock('expo-device', () => ({ isDevice: false, manufacturer: 'X', modelName: 'Y' }))
jest.mock('expo-notifications', () => ({ AndroidImportance: { DEFAULT: 3 } }))

describe('hrefFromNotification', () => {
  it('takes the person to one of our own screens', () => {
    expect(hrefFromNotification({ href: '/invoices' })).toBe('/invoices')
    expect(hrefFromNotification({ href: '/business/switch' })).toBe('/business/switch')
    expect(hrefFromNotification({ href: '/support' })).toBe('/support')
  })

  it('never follows an address that is not on the list', () => {
    for (const bad of ['https://evil.example', 'financebooks://account', '/account', '/settings', '', '//evil', 42, null, undefined]) {
      expect(hrefFromNotification({ href: bad })).toBeNull()
    }
    expect(hrefFromNotification(null)).toBeNull()
    expect(hrefFromNotification('/invoices')).toBeNull()
  })
})
