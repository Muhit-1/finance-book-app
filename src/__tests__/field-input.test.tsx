import { fireEvent, render, screen } from '@testing-library/react-native'
import { FieldInput } from '@/components/tables/FieldInput'
import type { TableField } from '@/lib/api/types'

jest.setTimeout(30000)

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: { table?: string }) => (o?.table !== undefined ? `${key}:${o.table}` : key),
  }),
}))
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { language: 'en' } }))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: { id: 'b1', currency: 'BDT', access: 'owner' } }),
}))
jest.mock('@/lib/api/tables', () => ({
  useTables: () => ({
    data: [
      { id: 't2', name: 'Partners', kind: 'TABLE', fields: [{ id: 'p-name', name: 'Name', type: 'TEXT', config: {} }] },
    ],
  }),
  useTableRows: () => ({
    data: {
      pages: [
        {
          rows: [
            { id: 'r1', number: 1, version: 1, values: { 'p-name': 'Sakib' }, cells: {} },
            { id: 'r2', number: 2, version: 1, values: { 'p-name': 'Dana' }, cells: {} },
          ],
        },
      ],
    },
    isLoading: false,
    error: null,
  }),
}))

const f = (type: TableField['type'], config: Record<string, unknown> = {}): TableField => ({
  id: 'f1',
  name: 'Col',
  type,
  config,
})

describe('FieldInput', () => {
  it('shows a text box for text, and passes typing up', async () => {
    const onChange = jest.fn()
    await render(<FieldInput field={f('TEXT')} value="" onChange={onChange} />)
    await fireEvent.changeText(screen.getByLabelText('Col'), 'hello')
    expect(onChange).toHaveBeenCalledWith('hello')
  })

  it('shows the error under a number box', async () => {
    await render(<FieldInput field={f('MONEY')} value="abc" onChange={jest.fn()} error="rows.notNumber" />)
    expect(screen.getByText('rows.notNumber')).toBeTruthy()
  })

  it('shows the choices as chips; pressing the chosen one again clears it', async () => {
    const onChange = jest.fn()
    await render(<FieldInput field={f('CHOICE', { options: ['New', 'Done'] })} value="Done" onChange={onChange} />)
    await fireEvent.press(screen.getByText('New'))
    expect(onChange).toHaveBeenLastCalledWith('New')
    await fireEvent.press(screen.getByText('Done'))
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('shows a tick as a switch', async () => {
    const onChange = jest.fn()
    await render(<FieldInput field={f('TICK')} value={false} onChange={onChange} />)
    await fireEvent(screen.getByLabelText('Col'), 'valueChange', true)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('gives a date today and the day before and after', async () => {
    const onChange = jest.fn()
    await render(<FieldInput field={f('DATE')} value="2026-10-26" onChange={onChange} />)
    await fireEvent.press(screen.getByText('entry.previousDay'))
    expect(onChange).toHaveBeenLastCalledWith('2026-10-25')
    await fireEvent.press(screen.getByText('entry.nextDay'))
    expect(onChange).toHaveBeenLastCalledWith('2026-10-27')
  })

  it('picks the row a link points at from the linked table, one at a time', async () => {
    const onChange = jest.fn()
    await render(
      <FieldInput field={f('LINK', { targetTableId: 't2', multiple: false })} value={[]} onChange={onChange} />,
    )
    expect(screen.getByText('rows.chooseLink:Partners')).toBeTruthy()
    await fireEvent.press(screen.getByLabelText('Col'))
    await fireEvent.press(await screen.findByText('Dana'))
    expect(onChange).toHaveBeenCalledWith(['r2'])
  })

  it('lets a link that allows several take several', async () => {
    const onChange = jest.fn()
    await render(
      <FieldInput field={f('LINK', { targetTableId: 't2', multiple: true })} value={['r1']} onChange={onChange} />,
    )
    await fireEvent.press(screen.getByLabelText('Col'))
    await fireEvent.press(await screen.findByText('Dana'))
    expect(onChange).toHaveBeenCalledWith(['r1', 'r2'])
  })
})
