import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ActionSheet } from '@/components/ActionSheet'
import { StartStrip, WelcomeCards } from '@/components/StartPrompts'

jest.setTimeout(30000)

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

beforeEach(async () => {
  await AsyncStorage.clear()
})

describe('the welcome on Home', () => {
  it('offers the three ways in', async () => {
    await render(<WelcomeCards businessId="b1" onChoose={jest.fn()} />)
    expect(await screen.findByText('start.upload')).toBeTruthy()
    expect(screen.getByText('start.template')).toBeTruthy()
    expect(screen.getByText('start.blank')).toBeTruthy()
  })

  it('hands the choice on, and closes itself and the Cash book line for good', async () => {
    const onChoose = jest.fn()
    await render(<WelcomeCards businessId="b1" onChoose={onChoose} />)
    const upload = await screen.findByLabelText('start.upload')
    await fireEvent.press(upload)
    expect(onChoose).toHaveBeenCalledWith('upload')
    await waitFor(() => expect(screen.queryByText('start.upload')).toBeNull())
    expect(await AsyncStorage.getItem('welcome:v2:b1')).toBe('1')
    expect(await AsyncStorage.getItem('start-strip:v2:b1')).toBe('1')
  })

  it('can be hidden without choosing anything', async () => {
    const onChoose = jest.fn()
    await render(<WelcomeCards businessId="b2" onChoose={onChoose} />)
    const hide = await screen.findByLabelText('start.hide')
    await fireEvent.press(hide)
    await waitFor(() => expect(screen.queryByText('start.upload')).toBeNull())
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('stays away on the next visit, and shows nothing while that is still being read', async () => {
    await AsyncStorage.setItem('welcome:v2:b3', '1')
    await render(<WelcomeCards businessId="b3" onChoose={jest.fn()} />)
    expect(screen.queryByText('start.upload')).toBeNull()
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByText('start.upload')).toBeNull()
  })
})

describe('the line in the Cash book', () => {
  it('offers Upload it and use a template', async () => {
    const onUpload = jest.fn()
    const onTemplates = jest.fn()
    await render(<StartStrip businessId="b1" onUpload={onUpload} onTemplates={onTemplates} />)
    const uploadIt = await screen.findByText('start.uploadIt')
    await fireEvent.press(uploadIt)
    await fireEvent.press(screen.getByText('start.useTemplate'))
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(onTemplates).toHaveBeenCalledTimes(1)
  })

  it('closes for good', async () => {
    await render(<StartStrip businessId="b4" onUpload={jest.fn()} onTemplates={jest.fn()} />)
    const close = await screen.findByLabelText('start.close')
    await fireEvent.press(close)
    await waitFor(() => expect(screen.queryByText('start.strip')).toBeNull())
    expect(await AsyncStorage.getItem('start-strip:v2:b4')).toBe('1')
  })
})

describe('the action sheet', () => {
  it('closes first and then runs what was chosen', async () => {
    const order: string[] = []
    const onClose = jest.fn(() => order.push('close'))
    const run = jest.fn(() => order.push('run'))
    await render(<ActionSheet visible onClose={onClose} title="Menu" items={[{ label: 'Do it', onPress: run }]} />)
    await fireEvent.press(screen.getByLabelText('Do it'))
    expect(order).toEqual(['close', 'run'])
  })

  it('names its groups, skips disabled items and marks the current choice', async () => {
    await render(<ActionSheet visible onClose={jest.fn()} items={[{ heading: 'Group' }, { label: 'Not now', disabled: true, onPress: jest.fn() }, 'separator', { label: 'Remove', danger: true, checked: true }]} />)
    expect(screen.getByText('Group')).toBeTruthy()
    expect(screen.getByLabelText('Not now').props.accessibilityState.disabled).toBe(true)
    expect(screen.getByLabelText('Remove').props.accessibilityState.selected).toBe(true)
  })
})
