import { reportCsv } from './report-csv'

jest.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '' } }))
jest.mock('expo-sharing', () => ({}))

const labels = { date: 'Date', type: 'Type', entry: 'Entry', category: 'Category', who: 'Who', amount: 'Amount', income: 'In', expense: 'Out' }

describe('reportCsv', () => {
  it('writes a header and one line per entry, money out as a negative amount', () => {
    const csv = reportCsv(
      [
        { id: '1', date: '2026-10-02T00:00:00.000Z', memo: 'Rent, October', counterparty: null, amount: 500, type: 'EXPENSE', categoryName: 'Rent' },
        { id: '2', date: '2026-10-03T00:00:00.000Z', memo: null, counterparty: 'Mira', amount: 1200.5, type: 'INCOME', categoryName: null },
      ],
      labels,
    )
    expect(csv.slice(1).split('\n')).toEqual(['Date,Type,Entry,Category,Who,Amount', '2026-10-02,Out,"Rent, October",Rent,,-500', '2026-10-03,In,,,Mira,1200.5'])
  })

  it('does not let an entry that starts with = be read as a formula', () => {
    const csv = reportCsv([{ id: '1', date: '2026-10-02', memo: '=HYPERLINK("http://x")', counterparty: null, amount: 1, type: 'INCOME', categoryName: null }], labels)
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
  })
})
