import type { MatchupNote, NoteMatch } from "../../core";

const FIELDS: { field: keyof MatchupNote; label: string }[] = [
  { field: "levelOneTwo", label: "Level 1-2" },
  { field: "allInWindows", label: "All-in windows" },
  { field: "dangerAbilities", label: "Danger abilities" },
  { field: "recallTiming", label: "Recall timing" },
  { field: "waveGoal", label: "Wave goal" },
];

/** Describes which matchup a note is keyed on, e.g. "Nautilus vs Draven + Thresh". */
export function noteTitle(note: MatchupNote): string {
  const ours = [note.myChampion, note.mySupport].filter(Boolean).join(" + ");
  const theirs = [note.enemyAdc, note.enemySupport].filter(Boolean).join(" + ");
  return ours ? `${ours} vs ${theirs || "anyone"}` : `vs ${theirs}`;
}

export function NoteCard({ match }: { match: NoteMatch }) {
  const { note } = match;
  const filled = FIELDS.filter(({ field }) => String(note[field]).trim());

  return (
    <article className="card note">
      <header>
        <h3>{noteTitle(note)}</h3>
        {note.difficulty !== null && (
          <span className="difficulty" title="Difficulty, 1 easy to 5 hard">
            {"●".repeat(note.difficulty)}
            {"○".repeat(5 - note.difficulty)}
          </span>
        )}
        {note.status === "draft" && <span className="badge">Draft</span>}
      </header>
      {filled.length === 0 ? (
        <p className="muted">No details yet.</p>
      ) : (
        <dl>
          {filled.map(({ field, label }) => (
            <div key={field}>
              <dt>{label}</dt>
              <dd>{String(note[field])}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}
