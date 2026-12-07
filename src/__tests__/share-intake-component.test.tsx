import { fireEvent, render, screen } from '@testing-library/react-native'
import { ShareIntake } from '@/components/ShareIntake'

jest.setTimeout(30000)

const mockPush = jest.fn()
const mockReset = jest.fn()
let mockIntent: { hasShareIntent: boolean; shareIntent: { files: unknown[] | null } } = {
  hasShareIntent: false,
  shareIntent: { files: null },
}
let mockAccess: string | undefined = 'owner'
let mockStatus = 'signedIn'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRootNavigationState: () => ({ key: 'nav' }),
}))
jest.mock('expo-share-intent', () => ({
  useShareIntentContext: () => ({ ...mockIntent, resetShareIntent: mockReset }),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('@/lib/auth/AuthContext', () => ({ useAuth: () => ({ status: mockStatus }) }))
jest.mock('@/lib/BusinessContext', () => ({
  useBusiness: () => ({ business: mockAccess ? { id: 'b1', access: mockAccess } : null }),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const share = (files: unknown[] | null) => {
  mockIntent = { hasShareIntent: true, shareIntent: { files } }
}
const file = (over: Record<string, unknown>) => ({
  path: 'content://x/file',
  mimeType: null,
  fileName: null,
  size: 1000,
  ...over,
})

beforeEach(() => {
  mockPush.mockReset()
  mockReset.mockReset()
  mockIntent = { hasShareIntent: false, shareIntent: { files: null } }
  mockAccess = 'owner'
  mockStatus = 'signedIn'
})

describe('Share to Finance Books', () => {
  it('does nothing when nothing was shared', async () => {
    await render(<ShareIntake />)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockReset).not.toHaveBeenCalled()
  })

  it('sends a shared spreadsheet straight to Upload a sheet, with the file, and forgets the share', async () => {
    share([file({ mimeType: 'text/csv', fileName: 'orders.csv', size: 4000 })])
    await render(<ShareIntake />)
    expect(mockPush).toHaveBeenCalledTimes(1)
    expect(mockPush.mock.calls[0][0]).toMatchObject({
      pathname: '/import/sheet',
      params: { sharedUri: 'content://x/file', sharedName: 'orders.csv', sharedMime: 'text/csv' },
    })
    expect(mockReset).toHaveBeenCalled()
  })

  it('asks what to do with a shared picture, and opens a new entry with it as the receipt', async () => {
    share([file({ mimeType: 'image/jpeg', fileName: 'r.jpg' })])
    await render(<ShareIntake />)
    expect(mockPush).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('share.asReceipt'))
    expect(mockPush.mock.calls[0][0]).toMatchObject({
      pathname: '/entry/new',
      params: { sharedUri: 'content://x/file', sharedMime: 'image/jpeg' },
    })
    expect(mockPush.mock.calls[0][0].params).not.toHaveProperty('scan')
    expect(mockReset).toHaveBeenCalled()
  })

  it('reads a shared invoice into a new entry when that is chosen', async () => {
    share([file({ mimeType: 'application/pdf', fileName: 'inv.pdf' })])
    await render(<ShareIntake />)
    await fireEvent.press(screen.getByText('share.asInvoice'))
    expect(mockPush.mock.calls[0][0].params).toMatchObject({ sharedMime: 'application/pdf', scan: '1' })
  })

  it('forgets the share when it is closed without choosing', async () => {
    share([file({ mimeType: 'image/png' })])
    await render(<ShareIntake />)
    await fireEvent.press(screen.getByText('common.close'))
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockReset).toHaveBeenCalled()
  })

  it('says that only the first of several files is used', async () => {
    share([file({ mimeType: 'image/png' }), file({ mimeType: 'image/png', path: 'content://x/two' })])
    await render(<ShareIntake />)
    expect(screen.getByText('share.onlyFirst')).toBeTruthy()
  })

  it('explains when the file cannot be used', async () => {
    share([file({ mimeType: 'video/mp4' })])
    await render(<ShareIntake />)
    expect(screen.getByText('share.unsupported')).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('explains when a spreadsheet is too big', async () => {
    share([file({ mimeType: 'text/csv', size: 9 * 1024 * 1024 })])
    await render(<ShareIntake />)
    expect(screen.getByText('share.tooBig')).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('tells a person who can only look that nothing can be added', async () => {
    mockAccess = 'view'
    share([file({ mimeType: 'image/png' })])
    await render(<ShareIntake />)
    expect(screen.getByText('share.viewOnly')).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('tells someone who is not the owner that only the owner can upload a sheet', async () => {
    mockAccess = 'edit'
    share([file({ mimeType: 'text/csv' })])
    await render(<ShareIntake />)
    expect(screen.getByText('share.ownerOnly')).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('waits until the person is signed in', async () => {
    mockStatus = 'signedOut'
    share([file({ mimeType: 'text/csv' })])
    await render(<ShareIntake />)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockReset).not.toHaveBeenCalled()
  })

  it('waits until a business is open', async () => {
    mockAccess = undefined
    share([file({ mimeType: 'text/csv' })])
    await render(<ShareIntake />)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockReset).not.toHaveBeenCalled()
  })

  it('drops a plain text share quietly', async () => {
    share(null)
    await render(<ShareIntake />)
    expect(mockReset).toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
  })
})
