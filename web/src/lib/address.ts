import { useEffect, useState } from 'react'
import { rpc } from './api.ts'

interface Info {
  addresses: string[]
}

const isLocal = () => ['localhost', '127.0.0.1', '::1'].includes(location.hostname)

/** Home and office networks first; VPN and carrier ranges last. */
function rank(address: string): number {
  const host = address.replace(/^https?:\/\//, '')
  if (host.startsWith('192.168.')) return 0
  if (host.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return 1
  return 2
}

/**
 * Where a TV should point its browser: the address this page was opened on.
 * Opened on the server itself ("localhost"), that means nothing to a TV, so
 * the server's network addresses are offered instead, likeliest first.
 */
export function useTvAddresses(): string[] {
  const [addresses, setAddresses] = useState<string[]>(isLocal() ? [] : [`${location.host}/tv`])
  useEffect(() => {
    if (!isLocal()) return
    void rpc<Info>('system.info')
      .then((info) => {
        const port = location.port ? `:${location.port}` : ''
        const hosts = info.addresses.map((a) => a.replace(/^https?:\/\//, '').replace(/:\d+$/, ''))
        const sorted = [...new Set(hosts)].sort((a, b) => rank(a) - rank(b))
        setAddresses(sorted.length > 0 ? sorted.map((host) => `${host}${port}/tv`) : [`${location.host}/tv`])
      })
      .catch(() => setAddresses([`${location.host}/tv`]))
  }, [])
  return addresses
}
