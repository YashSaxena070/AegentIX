// Small line icons drawn as SVG, all on the same 20px grid and 1.75 stroke.
type IconProps = { size?: number };

function Icon({ size = 16, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icon"
    >
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => <Icon {...p}><path d="M10 4v12M4 10h12" /></Icon>;
export const CloseIcon = (p: IconProps) => <Icon {...p}><path d="M5 5l10 10M15 5L5 15" /></Icon>;
export const CheckIcon = (p: IconProps) => <Icon {...p}><path d="M4 10.5l4 4 8-9" /></Icon>;
export const ChevronIcon = (p: IconProps) => <Icon {...p}><path d="M6 8l4 4 4-4" /></Icon>;
export const BackIcon = (p: IconProps) => <Icon {...p}><path d="M16 10H4M9 5l-5 5 5 5" /></Icon>;
export const ArrowIcon = (p: IconProps) => <Icon {...p}><path d="M4 10h12M11 5l5 5-5 5" /></Icon>;
export const PlayIcon = (p: IconProps) => <Icon {...p}><path d="M6 4.5v11l9-5.5z" /></Icon>;
export const AlertIcon = (p: IconProps) => (
  <Icon {...p}><path d="M10 3l8 14H2zM10 8.5v3.5M10 14.5v.01" /></Icon>
);
export const SparkIcon = (p: IconProps) => (
  <Icon {...p}><path d="M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6zM15.5 14l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" /></Icon>
);
export const ToolIcon = (p: IconProps) => (
  <Icon {...p}><path d="M12.5 3.5a3.5 3.5 0 0 0-3.3 4.6L3.5 13.8a1.5 1.5 0 0 0 2.1 2.1l5.7-5.7a3.5 3.5 0 0 0 4.6-3.3l-2 1.6-2.3-.5-.5-2.3z" /></Icon>
);

// Result marks for the run strip: heavier strokes so they read at 16px.
export const PassMark = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
    <path d="M5 10.5l3.3 3.3L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const FailMark = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
    <path d="M6 6l8 8M14 6l-8 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
export const UnknownMark = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
    <path d="M7.4 7.8a2.7 2.7 0 1 1 4 2.4c-.8.5-1.4 1-1.4 2v.3" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="10" cy="15.3" r="1.2" fill="currentColor" />
  </svg>
);

// Navigation
export const BotIcon = (p: IconProps) => (
  <Icon {...p}><rect x="3.5" y="6" width="13" height="10" rx="3" /><path d="M10 6V3.5M7.5 10.5v1M12.5 10.5v1M1.5 10.5v2M18.5 10.5v2" /></Icon>
);
export const ChartIcon = (p: IconProps) => <Icon {...p}><path d="M3 16.5h14M5.5 13.5v-4M10 13.5v-8M14.5 13.5v-6" /></Icon>;
export const BookIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5zM4 16.5A1.5 1.5 0 0 0 5.5 18H16M7.5 7h5" /></Icon>
);
export const LogoutIcon = (p: IconProps) => <Icon {...p}><path d="M8 3.5H5a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 5 16.5h3M12 6.5l3.5 3.5-3.5 3.5M15.5 10H8" /></Icon>;

// Landing page features
export const PlugIcon = (p: IconProps) => <Icon {...p}><path d="M7.5 3v4M12.5 3v4M5 7h10v3a5 5 0 0 1-10 0zM10 15v3" /></Icon>;
export const ListIcon = (p: IconProps) => <Icon {...p}><path d="M8 5h8M8 10h8M8 15h8M4 5h.5M4 10h.5M4 15h.5" /></Icon>;
export const ScalesIcon = (p: IconProps) => (
  <Icon {...p}><path d="M10 3v14M6 17h8M4 6h12M4 6l-2.2 5a2.2 2.2 0 0 0 4.4 0zM16 6l-2.2 5a2.2 2.2 0 0 0 4.4 0z" /></Icon>
);
export const ReviewIcon = (p: IconProps) => <Icon {...p}><circle cx="8" cy="7" r="3" /><path d="M2.5 17a5.5 5.5 0 0 1 11 0M13.5 10.5l2 2 3-4" /></Icon>;
export const CompareIcon = (p: IconProps) => <Icon {...p}><path d="M3.5 4h5v12h-5zM11.5 4h5v12h-5z" /></Icon>;
export const ClockIcon = (p: IconProps) => <Icon {...p}><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.8 1.8" /></Icon>;
export const GaugeIcon = (p: IconProps) => <Icon {...p}><path d="M3 14.5a7 7 0 0 1 14 0M10 14.5l3.2-4.2" /></Icon>;
export const KeyIcon = (p: IconProps) => <Icon {...p}><circle cx="6.5" cy="10" r="3.2" /><path d="M9.7 10H18M15 10v3M18 10v2.2" /></Icon>;
export const ShieldIcon = (p: IconProps) => <Icon {...p}><path d="M10 2.5l6 2.3v4.6c0 3.9-2.6 6.6-6 8.1-3.4-1.5-6-4.2-6-8.1V4.8z" /><path d="M7.3 10l1.9 1.9 3.6-3.8" /></Icon>;
export const TerminalIcon = (p: IconProps) => <Icon {...p}><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><path d="M6 8l2.5 2L6 12M10.5 12.5h3.5" /></Icon>;
export const BellIcon = (p: IconProps) => <Icon {...p}><path d="M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 2h-13zM8.3 17.5a1.8 1.8 0 0 0 3.4 0" /></Icon>;
export const ChatIcon = (p: IconProps) => <Icon {...p}><path d="M4 4.5h12A1.5 1.5 0 0 1 17.5 6v7a1.5 1.5 0 0 1-1.5 1.5H9l-4 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5z" /></Icon>;
export const BoxIcon = (p: IconProps) => <Icon {...p}><path d="M10 2.5l7 3.8v7.4l-7 3.8-7-3.8V6.3zM3 6.3l7 3.8 7-3.8M10 10.1v7.4" /></Icon>;
export const CodeIcon = (p: IconProps) => <Icon {...p}><path d="M7 6l-4 4 4 4M13 6l4 4-4 4M11 4.5l-2 11" /></Icon>;
