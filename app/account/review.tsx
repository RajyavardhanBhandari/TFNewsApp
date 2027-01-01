import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { editNotes, getDrafts, reviewNotes, type DraftNotes } from '../../src/content/notes';
import { GUTTER } from '../../src/theme';
import { BackBar, Button, FeedSkeleton, Notice, Page, Press, Scroll, T } from '../../src/ui/core';
import { Field } from '../../src/ui/Field';
import { useCard } from '../../src/ui/light';
import { askToConfirm, showToast } from '../../src/ui/overlay';

/** For editors: AI drafts wait here, and readers see nothing until someone approves. */
export default function Review() {
  const [drafts, setDrafts] = useState<DraftNotes[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { setError(''); getDrafts().then(setDrafts).catch((problem: Error) => setError(problem.message)); }, []);
  useEffect(load, [load]);

  const review = async (ids: number[], status: 'approved' | 'rejected') => {
    setBusy(true);
    try {
      await reviewNotes(ids, status);
      setDrafts((items) => items?.filter((item) => !ids.includes(item.content_id)));
      const what = ids.length === 1 ? 'Draft' : `${ids.length} drafts`;
      showToast(`${what} ${status}`, () => { void reviewNotes(ids, 'draft').then(load, (problem: Error) => showToast(problem.message)); });
    } catch (problem) { showToast((problem as Error).message); }
    setBusy(false);
  };
  const flagged = drafts?.filter((item) => item.flags.length).length ?? 0;
  const approveAll = () => {
    const ids = drafts!.map((item) => item.content_id);
    if (!flagged) { void review(ids, 'approved'); return; }
    askToConfirm({
      title: `Approve all ${ids.length}?`,
      body: `${flagged} of them ${flagged === 1 ? 'has' : 'have'} a name or number that is not in the story. Readers will see ${ids.length === 1 ? 'it' : 'them all'} straight away.`,
      action: 'Approve all', onConfirm: () => void review(ids, 'approved'),
    });
  };

  return (
    <Page bar={<BackBar title="Review key points">{drafts && drafts.length > 1 ? <Button label={`Approve all ${drafts.length}`} busy={busy} onPress={approveAll} style={{ minHeight: 40, paddingHorizontal: 16, marginRight: 8 }} /> : null}</BackBar>}>
      <Scroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 16 }}>
        {error ? <Notice icon="cloud-offline-outline" title="Drafts didn’t load" body={error} action="Try again" onAction={load} /> : null}
        {!drafts && !error ? <FeedSkeleton lead={false} /> : null}
        {drafts && !drafts.length ? <Notice icon="checkmark-done-outline" title="Nothing to review" body="New drafts appear here after a story is published." /> : null}
        {/* Flagged drafts come first, because they need eyes. */}
        {drafts ? [...drafts].sort((a, b) => b.flags.length - a.flags.length).map((item) => (
          <DraftCard
            key={item.content_id} draft={item} busy={busy} onReview={(status) => void review([item.content_id], status)}
            onSaved={(next) => setDrafts((items) => items?.map((other) => (other.content_id === next.content_id ? next : other)))}
          />
        )) : null}
      </Scroll>
    </Page>
  );
}

function DraftCard({ draft, busy, onReview, onSaved }: { draft: DraftNotes; busy: boolean; onReview: (status: 'approved' | 'rejected') => void; onSaved: (draft: DraftNotes) => void }) {
  const card = useCard();
  const router = useRouter();
  const [editing, setEditing] = useState<DraftNotes>();
  const save = async () => {
    if (!editing) return;
    if (editing.points.some((point) => !point.trim()) || !editing.summary.trim()) { showToast('Fill in all three points and the summary'); return; }
    try { await editNotes(editing.content_id, editing); onSaved({ ...editing, flags: [] }); setEditing(undefined); } catch (problem) { showToast((problem as Error).message); }
  };
  return (
    <View style={[card, styles.card]}>
      <Press accessibilityRole="link" onPress={() => router.push(`/article/${draft.content_id}` as never)}><T v="headline">{draft.title}</T></Press>
      {draft.flags.length ? <T v="small" c="danger">Not in the story: {draft.flags.join(', ')}</T> : null}
      {editing ? (
        <>
          {editing.points.map((point, index) => <Field key={index} label={`Point ${index + 1}`} multiline value={point} onChangeText={(value) => setEditing({ ...editing, points: editing.points.map((other, at) => (at === index ? value : other)) })} />)}
          <Field label="Summary" multiline value={editing.summary} onChangeText={(summary) => setEditing({ ...editing, summary })} />
          <View style={styles.actions}><Button kind="secondary" label="Cancel" onPress={() => setEditing(undefined)} style={styles.action} /><Button label="Save" onPress={() => void save()} style={styles.action} /></View>
        </>
      ) : (
        <>
          {draft.points.map((point) => <T key={point}>{`• ${point}`}</T>)}
          <T v="small" c="muted">{draft.summary}</T>
          <View style={styles.actions}>
            <Button kind="secondary" label="Reject" disabled={busy} onPress={() => onReview('rejected')} style={styles.action} />
            <Button kind="secondary" label="Edit" onPress={() => setEditing(draft)} style={styles.action} />
            <Button label="Approve" disabled={busy} onPress={() => onReview('approved')} style={styles.action} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 16 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, paddingHorizontal: 8 },
});
