import { VENUE_KINDS, type VenueKind } from '@punters/shared'
import { type ReactNode, useEffect, useState } from 'react'
import { login } from '../lib/api.ts'
import { navigate, usePath } from '../lib/router.ts'
import { act, connect, reload, useStore } from '../lib/store.ts'
import { Icon, type IconName } from '../ui/icons.tsx'
import { Button } from '../ui/kit.tsx'
import '../stage/fonts.ts'
import '../ui/ui.css'
import './admin.css'
import { LookPage } from './LookPage.tsx'
import { MediaPage } from './MediaPage.tsx'
import { MenuPage } from './MenuPage.tsx'
import { ScreensPage } from './ScreensPage.tsx'
import { SettingsPage } from './SettingsPage.tsx'
import { TonightPage } from './TonightPage.tsx'

const PAGES: { path: string; label: string; icon: IconName }[] = [
  { path: '', label: 'Screens', icon: 'tv' },
  { path: 'menu', label: 'Menu', icon: 'list' },
  { path: 'media', label: 'Media', icon: 'image' },
  { path: 'look', label: 'Look', icon: 'palette' },
  { path: 'tonight', label: 'Tonight', icon: 'camera' },
  { path: 'settings', label: 'Settings', icon: 'sliders' },
]

export function App() {
  useEffect(connect, [])
  const { snap, locked, offline, pending, toasts } = useStore()
  const [first = ''] = usePath()
  let body: ReactNode
  if (locked) body = <Passcode />
  else if (!snap) body = <div className="center-note">{offline ? 'The server cannot be reached. Trying again…' : ''}</div>
  else if (!snap.venue.ready) body = <Welcome />
  else {
    body = (
      <div className="shell">
        <header className="top">
          <div className="brand">
            <b>Punters</b>
            <span>{snap.venue.name}</span>
          </div>
          <nav className="nav">
            {PAGES.map((page) => (
              <a key={page.path} href={`/${page.path}`} aria-current={first === page.path ? 'page' : undefined} onClick={(e) => { e.preventDefault(); navigate(`/${page.path}`) }}>
                <Icon name={page.icon} />
                {page.label}
              </a>
            ))}
          </nav>
          <div className="saved" aria-live="polite">
            {offline ? 'Offline' : pending > 0 ? 'Saving…' : <><Icon name="check" size={15} /> Saved</>}
          </div>
        </header>
        <main className="page">
          {offline && <div className="banner">The server cannot be reached. Changes will not save until it is back.</div>}
          {first === '' && <ScreensPage />}
          {first === 'menu' && <MenuPage />}
          {first === 'media' && <MediaPage />}
          {first === 'look' && <LookPage />}
          {first === 'tonight' && <TonightPage />}
          {first === 'settings' && <SettingsPage />}
        </main>
      </div>
    )
  }
  return (
    <>
      {body}
      <div className="toasts">
        {toasts.map((t) => (
          <div className="toast" data-kind={t.kind} key={t.id} role="status">
            {t.text}
          </div>
        ))}
      </div>
    </>
  )
}

const KIND_LABEL: Record<VenueKind, { name: string; hint: string }> = {
  pub: { name: 'Pub or bar', hint: 'Taps, cocktails, wine and spirits' },
  cafe: { name: 'Café', hint: 'Coffee, cakes and light food' },
  takeaway: { name: 'Takeaway or fast food', hint: 'Mains, sides, drinks and meal deals' },
  restaurant: { name: 'Restaurant', hint: 'Starters, mains and drinks' },
  other: { name: 'Something else', hint: 'Start with an empty menu' },
}

/** First run: two questions, then straight to the screens. */
function Welcome() {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<VenueKind>('pub')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    await act('venue.setup', { name: name.trim(), kind })
    setBusy(false)
    navigate('/', true)
  }
  return (
    <div className="welcome">
      <div className="welcome-card">
        <b className="welcome-brand">Punters</b>
        <h1>Let’s get your menu on the TVs</h1>
        <p className="muted">Two questions and you are in. Everything can be changed later.</p>
        <label className="field">
          <span className="field-label">What is your place called?</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="The Crown" autoFocus onKeyDown={(e) => e.key === 'Enter' && name.trim() && void go()} />
        </label>
        <div className="field">
          <span className="field-label">What kind of place is it?</span>
          <div className="kind-grid">
            {VENUE_KINDS.map((k) => (
              <button type="button" key={k} className="kind" data-on={kind === k ? '' : undefined} onClick={() => setKind(k)}>
                <b>{KIND_LABEL[k].name}</b>
                <span>{KIND_LABEL[k].hint}</span>
              </button>
            ))}
          </div>
        </div>
        <Button variant="primary" disabled={!name.trim()} busy={busy} onClick={() => void go()}>
          Start
        </Button>
      </div>
    </div>
  )
}

function Passcode() {
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState('')
  const submit = async () => {
    try {
      await login(passcode)
      connect()
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That passcode is not right.')
    }
  }
  return (
    <div className="welcome">
      <div className="welcome-card">
        <b className="welcome-brand">Punters</b>
        <h1>Enter the passcode</h1>
        <input className="input" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void submit()} placeholder="Passcode" autoFocus aria-label="Passcode" />
        {error && <p className="error-text">{error}</p>}
        <Button variant="primary" disabled={!passcode} onClick={() => void submit()}>
          Continue
        </Button>
      </div>
    </div>
  )
}
