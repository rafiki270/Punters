import { type PanelsConfig, type Snapshot, panelRects } from '@punters/shared'
import { MenuControls, PictureAreas } from './SlideEditor.tsx'
import { Segmented, Switch } from '../ui/kit.tsx'

interface Props {
  config: PanelsConfig
  snap: Snapshot
  pages: number
  seconds: number
  font: number
  autoFont: number
  selected: number
  select: (index: number) => void
  set: (patch: Partial<PanelsConfig>) => void
}

export function PanelEditor({ config, snap, selected, select, set, pages, seconds, font, autoFont }: Props) {
  const rects = panelRects(config.shape, config.share)
  const index = Math.min(selected, rects.length - 1)
  const panel = config.panels[index]!
  const change = (patch: Partial<typeof panel>) => set({ panels: config.panels.map((p, i) => i === index ? { ...p, ...patch } : p) })
  return <section className="group fields panel-content">
    <h3 className="section-title">Panel content</h3>
    <div className="panel-map" role="group" aria-label="Choose a panel">
      {rects.map((rect, i) => <button type="button" key={rect.label} aria-pressed={i === index} onClick={() => select(i)}
        style={{ left: `${100 * rect.x}%`, top: `${100 * rect.y}%`, width: `${100 * rect.w}%`, height: `${100 * rect.h}%` }}>{rect.label}</button>)}
    </div>
    {['side', 'stack', 'big-left', 'big-right', 'big-top', 'big-bottom'].includes(config.shape) && <label className="field">
      <span className="field-label">{rects[0]!.label} panel · {config.share}%</span>
      <input type="range" min={25} max={75} step={1} aria-label="Panel share" key={config.shape + config.share}
        defaultValue={config.share} onPointerUp={(e) => set({share:Number(e.currentTarget.value)})}
        onKeyUp={(e) => { if (Number(e.currentTarget.value) !== config.share) set({share:Number(e.currentTarget.value)}) }} />
    </label>}
    <Segmented ariaLabel={rects[index]!.label + ' content'} value={panel.type} onChange={(type) => change({ type })}
      options={[{ value: 'picture', label: 'Picture' }, { value: 'menu', label: 'Menu' }]} />
    {panel.type === 'menu' ? <MenuControls snap={snap} config={panel} set={change} pages={pages} font={font} autoFont={autoFont} seconds={seconds} />
      : <PictureAreas key={index} snap={snap} pictures={[config.pictures[index]!]}
          onChange={([picture]) => set({ pictures: config.pictures.map((p, i) => i === index ? picture! : p) })} />}
    <Switch checked={config.logo} onChange={(logo) => set({ logo })} label="Show your logo" />
  </section>
}
