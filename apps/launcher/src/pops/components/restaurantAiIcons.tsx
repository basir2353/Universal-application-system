import type { ReactNode } from "react";

type IconProps = { className?: string };

function Svg({ className, children }: IconProps & { children: ReactNode }): JSX.Element {
  return (
    <svg
      className={className ?? "h-4 w-4"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function IconSparkles({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M12 3v2" />
      <path d="M12 19v2" />
      <path d="M5 12H3" />
      <path d="M21 12h-2" />
      <circle cx="12" cy="12" r="6" />
      <path d="M9.5 12h.01M14.5 12h.01" />
      <path d="M9.5 14.5c.8.8 1.7 1 2.5 1s1.7-.2 2.5-1" />
    </Svg>
  );
}

export function IconMic({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" />
      <path d="M19 11a7 7 0 0 1-14 0" />
      <path d="M12 19v3" />
    </Svg>
  );
}

export function IconMicOff({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
      <path d="M15 9.34V6a3 3 0 0 0-5.94-.6" />
      <path d="M19 11a7 7 0 0 1-9.33 6.64" />
      <path d="M5 11a7 7 0 0 1 .29-2" />
      <path d="M12 19v3" />
      <path d="M3 3l18 18" />
    </Svg>
  );
}

export function IconSend({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </Svg>
  );
}

export function IconSpeaker({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </Svg>
  );
}

export function IconStop({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconChart({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M4 19h16" />
      <path d="M7 16V9" />
      <path d="M12 16V5" />
      <path d="M17 16v-7" />
    </Svg>
  );
}

export function IconClose({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M18 6L6 18M6 6l12 12" />
    </Svg>
  );
}

export function IconExternal({ className }: IconProps): JSX.Element {
  return (
    <Svg className={className}>
      <path d="M14 3h7v7" />
      <path d="M10 14L21 3" />
      <path d="M21 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h6" />
    </Svg>
  );
}
