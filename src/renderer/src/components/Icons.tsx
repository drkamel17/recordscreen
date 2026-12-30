import { useId, type SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function base({ size = 18, ...props }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: false,
    ...props
  }
}

export function Logo({ size = 28, className }: { size?: number; className?: string }): JSX.Element {
  const raw = useId()
  const id = `kamel-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="KamelRec"
    >
      <defs>
        <linearGradient id={id} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8db6ff" />
          <stop offset="0.55" stopColor="#4d86f7" />
          <stop offset="1" stopColor="#3ec9b5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13.5" fill={`url(#${id})`} />
      <rect
        x="2.75"
        y="2.75"
        width="42.5"
        height="42.5"
        rx="12.9"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
      <circle
        cx="24"
        cy="24"
        r="10.6"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeDasharray="53 14"
        transform="rotate(-48 24 24)"
      />
      <circle cx="24" cy="24" r="3.6" fill="#ffffff" />
      <circle cx="35.5" cy="13" r="1.5" fill="#ffffff" fillOpacity="0.85" />
    </svg>
  )
}

export function IconRecord(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <circle cx="12" cy="12" r="6.4" />
    </svg>
  )
}

export function IconStop(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2.4" />
    </svg>
  )
}

export function IconPause(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <rect x="6.6" y="5.6" width="3.9" height="12.8" rx="1.5" />
      <rect x="13.5" y="5.6" width="3.9" height="12.8" rx="1.5" />
    </svg>
  )
}

export function IconPlay(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)} fill="currentColor" stroke="none">
      <path d="M8.4 5.6c0-.9 1-1.5 1.8-1l8 5.5c.8.5.8 1.6 0 2.1l-8 5.5c-.8.5-1.8-.1-1.8-1V5.6Z" />
    </svg>
  )
}

export function IconScreenshot(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2c.5 0 1-.2 1.3-.6l.8-1A1.8 1.8 0 0 1 11.2 4h1.6c.5 0 1 .2 1.4.6l.8.9c.3.4.8.6 1.3.6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
      <circle cx="12" cy="12" r="3.2" />
    </svg>
  )
}

export function IconScreen(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="3" y="4.5" width="18" height="12" rx="2.2" />
      <path d="M8.5 20h7M12 16.5V20" />
    </svg>
  )
}

export function IconWindow(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="3" y="4" width="18" height="16" rx="2.4" />
      <path d="M3 8.4h18" />
      <circle cx="6.1" cy="6.2" r="0.55" fill="currentColor" stroke="none" />
      <circle cx="8.2" cy="6.2" r="0.55" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconArea(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
      <rect x="9" y="9" width="6" height="6" rx="1" strokeDasharray="2 2" />
    </svg>
  )
}

export function IconMic(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" />
    </svg>
  )
}

export function IconSpeaker(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 9.5h3l4.2-3.6c.7-.6 1.8-.1 1.8.8v10.6c0 .9-1.1 1.4-1.8.8L7 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" />
      <path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />
    </svg>
  )
}

export function IconSettings(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.1 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7 4.1l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.9 7l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  )
}

export function IconFolder(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.2c.6 0 1.2.3 1.6.8l.8 1c.4.4 1 .7 1.6.7H18a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 18 18.5H6A2.5 2.5 0 0 1 3.5 16v-8.5Z" />
    </svg>
  )
}

export function IconRefresh(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M20 11a8 8 0 0 0-14.6-4.3L3.5 9" />
      <path d="M3.5 4.5V9H8" />
      <path d="M4 13a8 8 0 0 0 14.6 4.3l1.9-2.3" />
      <path d="M20.5 19.5V15H16" />
    </svg>
  )
}

export function IconTrash(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 7h16M9 7V5.4A1.4 1.4 0 0 1 10.4 4h3.2A1.4 1.4 0 0 1 15 5.4V7" />
      <path d="M6.2 7l.7 11.2A2 2 0 0 0 8.9 20h6.2a2 2 0 0 0 2-1.8L17.8 7" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  )
}

export function IconEdit(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 20h4l10.2-10.2a2.4 2.4 0 0 0 0-3.4l-.6-.6a2.4 2.4 0 0 0-3.4 0L4 16v4Z" />
      <path d="M13.2 7.6l3.2 3.2" />
    </svg>
  )
}

export function IconExternal(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M14 4h6v6M20 4l-8.5 8.5" />
      <path d="M18.5 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2h4.5" />
    </svg>
  )
}

export function IconCheck(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4.5 12.5l5 5 10-11" />
    </svg>
  )
}

export function IconX(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function IconMinimize(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M5 12h14" />
    </svg>
  )
}

export function IconMaximize(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="5" y="5" width="14" height="14" rx="1.5" />
    </svg>
  )
}

export function IconRestore(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="4.5" y="8" width="11.5" height="11.5" rx="1.4" />
      <path d="M8 8V6.5A1.5 1.5 0 0 1 9.5 5H18a1.5 1.5 0 0 1 1.5 1.5V15a1.5 1.5 0 0 1-1.5 1.5h-1.5" />
    </svg>
  )
}

export function IconLock(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="4.8" y="10" width="14.4" height="10" rx="2.3" />
      <path d="M8 10V7.4a4 4 0 0 1 8 0V10" />
      <circle cx="12" cy="15" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconAlert(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M12 3.8 21 20H3L12 3.8Z" />
      <path d="M12 9.5v4.2" />
      <circle cx="12" cy="16.8" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconInfo(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <circle cx="12" cy="7.9" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconClock(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </svg>
  )
}

export function IconFilm(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="3" y="4.5" width="18" height="15" rx="2.2" />
      <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21" />
    </svg>
  )
}

export function IconSparkle(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M12 3.5l1.7 5.1a2 2 0 0 0 1.3 1.3l5.1 1.7-5.1 1.7a2 2 0 0 0-1.3 1.3L12 19.7l-1.7-5.1a2 2 0 0 0-1.3-1.3L3.9 11.6l5.1-1.7a2 2 0 0 0 1.3-1.3L12 3.5Z" />
      <path d="M18.5 3.5v3M20 5h-3" />
    </svg>
  )
}

export function IconGrid(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.4" />
    </svg>
  )
}

export function IconTimer(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.4 1.5M9.5 3h5M12 3v2.5" />
    </svg>
  )
}

export function IconVolumeOff(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 9.5h3l4.2-3.6c.7-.6 1.8-.1 1.8.8v10.6c0 .9-1.1 1.4-1.8.8L7 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" />
      <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
    </svg>
  )
}

export function IconEye(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M2.6 12S6 5.8 12 5.8 21.4 12 21.4 12 18 18.2 12 18.2 2.6 12 2.6 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  )
}

export function IconEyeOff(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M4 4l16 16" />
      <path d="M9.9 5.9A10.4 10.4 0 0 1 12 5.8c6 0 9.4 6.2 9.4 6.2a17.6 17.6 0 0 1-2.7 3.4" />
      <path d="M6.1 7.9A17.4 17.4 0 0 0 2.6 12S6 18.2 12 18.2a10 10 0 0 0 3.1-.5" />
      <path d="M10.2 10.2a2.8 2.8 0 0 0 3.6 3.6" />
    </svg>
  )
}

export function IconText(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M5 7V5h14v2M12 5v14M9 19h6" />
    </svg>
  )
}

export function IconPlus(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function IconUser(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  )
}

export function IconImage(props: IconProps): JSX.Element {
  return (
    <svg {...base(props)}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  )
}
