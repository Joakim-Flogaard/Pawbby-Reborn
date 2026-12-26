import http from 'node:http'

/** Start a local OpenID Connect provider for test `t`. It uses plain HTTP. */
export async function startProvider(t) {
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, provider.issuer)

    if (pathname === '/.well-known/openid-configuration') {
      res.setHeader('content-type', 'application/json')
      return res.end(JSON.stringify({
        issuer: provider.issuer,
        authorization_endpoint: `${provider.issuer}/authorize`,
        token_endpoint: `${provider.issuer}/token`,
        jwks_uri: `${provider.issuer}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256']
      }))
    }

    res.statusCode = 404
    res.end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.close(); server.closeAllConnections() })

  const provider = {
    issuer: `http://127.0.0.1:${server.address().port}`,
    clientId: 'pawbby',
    clientSecret: 'provider-secret'
  }
  return provider
}
