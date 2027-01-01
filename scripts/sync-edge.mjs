// Copies the files that the app and the notification service must agree on.
// Supabase deploys only what is inside the function's folder, so a copy is needed.
// tests/notifier.test.ts fails when a copy is out of date.
import { copyFileSync } from 'node:fs';

copyFileSync('src/intelligence/topics.ts', 'supabase/functions/news-notifier/topics.ts');
copyFileSync('src/content/deals.ts', 'supabase/functions/news-notifier/deals.ts');
console.log('Edge copies updated.');
