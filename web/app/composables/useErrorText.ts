/** The errors of the server that a page can show, with their key in `errors` of the language files */
const ERROR_KEYS: Record<string, string> = {
  'Unauthorized - Please log in to access the local dashboard': 'loginRequired',
  'Forbidden - Admins only': 'adminsOnly',
  'Only administrators can create new accounts.': 'adminsOnly',
  'Email and password are required': 'emailPasswordRequired',
  'Name, email, and password are required': 'nameEmailPasswordRequired',
  'Invalid credentials': 'invalidLogin',
  'Current and new password are required': 'passwordsRequired',
  'New password must be at least 6 characters': 'passwordTooShort',
  'User not found or no password set': 'noPassword',
  'Current password is incorrect': 'wrongPassword',
  'Email already in use': 'emailInUse',
  'User ID is required': 'userNotFound',
  'User not found': 'userNotFound',
  'You cannot delete your own account': 'ownAccount',
  'The first account cannot be deleted': 'firstAccount',
  'OIDC is not enabled': 'oidcDisabled',
  'Client ID and client secret are required': 'oidcClientRequired',
  'You cannot unlink an account without a password': 'unlinkWithoutPassword',
  'Device not found': 'deviceNotFound',
  'Device is not reachable': 'deviceUnreachable',
  'Missing deviceId or setting': 'invalidSetting',
  'Invalid value': 'invalidSetting',
  'Sleep window start and stop must differ': 'sameTimes',
  'MQTT host is required': 'mqttHostRequired',
  'Connection failed': 'connectionFailed',
  'Connection timed out': 'connectionTimedOut',
  'Please provide a valid Smart Life User Code.': 'userCodeInvalid',
  'Token and User Code are required.': 'tuyaExpired',
  'Authentication failed or expired': 'tuyaExpired',
  'Failed to generate QR code from Tuya': 'qrFailed',
  'Failed to generate QR code. Please verify your user code in the Smart Life app.': 'qrFailed',
  'Network error reaching Tuya auth service': 'tuyaUnreachable',
  'Error checking QR confirmation status': 'tuyaUnreachable',
  'Logged in, but failed to retrieve devices': 'tuyaNoDevices'
}

export function useErrorText() {
  const { t } = useI18n()
  const fields: Record<string, string> = { 'Issuer URL': 'oidc.issuer', 'Dashboard URL': 'oidc.dashboardUrl' }

  /** The translated text of a failed request, or `fallback` when the server gave no reason. */
  return (error: any, fallback: string): string => {
    const message: string = typeof error === 'string' ? error : error?.data?.statusMessage || ''
    const key = ERROR_KEYS[message]
    if (key) return t(`errors.${key}`)
    if (/^Device .+ is not connected\.$/.test(message)) return t('errors.deviceUnreachable')

    const [, field] = message.match(/^(.+) must be a valid http or https URL$/) || []
    if (field) return t('errors.invalidUrl', { field: fields[field] ? t(fields[field]) : field })
    const [, details] = message.match(/^Could not load the provider: (.*)$/s) || []
    if (details) return t('errors.providerFailed', { details })

    // Details from other software, such as Tuya or the MQTT broker, are only available in English
    return message && message !== 'Server Error' ? message : fallback
  }
}
