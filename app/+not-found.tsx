import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { resolveSitePath } from '../src/lib/links';
import { useColors } from '../src/theme';
import { Notice, Page } from '../src/ui/core';

/** Website links such as /some-story/ arrive here and are matched to the right screen. */
export default function NotFound() {
  const router = useRouter();
  const colors = useColors();
  const path = usePathname();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    resolveSitePath(path).then((target) => { if (target) router.replace(target as never); else setFailed(true); }).catch(() => setFailed(true));
  }, [path, router]);
  return (
    <Page padded>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {failed ? <Notice icon="help-circle-outline" title="We can’t find that" body="The link may be old, or the story may have moved." action="Go to Home" onAction={() => router.replace('/')} /> : <ActivityIndicator color={colors.amber} />}
      </View>
    </Page>
  );
}
