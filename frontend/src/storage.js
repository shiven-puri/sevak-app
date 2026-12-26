import { languages } from './i18n.js'

const LANGUAGE_KEY = 'pks_ui_lang'
const PROFILE_KEY = 'pks_farmer_profile'

export function readLanguage() {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY)
    if (languages.some(({ code }) => code === saved)) return saved
  } catch {
    // Language selection still works for this visit if storage is disabled.
  }
  return 'pa'
}

export function saveLanguage(language) {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language)
  } catch {
    // The current language is also held in React state.
  }
}

export function readFarmerProfile() {
  try {
    const profile = JSON.parse(window.localStorage.getItem(PROFILE_KEY))
    if (profile && typeof profile === 'object' && !Array.isArray(profile)) return profile
  } catch {
    // Treat invalid or inaccessible storage as an empty profile.
  }
  return null
}

export function saveFarmerProfile(profile) {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  } catch {
    // The app can keep using the profile in memory when storage is disabled.
  }
}

export function clearFarmerProfile() {
  try {
    window.localStorage.removeItem(PROFILE_KEY)
    return true
  } catch {
    return false
  }
}
