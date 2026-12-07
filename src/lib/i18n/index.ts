import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en'

// The app is in English only. Every visible word still comes from en.ts / en.add.ts (not from the screens), so a
// wording change is made in one place.
const i18n = createInstance()
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
