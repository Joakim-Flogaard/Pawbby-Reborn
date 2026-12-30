import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import { BlockList } from 'node:net'

const STRICT_HOSTS = ['hooks.slack.com', 'discord.com', 'discordapp.com', 'canary.discord.com', 'ptb.discord.com', 'api.telegram.org', 'api.pushover.net']

// This computer and cloud metadata services. The IPv4 ranges also match IPv4-mapped IPv6 addresses.
const BLOCKED_ADDRESSES = new BlockList()
BLOCKED_ADDRESSES.addSubnet('0.0.0.0', 8)
BLOCKED_ADDRESSES.addSubnet('127.0.0.0', 8)
BLOCKED_ADDRESSES.addSubnet('169.254.0.0', 16)
BLOCKED_ADDRESSES.addAddress('::', 'ipv6')
BLOCKED_ADDRESSES.addAddress('::1', 'ipv6')
BLOCKED_ADDRESSES.addSubnet('fe80::', 10, 'ipv6')
BLOCKED_ADDRESSES.addAddress('fd00:ec2::254', 'ipv6')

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
  } else if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw createError({ statusCode: 400, statusMessage: 'Webhook URL protocol must be http or https' })
  }
  return url
}

/** Look up the addresses of a host, without the blocked ones. */
async function findAllowedAddresses(url: URL): Promise<LookupAddress[]> {
  const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true })
  const allowed = addresses.filter(({ address, family }) => {
    const [withoutZone] = address.split('%') // Such as "fe80::1%eth0"
    return !BLOCKED_ADDRESSES.check(withoutZone!, family === 6 ? 'ipv6' : 'ipv4')
  })
  if (!allowed.length) {
    throw createError({ statusCode: 400, statusMessage: 'Loopback and metadata webhook addresses are not allowed for security reasons' })
  }
  return allowed
}

/**
 * Send a notification. Discord reads `content` and Slack reads `text`.
 * With `textOnly`, the body is the plain message without bold markers, for services such as ntfy.
 */
export async function sendWebhook(webhookUrl: string, message: { content: string, text: string }, textOnly: boolean) {
  const url = parseWebhookUrl(webhookUrl)
  const addresses = await findAllowedAddresses(url)

  // Unlike `fetch`, this can be told which addresses to use. Looking the name up again could give a blocked one.
  // It does not follow redirects, which could also lead to a blocked address.
  const { statusCode = 0, statusMessage } = await new Promise<IncomingMessage>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http
    client.request(url, {
      method: 'POST',
      headers: { 'Content-Type': textOnly ? 'text/plain; charset=utf-8' : 'application/json' },
      lookup: (_hostname, { all }, callback) => {
        if (all) callback(null, addresses)
        else callback(null, addresses[0]!.address, addresses[0]!.family)
      },
      signal: AbortSignal.timeout(5000)
    }, (response) => {
      response.destroy() // Only the status is needed
      resolve(response)
    }).on('error', reject).end(textOnly ? message.content.replaceAll('**', '') : JSON.stringify(message))
  })
  if (statusCode < 200 || statusCode > 299) {
    throw createError({ statusCode: 500, statusMessage: `Failed to send webhook: ${statusCode} ${statusMessage}` })
  }
}
