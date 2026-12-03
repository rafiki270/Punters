import type { ReactNode } from 'react'

const PATHS: Record<string, ReactNode> = {
  tv: <><rect x="2.5" y="4" width="15" height="10" rx="1.6" /><path d="M7 17h6" /></>,
  list: <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h9" />,
  image: <><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><circle cx="7.2" cy="8" r="1.4" /><path d="m3 14 4.2-3.6 3.3 2.8 2.6-2.2 3.9 3.2" /></>,
  palette: <><path d="M10 2.8a7.2 7.2 0 1 0 0 14.4c1 0 1.5-.7 1.5-1.5 0-1.4 1-1.9 2.2-1.9H15a2.6 2.6 0 0 0 2.6-2.6c0-4.6-3.4-8.4-7.6-8.4Z" /><circle cx="6.6" cy="9.2" r=".9" /><circle cx="9.5" cy="6.3" r=".9" /><circle cx="13.2" cy="7.6" r=".9" /></>,
  sliders: <><path d="M3 6h7M14 6h3M3 14h3M10 14h7" /><circle cx="12" cy="6" r="2" /><circle cx="8" cy="14" r="2" /></>,
  sparkle: <path d="M10 2.5 11.6 8 17 9.6 11.6 11.2 10 17l-1.6-5.8L3 9.6 8.4 8 10 2.5Z" />,
  plus: <path d="M10 4v12M4 10h12" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  check: <path d="m4 10.5 4 4 8-9" />,
  trash: <path d="M3.5 5.5h13M8 5.5V3.8h4v1.7M5.5 5.5l.7 10.2a1.3 1.3 0 0 0 1.3 1.3h5a1.3 1.3 0 0 0 1.3-1.3l.7-10.2M8.3 8.5v5.5M11.7 8.5v5.5" />,
  grip: <><circle cx="7.5" cy="5" r="1" /><circle cx="12.5" cy="5" r="1" /><circle cx="7.5" cy="10" r="1" /><circle cx="12.5" cy="10" r="1" /><circle cx="7.5" cy="15" r="1" /><circle cx="12.5" cy="15" r="1" /></>,
  play: <path d="M6.5 4.2v11.6L16 10 6.5 4.2Z" />,
  pause: <path d="M6.5 4.5v11M13.5 4.5v11" />,
  next: <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />,
  prev: <path d="M12.5 4.5 7 10l5.5 5.5" />,
  down: <path d="m4.5 7.5 5.5 5.5 5.5-5.5" />,
  link: <path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.8.8M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.8-.8" />,
  sideways: <><rect x="3" y="8.5" width="9" height="8" rx="1.4" /><path d="M8 4.5h5.5A3.5 3.5 0 0 1 17 8v3M14.8 9l2.2 2.2L19 9" /></>,
  shapes: <><rect x="2.5" y="7" width="10" height="6.5" rx="1.3" /><rect x="13.5" y="4" width="4.5" height="12.5" rx="1.3" /></>,
  undo: <path d="M7 5 3.5 8.5 7 12M3.5 8.5h8.2a4.3 4.3 0 0 1 0 8.6H9" />,
  rotate: <path d="M15.8 9A6 6 0 1 0 14 14.2M16 4.5V9h-4.5" />,
  search: <><circle cx="9" cy="9" r="5.2" /><path d="m13 13 3.8 3.8" /></>,
  upload: <path d="M10 13.5V3.8M6.2 7.4 10 3.6l3.8 3.8M3.8 13v2.2a1.4 1.4 0 0 0 1.4 1.4h9.6a1.4 1.4 0 0 0 1.4-1.4V13" />,
  more: <><circle cx="4.5" cy="10" r="1.2" /><circle cx="10" cy="10" r="1.2" /><circle cx="15.5" cy="10" r="1.2" /></>,
  camera: <><path d="M3 7.2A1.7 1.7 0 0 1 4.7 5.5h1.6l1.2-1.8h5l1.2 1.8h1.6A1.7 1.7 0 0 1 17 7.2v7a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 14.2v-7Z" /><circle cx="10" cy="10.5" r="2.8" /></>,
  copy: <><rect x="7" y="7" width="9.5" height="9.5" rx="1.6" /><path d="M13 7V5.1a1.6 1.6 0 0 0-1.6-1.6H5.1a1.6 1.6 0 0 0-1.6 1.6v6.3A1.6 1.6 0 0 0 5.1 13H7" /></>,
  crop: <path d="M5.5 2.5v10.4a1.6 1.6 0 0 0 1.6 1.6h10.4M2.5 5.5h10.4a1.6 1.6 0 0 1 1.6 1.6v10.4" />,
  expand: <path d="M3.5 8V3.5H8M12 3.5h4.5V8M16.5 12v4.5H12M8 16.5H3.5V12" />,
  eye: <><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.4" /></>,
  wand: <path d="m3.5 16.5 9-9M11 6l1.5-1.5 3 3L14 9M15.5 2.5v2M17.5 4.5h-2M5 3.5v2M6 4.5H4" />,
  moon: <path d="M16.5 11.3A6.8 6.8 0 0 1 8.7 3.5a6.8 6.8 0 1 0 7.8 7.8Z" />,
  key: <><circle cx="6.8" cy="13.2" r="3.3" /><path d="m9.2 10.8 7.3-7.3M13.2 6.8l2.3 2.3" /></>,
  help: <><circle cx="10" cy="10" r="7.2" /><path d="M7.9 8a2.2 2.2 0 1 1 3.4 1.9c-.8.5-1.3 1-1.3 2M10 14.6v.1" /></>,
}

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  )
}
