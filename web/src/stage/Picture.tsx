import type { Media } from '@punters/shared'

export type Want = 'thumb' | 'sm' | 'md' | 'lg'
const ORDER: Want[] = ['thumb', 'sm', 'md', 'lg']

/** The stored version nearest the size wanted, never bigger than needed if a smaller one will do. */
export function pickUrl(media: Media, want: Want): string {
  const at = ORDER.indexOf(want)
  for (let i = at; i < ORDER.length; i++) {
    const found = media.variants.find((v) => v.label === ORDER[i])
    if (found) return found.url
  }
  for (let i = at - 1; i >= 0; i--) {
    const found = media.variants.find((v) => v.label === ORDER[i])
    if (found) return found.url
  }
  return media.variants.find((v) => v.label === 'orig')?.url ?? ''
}

export const origUrl = (media: Media) => media.variants.find((v) => v.label === 'orig')?.url ?? ''

interface Props {
  media: Media | undefined
  fit: 'cover' | 'contain'
  want: Want
  /** In the admin, an empty area says what it is for. On a TV it stays quiet. */
  placeholder?: string
  /** Videos play on a TV and in the editor, and hold their poster in small previews. */
  play?: boolean
}

export function Picture({ media, fit, want, placeholder, play = true }: Props) {
  if (!media) return <div className="pic pic-empty">{placeholder ? <span>{placeholder}</span> : null}</div>
  const style = { objectFit: fit, backgroundColor: fit === 'cover' ? (media.color ?? undefined) : undefined }
  if (media.kind === 'video') {
    const poster = media.variants.some((v) => v.label !== 'orig') ? pickUrl(media, want) : undefined
    if (!play) return poster ? <img className="pic" src={poster} alt="" style={style} /> : <div className="pic pic-empty" />
    return <video className="pic" src={origUrl(media)} poster={poster} style={style} muted loop autoPlay playsInline />
  }
  return <img className="pic" src={pickUrl(media, want)} alt="" style={style} decoding="async" draggable={false} />
}
