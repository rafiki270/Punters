import { type Screen, type Snapshot, isPortrait } from '@punters/shared'
import { useEffect, useState } from 'react'
import { useTvAddresses } from '../lib/address.ts'
import { navigate } from '../lib/router.ts'
import { act, toast, useVenue } from '../lib/store.ts'
import { Icon } from '../ui/icons.tsx'
import { Button, Dialog } from '../ui/kit.tsx'
import { useSortable } from '../ui/Sortable.tsx'
import { ScreenPreview, sharing } from './Preview.tsx'
import { ScreenPreviewDialog } from './ScreenPreviewDialog.tsx'
import { screenForSpace } from './previewShortcut.ts'
import { ScreenPanel } from './ScreenPanel.tsx'

/** How a screen's connection reads to a person. */
export function screenStatus(screen: Screen): { text: string; tone: 'on' | 'off' | 'none' } {
  if (!screen.paired) return { text: 'No TV yet', tone: 'none' }
  return screen.online ? { text: 'On', tone: 'on' } : { text: 'TV is off', tone: 'off' }
}

/** Reads a code as the TV shows it: two groups of four. */
export const prettyCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`.trim()

export function ScreensPage() {
  const snap = useVenue()
  const [selected, setSelected] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ screenId?: string } | null>(null)
  const [wall, setWall] = useState(false)
  const sortable = useSortable(snap.screens, (ids) => void act('screens.order', { ids }))
  const current = snap.screens.find((s) => s.id === selected) ?? snap.screens[0]

  const [previewId, setPreviewId] = useState<string | null>(null)
  const preview = snap.screens.find(s => s.id === previewId)
  const selectedId = current?.id
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const id = screenForSpace(event, selectedId, target.closest<HTMLElement>('[data-screen-select]')?.dataset.screenSelect,
        target === document.body || target === document.documentElement,
        Boolean(document.querySelector('dialog[open], [role="dialog"], [role="menu"]')))
      if (!id) return
      event.preventDefault()
      setSelected(id)
      setPreviewId(id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  if (snap.screens.length === 0) {
    return (
      <>
        <FirstScreen snap={snap} onAdd={() => setAdding({})} />
        {adding && <AddTv snap={snap} screenId={adding.screenId} onClose={() => setAdding(null)} />}
      </>
    )
  }
  return (
    <>
      <div className="page-head">
        <h1>Screens</h1>
        <Button icon="eye" onClick={() => void identify()} title="Each TV shows its number and name for a few seconds">
          Identify
        </Button>
        <Button icon="expand" onClick={() => setWall(true)}>
          Preview the wall
        </Button>
        <Button variant="primary" icon="plus" onClick={() => setAdding({})}>
          Add TV
        </Button>
      </div>

      {snap.waiting.length > 0 && (
        <div className="waiting">
          {snap.waiting.map((tv) => (
            <div className="waiting-tv" key={tv.id}>
              <Icon name="tv" />
              <span>
                A TV is showing <b className="code-inline">{prettyCode(tv.code)}</b>
              </span>
              <Button small variant="primary" onClick={() => void act('screens.add', { tvId: tv.id })}>
                Add it
              </Button>
            </div>
          ))}
        </div>
      )}

      <p className="muted wall-hint">Drag the screens into the order they hang on the wall, left to right.</p>
      <div className="wall">
        {sortable.items.map((screen, index) => {
          const status = screenStatus(screen)
          const linked = sharing(snap, screen).length
          return (
            <div className="screen-tile" key={screen.id} {...sortable.item(screen.id)}>
              <button
                type="button"
                className="tile"
                data-on={current?.id === screen.id ? '' : undefined}
                data-portrait={isPortrait(screen) ? '' : undefined}
                {...sortable.handle(screen.id)}
                aria-label={`Select ${screen.name}`}
                aria-pressed={current?.id === screen.id}
                aria-keyshortcuts="Space"
                data-screen-select={screen.id}
                onClick={e => { setSelected(screen.id); e.currentTarget.focus({ preventScroll: true }) }}
              >
                <div className="tile-screen" data-off={status.tone !== 'on' ? '' : undefined}>
                  <ScreenPreview snap={snap} screen={screen} />
                </div>
                <div className="tile-label">
                  <b className="tile-number">{index + 1}</b>
                  <span className="tile-name">{screen.name}</span>
                  {linked > 1 && <Icon name="link" size={15} />}
                  <span className="tile-eye-space" aria-hidden="true" />
                  <span className={`dot${status.tone === 'on' ? ' dot-on' : ''}`} title={status.text} />
                </div>
              </button>
              <button type="button" className="tile-eye" aria-label={`Preview ${screen.name}`}
                title={`Preview ${screen.name} (Space)`} aria-haspopup="dialog"
                onClick={e => {
                  e.currentTarget.focus({ preventScroll: true })
                  setSelected(screen.id)
                  setPreviewId(screen.id)
                }}>
                <Icon name="eye" size={16} />
              </button>
            </div>
          )
        })}
        <button type="button" className="tile tile-add" onClick={() => void act<Screen>('screens.create', {}).then((s) => s && setSelected(s.id))}>
          <div className="tile-screen">
            <Icon name="plus" size={26} />
          </div>
          <div className="tile-label">
            <span className="tile-name">Plan a screen</span>
          </div>
        </button>
      </div>

      {current && <ScreenPanel key={current.id} snap={snap} screen={current} onPair={() => setAdding({ screenId: current.id })} />}
      {adding && <AddTv snap={snap} screenId={adding.screenId} onClose={() => setAdding(null)} />}
      {preview && <ScreenPreviewDialog snap={snap} screen={preview} onClose={() => setPreviewId(null)} />}
      {wall && <Wall snap={snap} onClose={() => setWall(false)} />}
    </>
  )
}

async function identify() {
  const result = await act<{ identified: number }>('screens.identify', {})
  if (result) toast(result.identified === 0 ? 'No TVs are connected yet.' : `Look up: ${result.identified === 1 ? 'the TV is' : `${result.identified} TVs are`} showing their number.`)
}

function FirstScreen({ snap, onAdd }: { snap: Snapshot; onAdd: () => void }) {
  const [address] = useTvAddresses()
  const empty = snap.items.length === 0
  return (
    <div className="first">
      <h1>Put your menu on a TV</h1>
      {empty && (
        <div className="banner">
          <span>Your menu is empty. Add a few things first, so the TV has something to show.</span>
          <Button small onClick={() => navigate('/menu')}>
            Go to Menu
          </Button>
        </div>
      )}
      <ol className="steps">
        <li>
          <b>On the TV, open this address</b>
          <span className="address">{address}</span>
          <span className="muted">Any browser will do: a smart TV, a stick, or a computer plugged into the TV.</span>
        </li>
        <li>
          <b>The TV shows a code</b>
          <span className="muted">Eight letters and numbers, in two groups of four.</span>
        </li>
        <li>
          <b>Type the code here</b>
          <span className="muted">{empty ? 'The TV starts showing your menu as you fill it in.' : 'Your menu appears on the TV straight away.'}</span>
        </li>
      </ol>
      <div className="row-gap">
        <Button variant="primary" icon="plus" onClick={onAdd}>
          Add TV
        </Button>
        <Button onClick={() => void act('screens.create', {})}>No TV to hand? Plan a screen first</Button>
      </div>
      {snap.waiting.length > 0 && <p className="muted">A TV on this network is already showing a code. Press Add TV.</p>}
    </div>
  )
}

function AddTv({ snap, screenId, onClose }: { snap: Snapshot; screenId?: string; onClose: () => void }) {
  const [code, setCode] = useState('')
  const planned = snap.screens.filter((s) => !s.paired)
  // A screen planned and waiting for its TV is the likeliest place for a new TV to go.
  const [target, setTarget] = useState(screenId ?? planned[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [address] = useTvAddresses()
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  const submit = async (input: { code?: string; tvId?: string }) => {
    setBusy(true)
    const added = await act<Screen>('screens.add', { ...input, screenId: target || undefined })
    setBusy(false)
    if (added) {
      toast(`${added.name} is connected.`)
      onClose()
    }
  }
  return (
    <Dialog
      title="Add TV"
      onClose={onClose}
      footer={
        <Button variant="primary" disabled={clean.length < 8} busy={busy} onClick={() => void submit({ code: clean })}>
          Add TV
        </Button>
      }
    >
      <div className="fields">
        <p className="muted">
          On the TV, open <b className="code-inline">{address}</b>. Type the code it shows.
        </p>
        <input
          className="code-input"
          value={clean.length > 4 ? `${clean.slice(0, 4)} ${clean.slice(4)}` : clean}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && clean.length === 8 && void submit({ code: clean })}
          placeholder="XXXX XXXX"
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-label="Code shown on the TV"
        />
        {snap.waiting.length > 0 && (
          <div className="field">
            <span className="field-label">Or pick a TV that is waiting</span>
            <div className="row-gap">
              {snap.waiting.map((tv) => (
                <Button key={tv.id} onClick={() => void submit({ tvId: tv.id })}>
                  <span className="code-inline">{prettyCode(tv.code)}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
        {planned.length > 0 && (
          <label className="field">
            <span className="field-label">Which screen is it?</span>
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              {planned.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (planned, no TV yet)
                </option>
              ))}
              <option value="">A new screen</option>
            </select>
          </label>
        )}
      </div>
    </Dialog>
  )
}

/** The whole wall, large, playing exactly as the TVs do. */
function Wall({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  return (
    <Dialog title="Your wall, as the customers see it" size="full" onClose={onClose}>
      <div className="wall-sim">
        {snap.screens.map((screen, index) => (
          <figure key={screen.id} data-portrait={isPortrait(screen) ? '' : undefined}>
            <div className="wall-sim-screen">
              <ScreenPreview snap={snap} screen={screen} small={false} />
            </div>
            <figcaption>
              <b>{index + 1}</b> {screen.name}
              <span className="muted"> · {screenStatus(screen).text}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Dialog>
  )
}
