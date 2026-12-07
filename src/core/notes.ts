import { type ChampionKey, championKey } from "./champions";
import { type MatchupNote, NOTE_KEY_FIELDS, type NoteKeyField } from "./schema";

export interface NoteMatch {
  note: MatchupNote;
  /** How many key fields the note pins down. Higher is more specific. */
  specificity: number;
}

/**
 * Finds every matchup note that applies, most specific first.
 *
 * A key field left empty means "any", so a note keyed only on enemy ADC
 * Draven shows in every lane against Draven, under any more specific note
 * such as "Nautilus vs Draven + Thresh". Notes with every key empty are
 * ignored so a blank row never shows up everywhere.
 */
export function findMatchupNotes(
  notes: readonly MatchupNote[],
  matchup: Partial<Record<NoteKeyField, ChampionKey | undefined>>,
  resolve: (name: string) => ChampionKey | undefined = championKey,
): NoteMatch[] {
  const matches: NoteMatch[] = [];

  for (const note of notes) {
    let specificity = 0;
    let applies = true;

    for (const field of NOTE_KEY_FIELDS) {
      const wanted = note[field].trim();
      if (!wanted) continue;
      specificity++;
      if (resolve(wanted) !== matchup[field]) {
        applies = false;
        break;
      }
    }

    if (applies && specificity > 0) matches.push({ note, specificity });
  }

  return matches.sort((a, b) => b.specificity - a.specificity);
}
