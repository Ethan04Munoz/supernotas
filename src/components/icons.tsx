import type { ReactNode } from 'react';

type IconProps = {
  size?: number;
  className?: string;
};

type SvgIconProps = IconProps & {
  children: ReactNode;
};

function SvgIcon({ size = 16, className, children }: SvgIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
      viewBox="0 0 16 16"
      width={size}
    >
      {children}
    </svg>
  );
}

export function SuperNotasIcon({ size = 20, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      focusable="false"
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      <defs>
        <linearGradient id="supernotas-icon-gradient" x1="2" x2="22" y1="2" y2="22">
          <stop offset="0" stopColor="#1477dc" />
          <stop offset="1" stopColor="#084a9c" />
        </linearGradient>
      </defs>
      <rect fill="url(#supernotas-icon-gradient)" height="20" rx="5" width="20" x="2" y="2" />
      <rect fill="#d9edff" height="15.2" rx="2.2" width="12.4" x="7.2" y="4.1" />
      <rect fill="#ffffff" height="15.2" rx="2.2" width="12.4" x="5.6" y="5.7" />
      <path
        d="M8.4 9.7h6.6M8.4 12.6h6.6M8.4 15.5h4.2"
        fill="none"
        stroke="#0a64c2"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

export function MinimizeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3.5 8.5h9" />
    </SvgIcon>
  );
}

export function MaximizeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="9" rx="1" width="9" x="3.5" y="3.5" />
    </SvgIcon>
  );
}

export function RestoreIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="8" rx="1" width="8" x="5" y="5" />
      <path d="M3.5 10.3V4.2c0-.4.3-.7.7-.7h6.1" />
    </SvgIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </SvgIcon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 3v10M3 8h10" />
    </SvgIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 8.4l3.1 3.1L13 4.8" />
    </SvgIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="8" cy="8" r="2.3" />
      <path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1" />
    </SvgIcon>
  );
}

export function WindowIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="11" rx="1.6" width="12" x="2" y="2.5" />
      <path d="M2.4 6.2h11.2" />
      <path d="M4.6 4.4h.01M6.4 4.4h.01" strokeWidth="1.8" />
    </SvgIcon>
  );
}

export function DialogIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M2.2 5.1c0-.7.6-1.3 1.3-1.3h2.9l1.3 1.5h4.8c.7 0 1.3.6 1.3 1.3v5.1c0 .7-.6 1.3-1.3 1.3H3.5c-.7 0-1.3-.6-1.3-1.3V5.1z" />
      <path d="M2.2 6.6h11.6" />
    </SvgIcon>
  );
}

export function DropIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M2.5 9.5v1.8c0 .7.5 1.2 1.2 1.2h8.6c.7 0 1.2-.5 1.2-1.2V9.5" />
      <path d="M8 2.5V9M8 9L5.5 6.5M8 9l2.5-2.5" />
    </SvgIcon>
  );
}

export function InstanceIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="7.5" rx="1.2" width="8.5" x="5" y="5.5" />
      <path d="M2.5 10.2V4c0-.8.7-1.5 1.5-1.5h5.2" />
      <path d="M7.4 7.8h3.7v3.1H7.4z" />
    </SvgIcon>
  );
}

export function PrintIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4.5 6V2.8h7V6" />
      <rect height="5.2" rx="1.1" width="11" x="2.5" y="6" />
      <path d="M4.5 10h7v3.4h-7z" />
      <path d="M11.4 7.9h.01" strokeWidth="2" />
    </SvgIcon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="8" cy="8" r="2.6" />
      <path d="M8 1.9v1.3M8 12.8v1.3M1.9 8h1.3M12.8 8h1.3M3.7 3.7l.9.9M11.4 11.4l.9.9M12.3 3.7l-.9.9M4.6 11.4l-.9.9" />
    </SvgIcon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.1 9.8A5.6 5.6 0 0 1 6.2 2.9a5.6 5.6 0 1 0 6.9 6.9z" />
    </SvgIcon>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="8.2" rx="1.2" width="11.5" x="2.25" y="2.6" />
      <path d="M8 10.8v2.4M5.5 13.2h5" />
    </SvgIcon>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10l4-4 4 4" />
    </SvgIcon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 6l4 4 4-4" />
    </SvgIcon>
  );
}

export function PreviewIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect height="11" rx="1.6" width="12" x="2" y="2.5" />
      <path d="M8 3v10" />
      <path d="M4.2 6h2.2M4.2 8.5h2.2M10 6h1.8M10 8.5h1.8" />
    </SvgIcon>
  );
}
