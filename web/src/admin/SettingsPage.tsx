import { VENUE_KINDS } from '@punters/shared'
import { type ReactNode, useEffect, useState } from 'react'
import { rpc } from '../lib/api.ts'
import { act, toast, useVenue } from '../lib/store.ts'
import { Button, Field, Input, Segmented } from '../ui/kit.tsx'

interface Info {
  version: string
  mode: 'selfhosted' | 'hosted'
  addresses: string[]
  hostname: string
  passcode: boolean
}

interface Token {
  id: string
  name: string
  createdAt: number
  lastUsedAt: number | null
}

const CURRENCIES = ['GBP', 'EUR', 'USD', 'CZK', 'PLN', 'SEK', 'NOK', 'DKK', 'CHF', 'AUD', 'CAD', 'NZD', 'JPY']
const KIND_NAME = { pub: 'Pub or bar', cafe: 'Café', takeaway: 'Takeaway or fast food', restaurant: 'Restaurant', other: 'Something else' }

export function SettingsPage() {
  const snap = useVenue()
  const [info, setInfo] = useState<Info | null>(null)
  const [tokens, setTokens] = useState<Token[]>([])
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null)
  const refresh = () => {
    void rpc<Info>('system.info').then(setInfo).catch(() => undefined)
    void rpc<Token[]>('tokens.list').then(setTokens).catch(() => undefined)
  }
  useEffect(refresh, [])
  const selfHosted = info?.mode === 'selfhosted'
  const tvAddresses = info && ['localhost', '127.0.0.1'].includes(location.hostname) ? info.addresses.map((a) => `${a}/tv`) : [`${location.origin}/tv`]
  const mcp = `${location.origin}/mcp`

  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      <div className="settings">
        <Block title="Your place">
          <div className="fields fields-2">
            <Field label="Name">
              <Input value={snap.venue.name} onCommit={(name) => name.trim() && void act('venue.update', { name })} />
            </Field>
            <Field label="Kind of place">
              <select className="input" value={snap.venue.kind} onChange={(e) => void act('venue.update', { kind: e.target.value })}>
                {VENUE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_NAME[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Currency">
              <select className="input" value={snap.venue.currency} onChange={(e) => void act('venue.update', { currency: e.target.value })}>
                {[...new Set([snap.venue.currency, ...CURRENCIES])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Number style" hint="How prices are written: £6.50 or 6,50 €.">
              <Input value={snap.venue.locale} onCommit={(locale) => locale.trim() && void act('venue.update', { locale })} placeholder="en-GB" />
            </Field>
          </div>
        </Block>

        <Block title="TVs">
          <p>On each TV, open this address. It shows a code; add it under Screens.</p>
          {tvAddresses.map((address) => (
            <div className="address" key={address}>
              {address.replace(/^https?:\/\//, '')}
            </div>
          ))}
          <p className="muted small">A TV remembers itself after a restart. One computer driving several TVs opens one window per TV.</p>
        </Block>

        <Block title="AI">
          <div className="facts">
            <span>
              <b>Looking items up</b> (what a cocktail is and looks like): {snap.ai.research ? 'ready' : 'not set up'}
            </span>
            <span>
              <b>Pictures</b> (better photos, new shapes, generated photos and backgrounds, fun photos): {snap.ai.images ? `ready, using ${snap.ai.imageProvider}` : 'not set up'}
            </span>
            <span className="muted small">Without keys, photo touch-ups, reshaping with soft edges and the ready-made backgrounds still work on this machine.</span>
          </div>
          {selfHosted && <AiKeys />}
        </Block>

        <Block title="AI assistants (MCP)">
          <p>Anything you can do here, an AI assistant can do for you: change prices, add a beer, put a slide up. Connect it to this address with a token.</p>
          <div className="address">{mcp}</div>
          {fresh && (
            <div className="found">
              <b>Token for “{fresh.name}”. Copy it now; it is not shown again.</b>
              <code className="token">{fresh.token}</code>
              <div>
                <Button small icon="copy" onClick={() => void navigator.clipboard.writeText(fresh.token).then(() => toast('Copied.'))}>
                  Copy
                </Button>
              </div>
            </div>
          )}
          <div className="token-list">
            {tokens.map((t) => (
              <div className="token-row" key={t.id}>
                <b>{t.name}</b>
                <span className="muted small">{t.lastUsedAt ? `Last used ${new Date(t.lastUsedAt).toLocaleDateString()}` : 'Never used'}</span>
                <Button small variant="danger" onClick={() => void act('tokens.revoke', { id: t.id }).then(refresh)}>
                  Revoke
                </Button>
              </div>
            ))}
          </div>
          <div>
            <Button icon="key" onClick={() => void act<{ name: string; token: string }>('tokens.create', { name: `Assistant ${tokens.length + 1}` }).then((made) => { if (made) setFresh(made); refresh() })}>
              Create a token
            </Button>
          </div>
        </Block>

        {selfHosted && (
          <Block title="Passcode">
            <p>{info?.passcode ? 'A passcode is asked for before anyone can change things.' : 'Anyone on your network can open this page. Set a passcode to stop that.'}</p>
            <div className="row-gap">
              <Input className="input-mid" value="" placeholder={info?.passcode ? 'New passcode' : 'Choose a passcode'} onCommit={(passcode) => passcode && void act('system.set_passcode', { passcode }).then((ok) => { if (ok) { toast('Passcode set. You will be asked for it next time.'); refresh() } })} ariaLabel="Passcode" />
              {info?.passcode && (
                <Button variant="danger" onClick={() => void act('system.set_passcode', { passcode: '' }).then(refresh)}>
                  Remove the passcode
                </Button>
              )}
            </div>
            <p className="muted small">Press Enter to save. TVs never need the passcode.</p>
          </Block>
        )}

        <p className="muted small">Punters {info?.version}</p>
      </div>
    </>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card card-pad">
      <h3 className="section-title">{title}</h3>
      <div className="fields">{children}</div>
    </section>
  )
}

function AiKeys() {
  const [provider, setProvider] = useState<'openai' | 'gemini'>('openai')
  const save = (input: Record<string, string>, what: string) => void act('ai.configure', input).then((ok) => ok && toast(`${what} saved.`))
  return (
    <div className="fields">
      <Field label="Anthropic key, for looking items up" hint="Kept on this server. It is never shown again.">
        <Input value="" placeholder="sk-ant-…" onCommit={(anthropicKey) => anthropicKey && save({ anthropicKey }, 'Anthropic key')} />
      </Field>
      <Field label="Picture key">
        <Segmented
          value={provider}
          onChange={setProvider}
          options={[
            { value: 'openai', label: 'OpenAI' },
            { value: 'gemini', label: 'Google Gemini' },
          ]}
        />
        <Input value="" placeholder={provider === 'openai' ? 'sk-…' : 'Gemini API key'} onCommit={(imageKey) => imageKey && save({ imageProvider: provider, imageKey }, 'Picture key')} />
      </Field>
      <p className="muted small">Press Enter to save a key.</p>
    </div>
  )
}
