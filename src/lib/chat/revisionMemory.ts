import type { SupabaseClient } from '@supabase/supabase-js';
import { revisionQueue } from './studyWorkflow';

export async function loadRevisionQueue(db: SupabaseClient, userId: string, subjects?: string[]) {
  const signal = AbortSignal.timeout(1800);
  const { data } = await db
    .from('flashcard_deck_progress')
    .select('deck_id,card_ratings')
    .eq('user_id', userId)
    .order('last_reviewed_at', { ascending: false })
    .limit(20)
    .abortSignal(signal);
  if (!data?.length) return [];
  const { data: decks } = await db
    .from('flashcard_decks')
    .select('id,title,subject')
    .eq('user_id', userId)
    .in(
      'id',
      data.map((row) => row.deck_id)
    )
    .abortSignal(signal);
  const allowed = subjects?.map((s) => s.toLowerCase().trim());
  return revisionQueue(
    data,
    (decks || []).filter((deck) => !allowed || allowed.includes(deck.subject?.toLowerCase().trim()))
  );
}
