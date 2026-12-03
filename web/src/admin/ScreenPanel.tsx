import { type Screen, type Slide, type Snapshot, DESIGNS, activeSlides, buildFrames, designOf, isPortrait } from '@punters/shared'
import { useState } from 'react'
import { act } from '../lib/store.ts'
import { Icon } from '../ui/icons.tsx'
import { Button, Confirm, Dialog, Input, Menu, Segmented } from '../ui/kit.tsx'
import { useSortable } from '../ui/Sortable.tsx'
import { DesignPicker } from './DesignPicker.tsx'
import { SlidePreview, sharing } from './Preview.tsx'
import { screenStatus } from './ScreensPage.tsx'
import { SlideEditor } from './SlideEditor.tsx'

interface Props {
  snap: Snapshot
  screen: Screen
  onPair: () => void
}

/** Everything about one screen: its TV, and the slides it shows. */
export function ScreenPanel({ snap, screen, onPair }: Props) {
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'remove' | 'release' | null>(null)
  const [share, setShare] = useState<'follow' | 'lead' | null>(null)
  const portrait = isPortrait(screen)
  const playlist = snap.playlists.find((p) => p.id === screen.playlistId)
  const slides = snap.slides.filter((s) => s.playlistId === screen.playlistId).sort((a, b) => a.position - b.position)
  const own = slides.filter((s) => s.until === null)
  const temporary = slides.filter((s) => s.until !== null)
  const linked = sharing(snap, screen)
  const status = screenStatus(screen)
  const sortable = useSortable(own, (ids) => void act('slides.order', { ids }))
  const live = activeSlides(slides, Date.now()).length
  // Pages, not slides: one menu slide that runs to three pages turns the page three times.
  const pages = buildFrames(slides, { sections: snap.sections, items: snap.items, portrait, look: snap.venue.look }).length
  const others = snap.screens.filter((s) => s.id !== screen.id)
  const editingSlide = slides.find((s) => s.id === editing)

  const addSlide = async (designId: string) => {
    const design = snap.savedDesigns?.find(d => d.id === designId) ?? DESIGNS.find(d => d.id === designId)!
    setPicking(false)
    const made = await act<Slide>('slides.add', { screenId: screen.id, layout: design.layout, config: design.config })
    if (made) setEditing(made.id)
  }

  return (
    <section className="card panel">
      <header className="panel-head">
        <Input className="input-bare panel-name" value={screen.name} onCommit={(name) => void act('screens.update', { id: screen.id, name })} ariaLabel="Screen name" />
        <span className={`pill${status.tone === 'on' ? ' pill-ok' : status.tone === 'none' ? ' pill-warn' : ''}`}>
          <span className={`dot${status.tone === 'on' ? ' dot-on' : ''}`} />
          {status.text}
        </span>
        <span className="panel-space" />
        {!screen.paired && (
          <Button small variant="primary" icon="tv" onClick={onPair}>
            Connect a TV
          </Button>
        )}
        {live > 1 && (
          <>
            <Button small icon="prev" title="Back one" aria-label="Back one" onClick={() => void act('screens.back', { id: screen.id })} />
            <Button small icon={playlist?.pausedAtMs ? 'play' : 'pause'} onClick={() => void act('screens.pause', { id: screen.id, paused: !playlist?.pausedAtMs })}>
              {playlist?.pausedAtMs ? 'Carry on' : 'Hold'}
            </Button>
            <Button small icon="next" title="On to the next" aria-label="On to the next" onClick={() => void act('screens.next', { id: screen.id })} />
          </>
        )}
        <Menu
          label="More for this screen"
          items={[
            others.length > 0 ? { label: 'Show the same as another screen…', icon: 'link', onSelect: () => setShare('follow') } : null,
            { label: 'TV mounted sideways? Turn the picture', icon: 'sideways', onSelect: () => void act('screens.update', { id: screen.id, rotation: (screen.rotation + 90) % 360 }) },
            !screen.paired ? { label: portrait ? 'Plan it as a wide TV' : 'Plan it as a tall TV', icon: 'shapes', onSelect: () => void act('screens.update', { id: screen.id, portrait: !portrait }) } : null,
            screen.paired ? { label: 'Reload the TV', icon: 'rotate', onSelect: () => void act('screens.reload', { ids: [screen.id] }) } : null,
            screen.paired ? { label: 'Release the TV', icon: 'tv', onSelect: () => setConfirm('release') } : null,
            { label: 'Remove this screen', icon: 'trash', danger: true, onSelect: () => setConfirm('remove') },
          ]}
        />
      </header>

      {linked.length > 1 && playlist && (
        <div className="shared">
          <Icon name="link" />
          <span>
            Shares its slides with <b>{linked.filter((s) => s.id !== screen.id).map((s) => s.name).join(', ')}</b>
          </span>
          <Segmented
            value={playlist.mode}
            onChange={(mode) => void act('screens.share', { id: screen.id, withId: linked.find((s) => s.id !== screen.id)!.id, mode })}
            options={[
              { value: 'spread', label: 'Carry on across them', title: 'Each screen shows the next page, and they move on together' },
              { value: 'mirror', label: 'Same on each' },
            ]}
          />
          <Button small onClick={() => void act('screens.unshare', { id: screen.id })}>
            Separate
          </Button>
        </div>
      )}

      <p className="muted panel-line">
        {own.length === 0
          ? 'Nothing to show yet. Add a slide.'
          : pages <= 1
            ? 'One slide: this screen stays on it. Add another and the screen will take turns.'
            : live === 1
              ? `This slide runs to ${pages} pages, so the screen turns the page.`
              : `${live} slides, taking turns.`}
        {linked.length > 1 && ' Changes to these slides show on every screen that shares them.'}
        {pages > 1 && linked.length === 1 && others.length > 0 && (
          <>
            {' '}
            <button type="button" className="link-btn" onClick={() => setShare('lead')}>
              Carry on across another screen instead
            </button>
          </>
        )}
      </p>

      <div className="slides">
        {temporary.map((slide) => (
          <div className="slide slide-temp" key={slide.id}>
            <div className="slide-thumb">
              <SlidePreview snap={snap} slide={slide} portrait={portrait} />
            </div>
            <div className="slide-meta">
              <b>{slide.until === 'tonight' ? 'Tonight only' : 'Until the next one'}</b>
              <Button small variant="quiet" icon="close" title="Take it down" aria-label="Take it down" onClick={() => void act('slides.delete', { id: slide.id })} />
            </div>
          </div>
        ))}
        {sortable.items.map((slide) => (
          <div className="slide" key={slide.id} data-off={slide.enabled ? undefined : ''} {...sortable.item(slide.id)}>
            <button type="button" className="slide-thumb" onClick={() => setEditing(slide.id)} {...sortable.handle(slide.id)} title="Open to edit. Drag to change the order.">
              <SlidePreview snap={snap} slide={slide} portrait={portrait} />
            </button>
            <div className="slide-meta">
              <b>{designOf(slide).name}</b>
              <span className="muted">{slide.enabled ? `${slide.durationSec}s` : 'Off'}</span>
            </div>
          </div>
        ))}
        <button type="button" className="slide slide-add" onClick={() => setPicking(true)}>
          <div className="slide-thumb" data-portrait={portrait ? '' : undefined}>
            <Icon name="plus" size={24} />
          </div>
          <div className="slide-meta">
            <b>Add a slide</b>
          </div>
        </button>
      </div>

      {picking && <DesignPicker snap={snap} portrait={portrait} onPick={(id) => void addSlide(id)} onClose={() => setPicking(false)} />}
      {editingSlide && <SlideEditor snap={snap} slide={editingSlide} portrait={portrait} onClose={() => setEditing(null)} />}
      {share && <ShareDialog snap={snap} screen={screen} lead={share === 'lead'} onClose={() => setShare(null)} />}
      {confirm === 'remove' && (
        <Confirm
          title={`Remove ${screen.name}?`}
          body="The screen and its slides are deleted. Its TV, if it has one, goes back to showing a code."
          action="Remove screen"
          onConfirm={() => void act('screens.remove', { id: screen.id })}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'release' && (
        <Confirm
          title="Release the TV?"
          body="The TV goes back to showing a code and can be added somewhere else. This screen keeps its slides, ready for another TV."
          action="Release TV"
          onConfirm={() => void act('screens.release', { id: screen.id })}
          onClose={() => setConfirm(null)}
        />
      )}
    </section>
  )
}

/**
 * Two screens showing one set of slides. Either this screen takes up another's
 * (follow), or another screen joins in on this one's (lead). Whichever screen
 * joins keeps its own slides for when the two are separated.
 */
function ShareDialog({ snap, screen, lead, onClose }: { snap: Snapshot; screen: Screen; lead: boolean; onClose: () => void }) {
  const others = snap.screens.filter((s) => s.id !== screen.id)
  const [otherId, setOtherId] = useState(others[0]?.id ?? '')
  const [mode, setMode] = useState<'spread' | 'mirror'>('spread')
  const other = others.find((s) => s.id === otherId)
  const joiner = lead ? other : screen
  const share = () => void act('screens.share', lead ? { id: otherId, withId: screen.id, mode } : { id: screen.id, withId: otherId, mode }).then(onClose)
  return (
    <Dialog
      title={lead ? `Carry ${screen.name} on across another screen` : `${screen.name}: show the same as another screen`}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={share}>
          Share slides
        </Button>
      }
    >
      <div className="fields">
        <label className="field">
          <span className="field-label">{lead ? 'Which screen joins in?' : 'Which screen?'}</span>
          <select className="input" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
            {others.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="choice-list">
          <button type="button" className="choice" data-on={mode === 'spread' ? '' : undefined} onClick={() => setMode('spread')}>
            <b>Carry on across them</b>
            <span>Each screen shows the next page. A long menu runs along the wall, and the screens move on together.</span>
          </button>
          <button type="button" className="choice" data-on={mode === 'mirror' ? '' : undefined} onClick={() => setMode('mirror')}>
            <b>Same on each</b>
            <span>Every screen shows the same thing at the same moment.</span>
          </button>
        </div>
        <p className="muted small">{joiner?.name ?? 'That screen'} keeps its own slides. They come back when you separate the two.</p>
      </div>
    </Dialog>
  )
}
