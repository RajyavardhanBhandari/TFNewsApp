import { BlurView } from 'expo-blur';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';

type Glow = { color: string; x: string; y: string; size: string; light: number; dark: number };

/** Dawn amber, clear midday blue, dusk rose, deep night. The room changes through the day; the layout does not. */
const HOURS: Record<'morning' | 'day' | 'evening' | 'night', Glow[]> = {
  morning: [
    { color: '#F6B65C', x: '92%', y: '2%', size: '75%', light: 0.5, dark: 0.26 },
    { color: '#8FB8F2', x: '0%', y: '48%', size: '70%', light: 0.34, dark: 0.2 },
  ],
  day: [
    { color: '#7FB2F5', x: '88%', y: '4%', size: '78%', light: 0.4, dark: 0.26 },
    { color: '#F3C27A', x: '4%', y: '62%', size: '66%', light: 0.32, dark: 0.16 },
  ],
  evening: [
    { color: '#EE9A6B', x: '90%', y: '3%', size: '76%', light: 0.42, dark: 0.26 },
    { color: '#8C9BEA', x: '2%', y: '54%', size: '72%', light: 0.32, dark: 0.24 },
  ],
  night: [
    { color: '#6F8FE0', x: '86%', y: '2%', size: '78%', light: 0.34, dark: 0.3 },
    { color: '#E4A245', x: '6%', y: '70%', size: '62%', light: 0.22, dark: 0.14 },
  ],
};
const period = (hour: number) => (hour < 5 || hour >= 21 ? 'night' : hour < 11 ? 'morning' : hour < 16 ? 'day' : 'evening');

/** The light behind every screen. Still, so it costs nothing while scrolling. */
export function Ambient() {
  const { colors, dark } = useTheme();
  // Each screen draws its own light, so gradient names must not clash on the web.
  const id = useId().replace(/[^\w]/g, '');
  const glows = HOURS[period(new Date().getHours())];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <Svg width="100%" height="100%">
        <Defs>
          {glows.map((glow, index) => (
            <RadialGradient key={index} id={`${id}${index}`} cx={glow.x} cy={glow.y} rx={glow.size} ry={glow.size} fx={glow.x} fy={glow.y}>
              <Stop offset="0" stopColor={glow.color} stopOpacity={dark ? glow.dark : glow.light} />
              <Stop offset="0.55" stopColor={glow.color} stopOpacity={(dark ? glow.dark : glow.light) * 0.28} />
              <Stop offset="1" stopColor={glow.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((_glow, index) => <Rect key={index} x="0" y="0" width="100%" height="100%" fill={`url(#${id}${index})`} />)}
      </Svg>
    </View>
  );
}

function useReducedTransparency() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduced).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}

/**
 * A pane that content scrolls beneath. Used only for the few fixed layers (header,
 * tab bar, sheets), because blurring every card would drop frames on budget phones.
 * Android and "reduce transparency" get a nearly solid pane instead.
 */
export function Glass({ children, radius = 0, floating, style }: { children?: ReactNode; radius?: number; floating?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors, dark } = useTheme();
  const blurred = !useReducedTransparency() && Platform.OS !== 'android';
  const border = floating ? { borderWidth: 1, borderColor: colors.edge } : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line };
  return (
    <View style={[{ borderRadius: radius }, floating && { boxShadow: `0px 8px 32px ${colors.shade}` }, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        {blurred ? <BlurView intensity={48} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: blurred ? colors.glass : colors.solid, borderRadius: radius }, border]} />
      </View>
      {children}
    </View>
  );
}

/** A translucent card resting on the ambient light. No blur, so it is safe inside lists. */
export function useCard(): ViewStyle {
  const { colors } = useTheme();
  return { backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.edge, boxShadow: `0px 4px 16px ${colors.shade}` };
}
