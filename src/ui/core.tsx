import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, FlatList, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View,
  type FlatListProps, type PressableProps, type ScrollViewInstance, type ScrollViewProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, GUTTER, MAX_WIDTH, SIZE, type as typography, useColors, type Colors, type TypeName } from '../theme';
import { Ambient, Glass } from './light';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function T({ v = 'body', c = 'text', style, ...props }: TextProps & { v?: TypeName; c?: keyof Colors }) {
  const colors = useColors();
  return <Text maxFontSizeMultiplier={1.6} {...props} style={[typography[v], { color: colors[c] }, style]} />;
}

export function Icon({ name, size = 22, c = 'text' }: { name: IconName; size?: number; c?: keyof Colors }) {
  return <Ionicons name={name} size={size} color={useColors()[c]} />;
}

export function tap(kind: 'light' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  void (kind === 'light' ? Haptics.selectionAsync() : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)).catch(() => undefined);
}

export function Press({ style, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" {...props} style={({ pressed }) => [style, pressed && styles.pressed]} />;
}

export function IconButton({ name, label, onPress, active, badge }: { name: IconName; label: string; onPress: () => void; active?: boolean; badge?: number }) {
  const colors = useColors();
  return (
    <Press accessibilityLabel={badge ? `${label}, ${badge} new` : label} accessibilityState={active === undefined ? undefined : { selected: active }} onPress={onPress} style={styles.iconButton}>
      <Icon name={name} size={23} c={active ? 'amber' : 'text'} />
      {badge ? <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.background }]}><Text style={[styles.badgeText, { color: colors.background }]}>{badge > 9 ? '9+' : badge}</Text></View> : null}
    </Press>
  );
}

export function Button({ label, onPress, kind = 'primary', busy, disabled, icon, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'plain' | 'danger'; busy?: boolean; disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const ink: keyof Colors = kind === 'primary' ? 'onButton' : kind === 'danger' ? 'danger' : 'text';
  return (
    <Press
      accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress}
      style={[styles.button, kind === 'primary' && { backgroundColor: colors.button }, (kind === 'secondary' || kind === 'danger') && { borderWidth: 1, borderColor: colors.line }, disabled && { opacity: 0.4 }, style]}
    >
      {busy ? <ActivityIndicator color={colors[ink]} /> : <>{icon ? <Icon name={icon} size={19} c={ink} /> : null}<T v="label" c={ink}>{label}</T></>}
    </Press>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName }) {
  const colors = useColors();
  return (
    <Press
      accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }} onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? colors.button : colors.surface, borderColor: selected ? colors.button : colors.edge }]}
    >
      {icon ? <Icon name={icon} size={16} c={selected ? 'onButton' : 'muted'} /> : null}
      <T v="label" c={selected ? 'onButton' : 'text'}>{label}</T>
    </Press>
  );
}

/**
 * The line and dot under the TFN wordmark, used wherever something is measured:
 * how far you have read, how strongly you follow a topic, how much of a new reader’s set-up is done.
 */
export function SignalLine({ progress, height = 3, track = true, animated = false, style }: { progress: number; height?: number; track?: boolean; animated?: boolean; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const target = Math.min(1, Math.max(0, progress));
  const [value] = useState(() => new Animated.Value(animated ? 0 : target));
  useEffect(() => {
    if (animated) Animated.timing(value, { toValue: target, duration: 500, useNativeDriver: false }).start();
    else value.setValue(target);
  }, [animated, target, value]);
  const dot = height * 2.6;
  return (
    <View style={[{ height: dot, justifyContent: 'center', paddingRight: dot }, style]}>
      {track ? <View style={[StyleSheet.absoluteFill, { justifyContent: 'center' }]}><View style={{ height: 1, backgroundColor: colors.line }} /></View> : null}
      <Animated.View style={{ height, borderRadius: height, backgroundColor: colors.amber, width: value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
        {target > 0 ? <View style={{ position: 'absolute', right: -dot, top: (height - dot) / 2, width: dot, height: dot, borderRadius: dot, backgroundColor: colors.amber }} /> : null}
      </Animated.View>
    </View>
  );
}

export function Wordmark({ size = 25 }: { size?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="TFN, The Founder Nation" style={{ alignSelf: 'flex-start' }}>
      <T maxFontSizeMultiplier={1.1} style={{ fontFamily: fonts.mark, fontSize: size, lineHeight: size * 1.08, letterSpacing: size * 0.03 }}>TFN</T>
      <SignalLine progress={1} track={false} height={size * 0.1} style={{ width: size * 1.35, marginTop: -size * 0.06 }} />
    </View>
  );
}

/** Room the floating tab bar needs. Screens outside the tabs only clear the home indicator. */
export const TabBarSpace = createContext(0);
const Insets = createContext({ top: 0, bottom: 0 });
/** Space a scrolling list must leave so nothing rests under the glass header or tab bar. */
export const useInsets = () => useContext(Insets);

/**
 * One screen: ambient light at the back, content above it, and a glass bar in front
 * that content scrolls beneath. `padded` is for screens whose content does not scroll.
 */
export function Page({ children, bar, padded }: { children: ReactNode; bar?: ReactNode; padded?: boolean }) {
  const safe = useSafeAreaInsets();
  const tabs = useContext(TabBarSpace);
  const [barHeight, setBarHeight] = useState(bar ? safe.top + 56 : safe.top);
  const insets = useMemo(() => ({ top: bar ? barHeight : safe.top, bottom: safe.bottom + (tabs || 32) }), [bar, barHeight, safe, tabs]);
  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      <Insets.Provider value={insets}>
        <View style={[styles.column, padded && { paddingTop: insets.top, paddingBottom: tabs ? insets.bottom - 16 : 0 }]}>{children}</View>
      </Insets.Provider>
      {bar || safe.top ? (
        <View onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height))} style={styles.bar}>
          <Glass style={{ paddingTop: safe.top }}><View style={styles.barColumn}>{bar}</View></Glass>
        </View>
      ) : null}
    </View>
  );
}

/** A vertical scroll view that starts below the header and ends above the tab bar. */
export function Scroll({ contentContainerStyle, ...props }: ScrollViewProps & { ref?: Ref<ScrollViewInstance> }) {
  const insets = useInsets();
  return <ScrollView showsVerticalScrollIndicator={false} {...props} contentContainerStyle={[contentContainerStyle, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]} />;
}

/** The same, for long lists. */
export function List<Item>(props: FlatListProps<Item> & { ref?: Ref<FlatList<Item>> }) {
  const insets = useInsets();
  return <FlatList showsVerticalScrollIndicator={false} {...props} contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom }} />;
}

export function useBack() {
  const router = useRouter();
  return () => { if (router.canGoBack()) router.back(); else router.replace('/home'); };
}

export function BackBar({ title, children }: { title?: string; children?: ReactNode }) {
  const back = useBack();
  return (
    <View style={styles.backBar}>
      <IconButton name="chevron-back" label="Go back" onPress={back} />
      <T v="headline" numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>{title ?? ''}</T>
      {children}
    </View>
  );
}

export function SectionTitle({ title, action, onAction, note, inset }: { inset?: boolean; title: string; action?: string; onAction?: () => void; note?: string }) {
  return (
    <View style={[styles.sectionTitle, inset && { marginTop: 16, marginBottom: 8 }]}>
      <View style={{ flex: 1 }}>
        <T v="section" accessibilityRole="header">{title}</T>
        {note ? <T v="small" c="muted">{note}</T> : null}
      </View>
      {action && onAction ? <Press onPress={onAction} hitSlop={12} accessibilityLabel={`${action}: ${title}`}><T v="label" c="amberText">{action}</T></Press> : null}
    </View>
  );
}

export function Row({ icon, label, value, onPress, right, danger, last }: { icon?: IconName; label: string; value?: string; onPress?: () => void; right?: ReactNode; danger?: boolean; last?: boolean }) {
  const colors = useColors();
  const content = (
    <>
      {icon ? <Icon name={icon} size={21} c={danger ? 'danger' : 'text'} /> : null}
      <View style={{ flex: 1 }}>
        <T v="label" c={danger ? 'danger' : 'text'}>{label}</T>
        {value ? <T v="small" c="muted">{value}</T> : null}
      </View>
      {right ?? (onPress && !danger ? <Icon name="chevron-forward" size={18} c="muted" /> : null)}
    </>
  );
  const style = [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }];
  return onPress ? <Press onPress={onPress} accessibilityLabel={value ? `${label}, ${value}` : label} style={style}>{content}</Press> : <View style={style}>{content}</View>;
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const colors = useColors();
  // The web build draws its own thumb colour for the "on" state.
  const web = Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : null;
  return <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.amber, false: colors.line }} thumbColor="#FFFFFF" {...web} />;
}

export function Notice({ icon = 'newspaper-outline', title, body, action, onAction, second, onSecond }: {
  icon?: IconName; title: string; body: string; action?: string; onAction?: () => void; second?: string; onSecond?: () => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.notice}>
      <View style={[styles.noticeIcon, { backgroundColor: colors.surface }]}><Icon name={icon} size={26} /></View>
      <T v="section" style={{ textAlign: 'center' }}>{title}</T>
      <T c="muted" style={{ textAlign: 'center', maxWidth: 320 }}>{body}</T>
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: 8, minWidth: 184 }} /> : null}
      {second && onSecond ? <Button kind="plain" label={second} onPress={onSecond} /> : null}
    </View>
  );
}

export function Skeleton({ height, width = '100%', radius = 6, style }: { height: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height, width, borderRadius: radius, backgroundColor: useColors().placeholder }, style]} />;
}

export function FeedSkeleton({ lead = true }: { lead?: boolean }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View accessibilityLabel="Loading stories" style={{ paddingHorizontal: GUTTER, paddingTop: 16, gap: 24, opacity: pulse }}>
      {lead ? <View style={{ gap: 16 }}><Skeleton height={200} radius={16} /><Skeleton height={24} /><Skeleton height={24} width="70%" /></View> : null}
      {[0, 1, 2, 3].map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1, gap: 8 }}><Skeleton height={16} /><Skeleton height={16} width="85%" /><Skeleton height={16} width="40%" /></View>
          <Skeleton height={96} width={96} radius={16} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 2, minWidth: 16, height: 16, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  badgeText: { fontFamily: fonts.bold, fontSize: SIZE.meta, lineHeight: 16 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 40, borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barColumn: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  backBar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, paddingHorizontal: GUTTER, marginTop: 32, marginBottom: 16 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8, marginHorizontal: GUTTER },
  notice: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingVertical: 56 },
  noticeIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
});
