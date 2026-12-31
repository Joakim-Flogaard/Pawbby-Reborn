import type { DeviceLog } from '~/composables/useApi'

const SETTING_NAMES: Record<string, string> = {
  auto_clean: 'litter.settings.autoClean',
  soft_clumps: 'litter.settings.softClumps',
  sleep_mode: 'litter.settings.quietPeriod',
  sleep_window: 'litter.settings.quietPeriod',
  auto_off_screen: 'litter.settings.autoOffScreen',
  child_lock: 'litter.settings.childLock',
  auto_clean_delay: 'litter.settings.autoCleanDelay',
  litter_type: 'litter.settings.litterType',
  weight_unit: 'settings.weightUnit',
  sync_timezone: 'settings.timezone'
}
// The first word of the names in server/utils/deviceSettings.ts
const LITTER_KEYS: Record<string, string> = { Pawbby: 'natural', Tofu: 'tofu', Bentonite: 'bentonite', Mixed: 'mixed' }

/** Describes the events on the timeline of a litter box in the user's language. */
export function useEventText() {
  const { t, te } = useI18n()

  const settingText = ({ setting, description = '' }: { setting?: string; description?: string }) => {
    if (setting === 'reset_deodorant') return t('litter.events.podCounterReset')

    // The new value is only stored in the English description, like "Auto-clean delay set to 5 min"
    const [, value] = description.match(/ (?:turned|set to) (.+)$/) || []
    if (!setting || !SETTING_NAMES[setting] || !value) return t('litter.events.settings-changed')

    const litterKey = setting === 'litter_type' && LITTER_KEYS[value.split(' ')[0]!]
    return t('litter.events.settingChanged', {
      setting: t(SETTING_NAMES[setting]),
      value: litterKey ? t(`litter.types.${litterKey}.name`) : ['on', 'off'].includes(value) ? t(`common.${value}`) : value
    })
  }

  return (log: DeviceLog, petName?: string): string => {
    if (log.type === 'settings-changed') return settingText(log.details || {})
    const key = `litter.events.${log.type}`
    if (!te(key) && !te(key, 'en')) return log.type
    return t(key, {
      name: petName || t(log.type === 'toileted' ? 'litter.events.unknownCat' : 'litter.events.aCat'),
      weight: log.weight,
      seconds: log.duration ?? 0,
      days: log.details?.duration,
      hours: log.details?.hours,
      count: log.details?.count,
      usual: log.details?.usual,
      percent: log.details?.percent,
      from: log.details?.from
    })
  }
}
