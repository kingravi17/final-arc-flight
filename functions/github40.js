// GitHub Actions OIDC for the two scenery operations only.
// https://docs.github.com/en/actions/reference/security/oidc
// https://token.actions.githubusercontent.com/.well-known/openid-configuration
//
// Deployment contract: invoke github39 for POST /api/publish39, return 403 on
// failed bearer authentication, strip Authorization before forwarding and keep
// the shelf's hash, date, draw and idempotency checks. Only the publishing job
// needs id-token: write. Protect main and daily.yml, pin trusted actions and
// never run untrusted code in that job. Do not use an environment or custom sub.
// Request a new audience for each operation, date and digest. A replay before
// expiry can only repeat the same content-addressed operation. No JWT is cached.
const origin = 'https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
const issuer = 'https://token.actions.githubusercontent.com'
const jwks = issuer + '/.well-known/jwks'
const repository = 'kingravi17/final-arc-flight'
const ownerId = '14358622', repositoryId = '1513329051'
const ref = 'refs/heads/main'
const workflow = repository + '/.github/workflows/daily.yml@' + ref
const subjects = new Set([
  'repo:' + repository + ':ref:' + ref,
  'repo:kingravi17@' + ownerId + '/final-arc-flight@' + repositoryId + ':ref:' + ref,
])
const rsa = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}
const kidPattern = /^[a-zA-Z0-9_-]{1,128}$/
const utf8 = new TextDecoder('utf-8', {fatal: true})
const bytes = new TextEncoder()

function decode(value) {
  const b64 = value.replaceAll('-', '+').replaceAll('_', '/')
  const raw = atob(b64)
  if (btoa(raw).replace(/=+$/, '') !== b64) throw Error('Invalid base64url')
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

function fresh(claims) {
  const {iat, nbf, exp} = claims, now = Math.floor(Date.now() / 1000)
  // GitHub may backdate nbf. Check age from iat and never extend expiration.
  return [iat, nbf, exp].every(Number.isSafeInteger) &&
    nbf <= now && iat <= now + 30 && now < exp && iat < exp && exp - iat <= 600
}

function allowed(c, audience) {
  return c.iss === issuer && c.aud === audience && subjects.has(c.sub) &&
    c.repository === repository && c.repository_id === repositoryId &&
    c.repository_owner === 'kingravi17' && c.repository_owner_id === ownerId &&
    c.ref === ref && c.ref_type === 'branch' && c.runner_environment === 'github-hosted' &&
    c.workflow_ref === workflow && (!('job_workflow_ref' in c) || c.job_workflow_ref === workflow) &&
    (c.event_name === 'schedule' || c.event_name === 'workflow_dispatch') &&
    !c.head_ref && !c.base_ref && !c.environment && typeof c.jti === 'string' && c.jti.length > 0 &&
    fresh(c)
}

// Only parsed public keys are shared across Worker requests. No cross-request
// streams or private credentials. Refresh on rotation, throttle unknown kids,
// and fail closed on a failed refresh instead of extending any key's lifetime.
const ttl = 5 * 60_000
let loadedAt = -Infinity, lastAttempt = -Infinity, lastMiss = -Infinity
let publicKeys = new Map()

async function signingKey(kid) {
  const now = Date.now()
  const valid = now >= loadedAt && now - loadedAt < ttl
  if (valid && publicKeys.has(kid)) return publicKeys.get(kid)
  if (valid) {
    if (now - lastMiss < 30_000) return null
    lastMiss = now
  } else if (now - lastAttempt < 5_000) return null
  lastAttempt = now
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch(jwks, {
      // Workers supports manual or follow. Reject redirects without following them.
      redirect: 'manual', credentials: 'omit', signal: controller.signal,
      headers: {Accept: 'application/json'},
    })
    if (response.status !== 200 || !response.ok || response.redirected || Number(response.headers.get('content-length')) > 131072)
      return null
    const body = new Uint8Array(await response.arrayBuffer())
    if (body.length > 131072) return null
    const {keys} = JSON.parse(utf8.decode(body))
    if (!Array.isArray(keys) || !keys.length || keys.length > 32) return null
    const next = new Map()
    for (const k of keys) {
      if (k?.kty !== 'RSA' || k.alg !== 'RS256' || k.use !== 'sig' ||
          typeof k.kid !== 'string' || !kidPattern.test(k.kid)) continue
      if (next.has(k.kid)) return null
      const key = await crypto.subtle.importKey('jwk',
        {kty: 'RSA', n: k.n, e: k.e, alg: 'RS256', use: 'sig'}, rsa, false, ['verify'])
      if (key.algorithm.modulusLength < 2048) return null
      next.set(k.kid, key)
    }
    if (!next.size) return null
    publicKeys = next
    loadedAt = now
    return next.get(kid) || null
  } finally {
    clearTimeout(timer)
  }
}

export async function github39(request) {
  try {
    if (request.method !== 'POST' || request.url !== origin + '/api/publish39') return null
    const {headers} = request
    const op = headers.get('x-arc-operation')
    const date = headers.get('x-arc-date')
    const id = headers.get('x-arc-id')
    if (!['stage', 'activate'].includes(op) || !/^[a-f0-9]{64}$/.test(id) ||
        !/^20\d\d-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0,10) !== date)
      return null
    const auth = headers.get('authorization')
    if (!auth || auth.length > 16384) return null
    const jwt = /^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/i.exec(auth)
    if (!jwt) return null
    const header = JSON.parse(utf8.decode(decode(jwt[1])))
    if (header.alg !== 'RS256' || header.typ !== 'JWT' || typeof header.kid !== 'string' ||
        !kidPattern.test(header.kid) || ['crit','b64','jku','jwk','x5u'].some(k => k in header))
      return null
    const claims = JSON.parse(utf8.decode(decode(jwt[2])))
    const aud = origin + '/publish/' + op + '/' + date + '/' + id
    if (!allowed(claims, aud)) return null
    const signature = decode(jwt[3])
    const key = await signingKey(header.kid)
    if (!key || signature.length * 8 !== key.algorithm.modulusLength) return null
    const input = bytes.encode(jwt[1] + '.' + jwt[2])
    if (!await crypto.subtle.verify(rsa, key, signature, input) || !fresh(claims)) return null
    return {op, date, id}
  } catch {
    // Never log a credential, its claims, or the request.
    return null
  }
}
