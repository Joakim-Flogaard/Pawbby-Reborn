export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }

  const body = await readBody(event)
  if (!body?.webhookUrl) {
    throw createError({ statusCode: 400, statusMessage: 'Webhook URL is required' })
  }

  const message = {
    content: "✅ **PAWBBY Reborn**: Webhook push notifications are successfully configured!",
    text: "✅ *PAWBBY Reborn*: Webhook push notifications are successfully configured!"
  }

  try {
    await sendWebhook(body.webhookUrl, message, body.webhookTextOnly === true)
    return { success: true }
  } catch (e: any) {
    throw createError({ statusCode: e.statusCode || 500, statusMessage: e.message })
  }
})
