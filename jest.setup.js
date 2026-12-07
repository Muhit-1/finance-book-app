jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))
require('react-native-gesture-handler/jestSetup')
// icons are drawn by the phone's font loader, which the tests do not have
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }))
