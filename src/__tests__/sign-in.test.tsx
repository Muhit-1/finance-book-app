import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import SignIn from '@/app/sign-in'
import { ApiError } from '@/lib/api/client'

jest.setTimeout(30000)

const mockSignIn = jest.fn()
const mockRegister = jest.fn()

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/auth/AuthContext', () => ({ useAuth: () => ({ signIn: mockSignIn, register: mockRegister }) }))
jest.mock('@/lib/api/support', () => ({ useNotice: () => ({ data: undefined }) }))

beforeEach(() => {
  mockSignIn.mockReset().mockResolvedValue(undefined)
  mockRegister.mockReset().mockResolvedValue(undefined)
})

const disabled = (label: string) => screen.getByLabelText(label).props.accessibilityState.disabled
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value)

describe('the sign-in page', () => {
  it('waits for an email and a password, then signs in', async () => {
    await render(<SignIn />)
    expect(disabled('signIn.signIn')).toBe(true)
    await type('signIn.email', '  you@example.com ')
    await type('signIn.password', 'secret-pass')
    expect(disabled('signIn.signIn')).toBe(false)
    await fireEvent.press(screen.getByLabelText('signIn.signIn'))
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('you@example.com', 'secret-pass'))
  })

  it('creates an account, which needs a name and a password of 8 or more', async () => {
    await render(<SignIn />)
    await fireEvent.press(screen.getByLabelText('signIn.toRegister'))
    await type('signIn.email', 'you@example.com')
    await type('signIn.passwordNew', 'short')
    await type('signIn.name', 'Sample Person')
    expect(disabled('signIn.createAccount')).toBe(true)
    await type('signIn.passwordNew', 'long-enough')
    await fireEvent.press(screen.getByLabelText('signIn.createAccount'))
    await waitFor(() => expect(mockRegister).toHaveBeenCalledWith('Sample Person', 'you@example.com', 'long-enough'))
  })

  it("shows the server's words for a wrong password", async () => {
    mockSignIn.mockRejectedValue(new ApiError('Invalid email or password', 401, 'unauthorized'))
    await render(<SignIn />)
    await type('signIn.email', 'you@example.com')
    await type('signIn.password', 'wrong-pass')
    await fireEvent.press(screen.getByLabelText('signIn.signIn'))
    await waitFor(() => expect(screen.getByText('Invalid email or password')).toBeTruthy())
  })

  it('says so when the account is deactivated', async () => {
    mockSignIn.mockRejectedValue(new ApiError('Account disabled', 401, 'account_disabled'))
    await render(<SignIn />)
    await type('signIn.email', 'you@example.com')
    await type('signIn.password', 'secret-pass')
    await fireEvent.press(screen.getByLabelText('signIn.signIn'))
    await waitFor(() => expect(screen.getByText('errors.account_disabled_plain')).toBeTruthy())
  })
})
