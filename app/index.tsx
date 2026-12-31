import { Redirect } from 'expo-router';
import { usePreferences } from '../src/user/preferences';

export default function Index() {
  return <Redirect href={usePreferences().onboarded ? '/home' : '/onboarding'} />;
}
