/** The panels' own small icons, drawn in a box of 24 by 24 in the text's colour */
const SHAPES = {
  /** Kills: a crosshair */
  kills: (
    <g fill="none" stroke="currentColor" strokeWidth="2.4">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 1.500v6M12 16.500v6M1.500 12h6M16.500 12h6" />
    </g>
  ),
  /** Deaths: a skull */
  deaths: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M12 2a9 9 0 0 0-9 9c0 3.200 1.600 5.600 4 7v4h10v-4c2.400-1.400 4-3.800 4-7a9 9 0 0 0-9-9zM8.500 9.700a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600zM15.500 9.700a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600z"
    />
  ),
  /** Assists: a plus */
  assists: <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" d="M12 4.500v15M4.500 12h15" />,
  /** The bullets left */
  bullets: <path fill="currentColor" d="M12 1c-2.200 2-3.500 4.700-3.500 7.500V17h7V8.500C15.500 5.700 14.200 3 12 1zM8 18.500h8V23H8z" />,
  armor: <path fill="currentColor" d="M12 1 3 4.500V11c0 5.500 3.800 10.500 9 12 5.200-1.500 9-6.500 9-12V4.500z" />,
  /** The armor's shield with the helmet cut out of it */
  helmet: <path fill="currentColor" fillRule="evenodd" d="M12 1 3 4.500V11c0 5.500 3.800 10.500 9 12 5.200-1.500 9-6.500 9-12V4.500zM6.500 14v-2a5.500 5.500 0 0 1 11 0v2h-4v-2.500h-3V14z" />,
  /** The defuse kit: a pair of pliers */
  kit: <path fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" d="M9 2.500 13 11l5.500 10.500M15 2.500 11 11 5.500 21.500" />,
  /** A headshot: a head in the sights */
  headshot: (
    <g fill="none" stroke="currentColor" strokeWidth="2.200">
      <circle cx="12" cy="12" r="8.500" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M12 1v5M12 18v5M1 12h5M18 12h5" />
    </g>
  ),
  /** Through a wall: a bullet's way through a slab */
  wallbang: (
    <g fill="none" stroke="currentColor" strokeWidth="2.400">
      <path d="M9.500 2h5v20h-5z" />
      <path strokeLinecap="round" d="M1.500 12h21M18.500 8.500 22.500 12l-4 3.500" />
    </g>
  ),
  /** Through a smoke: a cloud */
  smoke: <path fill="currentColor" d="M7 19a5 5 0 0 1-.700-9.950A6.500 6.500 0 0 1 18.700 9.600 4.750 4.750 0 0 1 18 19z" />,
} as const;

export type PanelIconName = keyof typeof SHAPES;

export const PanelIcon: React.FC<{ name: PanelIconName; size: number }> = ({ name, size }) => (
  <svg data-testid={`icon-${name}`} width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none", display: "block" }} aria-hidden>
    {SHAPES[name]}
  </svg>
);
