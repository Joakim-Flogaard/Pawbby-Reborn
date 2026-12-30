const STRICT_HOSTS = ['hooks.slack.com', 'discord.com', 'discordapp.com', 'canary.discord.com', 'ptb.discord.com', 'api.telegram.org', 'api.pushover.net']
const BLOCKED_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', '::1', '169.254.169.254']

function parseWebhookUrl(webhookUrl: string): URL {
  let url: URL
  try {
    url = new URL(webhookUrl)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Webhook URL is invalid' })
  }

  if (process.env.WEBHOOK_STRICT_MODE === 'true') {
    if (url.protocol !== 'https:' || !STRICT_HOSTS.includes(url.host)) {
      throw createError({ statusCode: 400, statusMessage: 'Strict mode enabled: Webhook URL must be a valid, known secure webhook (Discord, Slack, Telegram, Pushover) over HTTPS.' })
    }
  } else {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw createError({ statusCode: 400, statusMessage: 'Webhook URL protocol must be http or https' })
    }
    if (BLOCKED_HOSTS.includes(url.hostname)) {
      throw createError({ statusCode: 400, statusMessage: 'Loopback and metadata webhook addresses are not allowed for security reasons' })
    }
  }
  return url
}

/**
 * Send a notification. Discord reads `content` and Slack reads `text`.
 * With `textOnly`, the body is the plain message without bold markers, for services such as ntfy.
 */
export async function sendWebhook(webhookUrl: string, message: { content: string, text: string }, textOnly: boolean) {
  const url = parseWebhookUrl(webhookUrl)
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': textOnly ? 'text/plain; charset=utf-8' : 'application/json' },
    body: textOnly ? message.content.replaceAll('**', '') : JSON.stringify(message),
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) {
    throw createError({ statusCode: 500, statusMessage: `Failed to send webhook: ${response.status} ${response.statusText}` })
  }
}
