/** SHFFL visual tokens. Gold is reserved exclusively for promoted venues. */
export const colors = {
  bg: '#060609',
  surface: '#0D0D12',
  raised: '#0D0D12',
  pink: '#FF2E7A',
  cyan: '#24E0FF',
  amber: '#FFC247',
  gold: '#FFC247',
  text: '#FBFAFF',
  muted: '#9C98AE',
  mutedDeep: '#6C6880',
  line: '#292831',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  pinkBorder: 'rgba(255, 46, 122, 0.35)',
  danger: '#FF5C6C',
  green: '#63E6A8',
  // Compatibility aliases used by existing screen components.
  mint: '#FF2E7A',
  purple: '#A57AFF',
  textSecondary: '#9C98AE',
  textMuted: '#6C6880',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { button: 10, card: 16, sheet: 20, sm: 10, md: 16, lg: 20 };
export const typography = {
  // The reference screens use a wide editorial sans for display text. The
  // condensed display face made every heading narrower than the source UI.
  display: 'InstrumentSans',
  title: 'InstrumentSans',
  question: 'Archivo900',
  empty: 'Archivo800',
  body: 'InstrumentSans',
  bodyStrong: 'InstrumentSans600',
  button: 'InstrumentSans700',
  mono: 'PlexMono',
  monoMedium: 'PlexMono500',
} as const;
