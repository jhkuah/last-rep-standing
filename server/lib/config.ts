export interface Config {
  hevyClientId: string; hevyClientSecret: string; sessionPassword: string; tokenKey: Buffer
  /** Null means a database file in `.data`, for local use only. */
  databaseUrl: string | null
  publicUrl: string; publicContact: string
  /** While set, connecting needs it. */
  inviteCode: string | null
  hevyApiBase: string; hevyAuthBase: string
}

const LOCAL = ['localhost', '127.0.0.1', '[::1]']
const isLocal = (url: URL) => LOCAL.includes(url.hostname)

/** Reads the settings, or throws one message that names every setting that is wrong. Values are never shown. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const problems: string[] = []
  const get = (name: string) => env[name]?.trim() || null
  const need = (name: string) => {
    const value = get(name)
    if (!value) problems.push(`${name} is missing`)
    return value ?? ''
  }
  const address = (name: string, value: string) => {
    if (URL.canParse(value) && /^https?:/.test(value)) return new URL(value)
    problems.push(`${name} must be a web address`)
    return null
  }
  const standIn = (name: string, real: string) => {
    const value = get(name)
    if (!value) return real
    const url = address(name, value)
    if (url && !isLocal(url)) problems.push(`${name} can only be a localhost address`)
    return url?.origin ?? real
  }

  const hevyClientId = need('HEVY_CLIENT_ID')
  const hevyClientSecret = need('HEVY_CLIENT_SECRET')
  const sessionPassword = need('SESSION_PASSWORD')
  if (sessionPassword && sessionPassword.length < 32) problems.push('SESSION_PASSWORD needs 32 or more characters')
  const keyText = need('TOKEN_KEY')
  const tokenKey = Buffer.from(keyText, 'base64')
  if (keyText && (tokenKey.length !== 32 || tokenKey.toString('base64') !== keyText)) problems.push('TOKEN_KEY must be 32 bytes in base64')
  const publicText = need('PUBLIC_URL')
  const publicUrl = publicText ? address('PUBLIC_URL', publicText) : null
  if (publicUrl && publicUrl.protocol !== 'https:' && !isLocal(publicUrl)) problems.push('PUBLIC_URL must start with https')
  const publicContact = need('PUBLIC_CONTACT')
  const databaseUrl = get('DATABASE_URL')
  // a hosted server loses its files with every new version, and the game with them
  if (!databaseUrl && publicUrl && !isLocal(publicUrl)) problems.push('DATABASE_URL is missing')
  const hevyApiBase = standIn('HEVY_API_BASE', 'https://api.hevyapp.com')
  const hevyAuthBase = standIn('HEVY_AUTH_BASE', 'https://hevy.com')

  if (problems.length) throw new Error(`Settings need attention: ${problems.join('; ')}.`)
  return {
    hevyClientId, hevyClientSecret, sessionPassword, tokenKey, databaseUrl, publicUrl: publicUrl!.origin, publicContact,
    inviteCode: get('INVITE_CODE'), hevyApiBase, hevyAuthBase,
  }
}
