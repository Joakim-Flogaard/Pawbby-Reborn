import { lookup } from 'node:dns/promises'
import { BlockList } from 'node:net'

const STRICT_HOSTS = ['hooks.slack.com', 'discord.com', 'discordapp.com', 'canary.discord.com', 'ptb.discord.com', 'api.telegram.org', 'api.pushover.net']

// This computer and cloud metadata services. The IPv4 ranges also match IPv4-mapped IPv6 addresses.
const BLOCKED_ADDRESSES = new BlockList()
BLOCKED_ADDRESSES.addSubnet('0.0.0.0', 8)
BLOCKED_ADDRESSES.addSubnet('127.0.0.0', 8)
BLOCKED_ADDRESSES.addSubnet('169.254.0.0', 16)
BLOCKED_ADDRESSES.addAddress('::', 'ipv6')
BLOCKED_ADDRESSES.addAddress('::1', 'ipv6')
BLOCKED_ADDRESSES.addAddress('fd00:ec2::254', 'ipv6')

async function parseWebhookUrl(webhookUrl: string): Promise<URL> {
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
    // Look the name up, because any name can point to a blocked address. An address can end in a zone, such as "%eth0"
    const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true })
    if (addresses.some(({ address, family }) => BLOCKED_ADDRESSES.check(address.split('%')[0]!, family === 6 ? 'ipv6' : 'ipv4'))) {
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
  const url = await parseWebhookUrl(webhookUrl)
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': textOnly ? 'text/plain; charset=utf-8' : 'application/json' },
    body: textOnly ? message.content.replaceAll('**', '') : JSON.stringify(message),
    redirect: 'manual', // A redirect could lead to a blocked address
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) {
    throw createError({ statusCode: 500, statusMessage: `Failed to send webhook: ${response.status} ${response.statusText}` })
  }
}
