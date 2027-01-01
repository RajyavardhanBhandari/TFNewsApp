import { clearHistory, useHistory } from '../src/intelligence/store';
import { BackBar, IconButton, List, Notice, Page } from '../src/ui/core';
import { askToConfirm } from '../src/ui/overlay';
import { StoryRow } from '../src/ui/stories';

export default function History() {
  const history = useHistory();
  return (
    <Page bar={(
      <BackBar title="Reading history">
        {history.length ? <IconButton name="trash-outline" label="Clear history" onPress={() => askToConfirm({ title: 'Clear your reading history?', body: 'The list is removed from this device. What your feed has learned stays.', action: 'Clear history', onConfirm: clearHistory })} /> : null}
      </BackBar>
    )}>
      <List
        data={history} keyExtractor={(item) => String(item.article.id)} renderItem={({ item }) => <StoryRow article={item.article} />}
        ListEmptyComponent={<Notice icon="time-outline" title="No reading history" body="Stories you read will be listed here, so you can find them again." />}
      />
    </Page>
  );
}
