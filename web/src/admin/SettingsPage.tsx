import { VENUE_KINDS, formatPrice } from '@punters/shared'
import { type ReactNode, useEffect, useState } from 'react'
import { useTvAddresses } from '../lib/address.ts'
import { rpc } from '../lib/api.ts'
import { act, toast, useVenue } from '../lib/store.ts'
import { Button, Field, Input, Segmented } from '../ui/kit.tsx'

import { ServingFields } from './BeerDetails.tsx'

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
/** Ways of writing a number, shown to the user as an example price rather than as a code. */
const NUMBER_STYLES = ['en-GB', 'en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'sv-SE', 'en-IE', 'ja-JP']

function currencyName(code: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'currency' }).of(code)
    return name ? `${name} (${code})` : code
  } catch {
    return code
  }
}

/** A text box with its own Save button, for values that should not save by accident. */
function SaveBox({ placeholder, label, type = 'text', onSave }: { placeholder: string; label: string; type?: 'text' | 'password'; onSave: (value: string) => void }) {
  const [value, setValue] = useState('')
  const save = () => {
    if (!value.trim()) return
    onSave(value.trim())
    setValue('')
  }
  return (
    <div className="row-gap">
      <input className="input input-mid" type={type} value={value} placeholder={placeholder} aria-label={label} autoComplete="off" onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <Button disabled={!value.trim()} onClick={save}>
        Save
      </Button>
    </div>
  )
}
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
  const [tvAddress, ...otherAddresses] = useTvAddresses()
  const mcp = `${location.origin}/mcp`
  const styles = [...new Set([snap.venue.locale, ...NUMBER_STYLES])]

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
                  <option key={c} value={c}>
                    {currencyName(c)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="How prices are written">
              <select className="input" value={snap.venue.locale} onChange={(e) => void act('venue.update', { locale: e.target.value })}>
                {styles.map((locale) => (
                  <option key={locale} value={locale}>
                    {formatPrice(123450, snap.venue.currency, locale, true)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Block>

        {snap.sections.filter((s) => s.kind === 'tap').map((section) => (
          <Block key={section.id} title={`Beer servings · ${section.name}`}><ServingFields section={section} /></Block>
        ))}
        <Block title="TVs">
          <p>On each TV, open this address. It shows a code; add it under Screens.</p>
          {tvAddress && <div className="address">{tvAddress}</div>}
          {otherAddresses.length > 0 && (
            <details className="small muted">
              <summary>That address does not open on the TV?</summary>
              <p>This server also answers on: {otherAddresses.join(', ')}</p>
            </details>
          )}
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
            <SaveBox
              type="password"
              label="Passcode"
              placeholder={info?.passcode ? 'New passcode' : 'Choose a passcode'}
              onSave={(passcode) => void act('system.set_passcode', { passcode }).then((ok) => { if (ok) { toast('Passcode set. You will be asked for it next time.'); refresh() } })}
            />
            {info?.passcode && (
              <div>
                <Button variant="danger" onClick={() => void act('system.set_passcode', { passcode: '' }).then(refresh)}>
                  Remove the passcode
                </Button>
              </div>
            )}
            <p className="muted small">TVs never need the passcode.</p>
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
        <SaveBox type="password" label="Anthropic key" placeholder="sk-ant-…" onSave={(anthropicKey) => save({ anthropicKey }, 'Anthropic key')} />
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
        <SaveBox type="password" label="Picture key" placeholder={provider === 'openai' ? 'sk-…' : 'Gemini API key'} onSave={(imageKey) => save({ imageProvider: provider, imageKey }, 'Picture key')} />
      </Field>
    </div>
  )
}
