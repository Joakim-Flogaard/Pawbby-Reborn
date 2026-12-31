import net from 'node:net'
import mqtt from 'mqtt-packet' // Installed with mqtt

/** Start an MQTT broker that keeps what the app publishes. */
export async function startBroker(t) {
  const messages = []
  const sockets = new Set()
  const server = net.createServer((socket) => {
    sockets.add(socket)
    socket.on('error', () => {})
    socket.on('data', (data) => parser.parse(data))
    const parser = mqtt.parser()
    const reply = (packet) => socket.write(mqtt.generate(packet))
    parser.on('packet', ({ cmd, messageId, topic, payload, retain, subscriptions }) => {
      if (cmd === 'connect') reply({ cmd: 'connack', returnCode: 0, sessionPresent: false })
      if (cmd === 'subscribe') reply({ cmd: 'suback', messageId, granted: subscriptions.map(() => 0) })
      if (cmd === 'pingreq') reply({ cmd: 'pingresp' })
      if (cmd === 'publish') messages.push({ topic, retain, body: payload.length ? JSON.parse(topic.endsWith('/availability') ? `"${payload}"` : payload) : null })
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    for (const socket of sockets) socket.destroy()
    server.close()
  })
  return { port: server.address().port, messages, getMessages: (topic) => messages.filter((message) => message.topic === topic) }
}
