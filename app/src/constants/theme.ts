/** The app has one look in light and dark mode for now. */
export const Palette = {
  ink: '#10131F',
  inkSoft: '#4A5068',
  onIndigo: '#FFFFFF',
  indigo: '#26309B',
  recording: '#D5303E',
  bar: '#2B2F45',
  card: '#FFFFFF',
  line: '#D3D7EA',
  picked: '#E3E7FB',
  paper: '#F3F4FB',
  problem: '#FBE6E7',
  gradient: 'linear-gradient(180deg, #FFFFFF 0%, #FBFBFE 24%, #B9BDE3 52%, #3B46A8 80%, #26309B 100%)',
} as const;

/** Each name is one loaded font file, so set these instead of `fontWeight`. */
export const Type = {
  heading: 'Outfit_400Regular',
  label: 'Outfit_500Medium',
  /** For what people say. Android fills in Indian scripts from Noto Sans. */
  speech: 'OpenSans_400Regular',
} as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** The small line above a section. */
export const Caption = {
  fontFamily: Type.label,
  fontSize: 15,
  lineHeight: 20,
  color: Palette.inkSoft,
} as const;

/** The outline shared by buttons and boxes. */
export const Surface = {
  borderRadius: 14,
  borderWidth: 1.5,
  borderColor: Palette.line,
  backgroundColor: Palette.card,
} as const;
