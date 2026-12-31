import type { ErrorBoundaryProps } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

/** Plain styles only: this must draw even when the theme or fonts are what failed. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, backgroundColor: '#FFFFFF' }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: '#0C1A2E' }}>This screen stopped working</Text>
      <Text style={{ fontSize: 17, lineHeight: 24, textAlign: 'center', color: '#56647A' }}>Your saved stories and interests are safe. Reload the screen to carry on.</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={{ backgroundColor: '#0C1A2E', borderRadius: 24, paddingHorizontal: 24, paddingVertical: 16 }}>
        <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 17 }}>Reload</Text>
      </Pressable>
    </View>
  );
}
