import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Key points and a short summary that TFN's editors have approved. */
export type Notes = { points: string[]; summary: string };
const known = new Map<number, Notes | null>();

/** Stories without approved notes are simply left out, so callers fall back to the story's own words. */
export async function getNotes(ids: number[]): Promise<Record<number, Notes>> {
  const wanted = ids.filter((id) => !known.has(id));
  if (wanted.length) {
    const { data, error } = await supabase.from('story_notes').select('content_id,points,summary').eq('status', 'approved').in('content_id', wanted);
    if (!error) {
      wanted.forEach((id) => known.set(id, null));
      data.forEach((row) => known.set(Number(row.content_id), { points: row.points as string[], summary: row.summary as string }));
    }
  }
  return Object.fromEntries(ids.flatMap((id) => { const notes = known.get(id); return notes ? [[id, notes]] : []; }));
}

export function useNotes(id: number): Notes | undefined {
  const [notes, setNotes] = useState<Notes | undefined>(known.get(id) ?? undefined);
  useEffect(() => {
    let active = true;
    getNotes([id]).then((found) => { if (active) setNotes(found[id]); }).catch(() => undefined);
    return () => { active = false; };
  }, [id]);
  return notes;
}

export type DraftNotes = Notes & { content_id: number; title: string; url: string; flags: string[] };

export async function isEditor(): Promise<boolean> {
  const { data } = await supabase.rpc('is_editor');
  return data === true;
}
export async function getDrafts(): Promise<DraftNotes[]> {
  const { data, error } = await supabase.rpc('story_note_drafts');
  if (error) throw new Error('Drafts could not be loaded. Check that you’re signed in as an editor.');
  return data as DraftNotes[];
}
export async function reviewNotes(ids: number[], status: 'approved' | 'rejected' | 'draft'): Promise<void> {
  const { error } = await supabase.rpc('review_story_notes', { p_ids: ids, p_status: status });
  if (error) throw new Error('That was not saved. Check your connection and try again.');
  ids.forEach((id) => known.delete(id));
}
export async function editNotes(id: number, { points, summary }: Notes): Promise<void> {
  const { error } = await supabase.rpc('edit_story_note', { p_id: id, p_points: points, p_summary: summary });
  if (error) throw new Error('Your changes were not saved. Check your connection and try again.');
}
