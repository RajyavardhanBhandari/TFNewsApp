import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';

const light = {
  background: '#F7F9FC',
  /** Cards resting on the ambient light. */
  surface: 'rgba(255,255,255,0.62)',
  /** Glass that content scrolls beneath, and its solid stand-in where blur is unavailable. */
  glass: 'rgba(250,252,255,0.66)',
  solid: 'rgba(250,252,255,0.97)',
  /** The bright edge that makes a pane read as glass. */
  edge: 'rgba(255,255,255,0.95)',
  shade: 'rgba(12,26,46,0.10)',
  placeholder: '#E4EAF2',
  text: '#0C1A2E',
  muted: '#56647A',
  line: 'rgba(12,26,46,0.12)',
  /** TFN amber. For marks and shapes, never for small text on white. */
  amber: '#E4A245',
  amberText: '#8A5607',
  amberWash: '#FDF3E1',
  /** Money: deal amounts only. */
  money: '#0A6B4B',
  highlight: '#FBE7C6',
  danger: '#B3261E',
  button: '#0C1A2E',
  onButton: '#FFFFFF',
  scrim: 'rgba(12,26,46,0.45)',
};
const dark: typeof light = {
  background: '#08111F',
  surface: 'rgba(148,178,224,0.10)',
  glass: 'rgba(16,28,48,0.62)',
  solid: 'rgba(16,28,48,0.98)',
  edge: 'rgba(190,212,245,0.16)',
  shade: 'rgba(0,0,0,0.45)',
  placeholder: '#18263C',
  text: '#F2F5F9',
  muted: '#9DABC0',
  line: 'rgba(190,212,245,0.14)',
  amber: '#E4A245',
  amberText: '#EDB763',
  amberWash: '#2A2618',
  money: '#5CCB9F',
  highlight: '#4A3A1C',
  danger: '#FF8A80',
  button: '#F2F5F9',
  onButton: '#0C1A2E',
  scrim: 'rgba(0,0,0,0.6)',
};
export type Colors = typeof light;

const sans = {
  regular: 'SchibstedGrotesk_400Regular',
  medium: 'SchibstedGrotesk_500Medium',
  semibold: 'SchibstedGrotesk_600SemiBold',
  bold: 'SchibstedGrotesk_700Bold',
  heavy: 'SchibstedGrotesk_800ExtraBold',
};
export const fonts = {
  ...sans,
  serif: 'Newsreader_400Regular',
  serifItalic: 'Newsreader_400Regular_Italic',
  serifBold: 'Newsreader_600SemiBold',
  mark: 'Newsreader_700Bold',
};

/**
 * Four sizes for the whole app: 32, 22, 17 and 13. Hierarchy comes from size first,
 * then weight, then colour. tests/design.test.ts fails if a fifth size appears.
 */
export const SIZE = { title: 32, lead: 22, body: 17, meta: 13 } as const;

const at = (size: keyof typeof SIZE, fontFamily: string, lineHeight: number, letterSpacing = 0): TextStyle => ({ fontFamily, fontSize: SIZE[size], lineHeight, letterSpacing });

/** One grotesque for the interface and headlines, one text serif kept for long reading. */
export const type = {
  title: at('title', fonts.heavy, 40, -0.9),
  lead: at('lead', fonts.heavy, 28, -0.4),
  section: at('lead', fonts.bold, 28, -0.4),
  headline: at('body', fonts.semibold, 24, -0.2),
  label: at('body', fonts.medium, 24, -0.1),
  body: at('body', fonts.regular, 24),
  brief: at('body', fonts.serif, 28),
  small: at('meta', fonts.regular, 16),
  meta: at('meta', fonts.semibold, 16),
} satisfies Record<string, TextStyle>;
export type TypeName = keyof typeof type;

/** Everything sits on an 8-point grid, with 4 as the only half step. */
export const GUTTER = 16;
export const MAX_WIDTH = 680;

type ThemeValue = { colors: Colors; dark: boolean; mode: ThemeMode; setMode: (mode: ThemeMode) => void };
const ThemeContext = createContext<ThemeValue | undefined>(undefined);
const KEY = 'tfn:theme-mode';

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((value) => {
      if (value === 'light' || value === 'dark') setModeState(value);
    }).catch(() => undefined);
  }, []);
  const isDark = (mode === 'system' ? system : mode) === 'dark';
  const value = useMemo<ThemeValue>(() => ({
    colors: isDark ? dark : light,
    dark: isDark,
    mode,
    setMode: (next) => { setModeState(next); void AsyncStorage.setItem(KEY, next).catch(() => undefined); },
  }), [isDark, mode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
export const useColors = (): Colors => useTheme().colors;
