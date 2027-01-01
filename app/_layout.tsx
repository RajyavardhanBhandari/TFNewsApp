import Ionicons from '@expo/vector-icons/Ionicons';
import { Newsreader_400Regular } from '@expo-google-fonts/newsreader/400Regular';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader/400Regular_Italic';
import { Newsreader_600SemiBold } from '@expo-google-fonts/newsreader/600SemiBold';
import { Newsreader_700Bold } from '@expo-google-fonts/newsreader/700Bold';
import { SchibstedGrotesk_400Regular } from '@expo-google-fonts/schibsted-grotesk/400Regular';
import { SchibstedGrotesk_500Medium } from '@expo-google-fonts/schibsted-grotesk/500Medium';
import { SchibstedGrotesk_600SemiBold } from '@expo-google-fonts/schibsted-grotesk/600SemiBold';
import { SchibstedGrotesk_700Bold } from '@expo-google-fonts/schibsted-grotesk/700Bold';
import { SchibstedGrotesk_800ExtraBold } from '@expo-google-fonts/schibsted-grotesk/800ExtraBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { brain } from '../src/intelligence/store';
import { flush } from '../src/intelligence/sync';
import { notificationsSupported, scheduleBriefs } from '../src/notifications/service';
import { ThemeProvider, useTheme } from '../src/theme';
import { Overlays } from '../src/ui/overlay';
import { AuthProvider } from '../src/user/auth';
import { preferences } from '../src/user/preferences';

export { ErrorBoundary } from '../src/ui/ErrorBoundary';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    Newsreader_400Regular, Newsreader_400Regular_Italic, Newsreader_600SemiBold, Newsreader_700Bold,
    SchibstedGrotesk_400Regular, SchibstedGrotesk_500Medium, SchibstedGrotesk_600SemiBold, SchibstedGrotesk_700Bold, SchibstedGrotesk_800ExtraBold,
  });
  const [restored, setRestored] = useState(false);
  useEffect(() => { void Promise.all([preferences.ready, brain.ready]).then(() => setRestored(true)); }, []);
  const ready = (fontsLoaded || Boolean(fontError)) && restored;
  useEffect(() => { if (ready) SplashScreen.hide(); }, [ready]);
  if (!ready) return null;
  return (
    <ThemeProvider>
      <AuthProvider>
        <Screens />
      </AuthProvider>
    </ThemeProvider>
  );
}

function Screens() {
  const { colors, dark } = useTheme();
  const router = useRouter();

  useEffect(() => {
    void scheduleBriefs();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') { void scheduleBriefs(); void flush(); }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!notificationsSupported) return undefined;
    const open = (response: Notifications.NotificationResponse) => {
      const link = response.notification.request.content.data?.deepLink;
      Notifications.clearLastNotificationResponse();
      // Only paths inside the app. A notification can never send someone to another site.
      router.push((typeof link === 'string' && /^\/(?!\/)/.test(link) ? link : '/notifications') as never);
    };
    const launchedBy = Notifications.getLastNotificationResponse();
    if (launchedBy) open(launchedBy);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen name="auth/index" options={{ presentation: 'modal' }} />
      </Stack>
      <Overlays />
    </>
  );
}
