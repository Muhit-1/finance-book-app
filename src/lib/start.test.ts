import AsyncStorage from '@react-native-async-storage/async-storage'
import { beforeEach, describe, expect, it } from '@jest/globals'
import { dismiss, isFreshBusiness, stripKey, wasDismissed, welcomeKey } from './start'

const t = (kind: string, rowCount: number) => ({ kind, rowCount })

describe('isFreshBusiness', () => {
  it('is true for the Cash book and an empty first sheet', () => {
    expect(isFreshBusiness([t('LEDGER', 0), t('TABLE', 0)])).toBe(true)
    expect(isFreshBusiness([t('LEDGER', 0)])).toBe(true)
  })

  it('is false once anything was entered or made', () => {
    expect(isFreshBusiness([t('LEDGER', 3), t('TABLE', 0)])).toBe(false)
    expect(isFreshBusiness([t('LEDGER', 0), t('TABLE', 1)])).toBe(false)
    expect(isFreshBusiness([t('LEDGER', 0), t('TABLE', 0), t('TABLE', 0)])).toBe(false)
  })

  it('does not decide before the sheets are known', () => {
    expect(isFreshBusiness(undefined)).toBe(false)
  })
})

describe('remembering that a prompt was closed', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })

  it('starts open, then stays closed', async () => {
    expect(await wasDismissed(welcomeKey('b1'))).toBe(false)
    await dismiss(welcomeKey('b1'))
    expect(await wasDismissed(welcomeKey('b1'))).toBe(true)
  })

  it('is per business and per prompt', async () => {
    await dismiss(stripKey('b1'))
    expect(await wasDismissed(stripKey('b2'))).toBe(false)
    expect(await wasDismissed(welcomeKey('b1'))).toBe(false)
  })
})
