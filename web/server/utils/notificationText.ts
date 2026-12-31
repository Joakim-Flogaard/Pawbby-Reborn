import type { User } from '@prisma/client'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import es from '../../i18n/locales/es.json'
import fr from '../../i18n/locales/fr.json'
import it from '../../i18n/locales/it.json'
import nl from '../../i18n/locales/nl.json'

const TEXTS: Record<string, Record<string, string>> = { en: en.push, de: de.push, es: es.push, fr: fr.push, it: it.push, nl: nl.push }
export const NOTIFICATION_LANGUAGES = Object.keys(TEXTS)

export type NotificationKey = keyof typeof en.push
type Settings = Pick<User, 'webhookLanguage' | 'weightUnit'> | null

const getLanguage = (user: Settings) => user && TEXTS[user.webhookLanguage] ? user.webhookLanguage : 'en'

/** The text of a notification, from `push` in the translations. The user is the first account. */
export function getNotificationText(user: Settings, key: NotificationKey, values: Record<string, string | number> = {}): string {
  const language = getLanguage(user)
  return TEXTS[language]![key]!.replace(/\{(\w+)\}/g, (placeholder, name) => {
    const value = values[name] ?? placeholder
    return typeof value === 'number' ? value.toLocaleString(language, { useGrouping: false }) : value
  })
}

/** A weight in the unit and number format of the user. */
export function formatNotificationWeight(user: Settings, kg: number): string {
  const isLbs = user?.weightUnit === 'lb'
  const digits = isLbs ? 1 : 2
  const value = (isLbs ? kg * 2.20462 : kg).toLocaleString(getLanguage(user), { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${value} ${isLbs ? 'lbs' : 'kg'}`
}
