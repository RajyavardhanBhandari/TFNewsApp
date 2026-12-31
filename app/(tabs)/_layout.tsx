import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icon, Press, SignalLine, T, TabBarSpace, tap, type IconName } from '../../src/ui/core';
import { Glass } from '../../src/ui/light';
import { useColors } from '../../src/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { title: string; icon: IconName; active: IconName }> = {
  home: { title: 'Home', icon: 'home-outline', active: 'home' },
  quick: { title: 'Quick', icon: 'flash-outline', active: 'flash' },
  discover: { title: 'Discover', icon: 'compass-outline', active: 'compass' },
  radar: { title: 'Radar', icon: 'radio-outline', active: 'radio' },
  profile: { title: 'You', icon: 'person-outline', active: 'person' },
};
const HEIGHT = 64;

export default function TabsLayout() {
  return (
    <TabBarSpace.Provider value={HEIGHT + 32}>
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
        {Object.entries(TABS).map(([name, tab]) => <Tabs.Screen key={name} name={name} options={{ title: tab.title }} />)}
      </Tabs>
    </TabBarSpace.Provider>
  );
}

/** A glass bar floating above the feed, close to the thumb. */
function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const safe = useSafeAreaInsets();
  const { background } = useColors();
  return (
    <>
    {/* Stories fade out under the bar, so no half line of text shows below it. */}
    <View pointerEvents="none" style={[styles.fade, { height: safe.bottom + HEIGHT + 32 }]}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="tab-fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={background} stopOpacity="0" /><Stop offset="0.7" stopColor={background} stopOpacity="0.95" /></LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#tab-fade)" />
      </Svg>
    </View>
    <View pointerEvents="box-none" style={[styles.dock, { bottom: safe.bottom + 8 }]}>
      <Glass floating radius={32} style={styles.bar}>
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          return (
            <Press
              key={route.key} accessibilityRole="tab" accessibilityLabel={tab.title} accessibilityState={{ selected: focused }} style={styles.tab}
              onPress={() => {
                tap();
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
            >
              <View style={styles.signal}>{focused ? <SignalLine progress={1} track={false} height={2.5} style={{ width: 32 }} /> : null}</View>
              <Icon name={focused ? tab.active : tab.icon} size={24} c={focused ? 'text' : 'muted'} />
              <T v="meta" c={focused ? 'text' : 'muted'} maxFontSizeMultiplier={1.1}>{tab.title}</T>
            </Press>
          );
        })}
      </Glass>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dock: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 480, height: HEIGHT, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  signal: { position: 'absolute', top: 0, height: 8 },
});
