import type { H3Event } from 'h3'

/**
 * Refuse requests that another website can send with the user's cookies. Browsers only let
 * another website send JSON after asking this server for permission, which it never gives.
 */
export function requireJsonRequest(event: H3Event) {
  if (!getHeader(event, 'content-type')?.startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'Content-Type must be application/json' })
  }
}
