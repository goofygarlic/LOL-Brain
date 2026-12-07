import { useMemo } from "react";
import {
  type BuildRule,
  buildEvaluationContext,
  EMPTY_MATCHUP,
  findMatchupNotes,
  type ItemSet,
  type Matchup,
  type MatchupNote,
  matchupSchema,
  type RuleMatch,
  selectItemSets,
  TAG_LABELS,
  tagCounts,
} from "../../core";
import type { GameData } from "../gameData";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { ChampionNameList, ChampionPicker } from "./ChampionPicker";
import { ItemRow } from "./ItemRow";
import { NoteCard } from "./NoteCard";

interface Props {
  gameData: GameData;
  itemSets: readonly ItemSet[];
  buildRules: readonly BuildRule[];
  matchupNotes: readonly MatchupNote[];
}

type SlotField = "myChampion" | "mySupport" | "enemyAdc" | "enemySupport";

const BOT_LANE: { field: SlotField; label: string }[] = [
  { field: "myChampion", label: "You" },
  { field: "mySupport", label: "Your support" },
  { field: "enemyAdc", label: "Enemy ADC" },
  { field: "enemySupport", label: "Enemy support" },
];

const OTHER_ROLES = ["Top", "Jungle", "Mid"];

/**
 * Enter the bot lane and the rest of the enemy team; see the item set your
 * rules pick and every matchup note that applies. Updates as you type.
 */
export function MatchupScreen({ gameData, itemSets, buildRules, matchupNotes }: Props) {
  const [matchup, setMatchup] = useLocalStorage<Matchup>(
    "lol-brain.matchup",
    EMPTY_MATCHUP,
    (value) => matchupSchema.parse(value),
  );
  const update = (patch: Partial<Matchup>) => {
    setMatchup({ ...matchup, ...patch });
  };
  const setListEntry = (list: "otherEnemies" | "otherAllies", index: number, value: string) => {
    // Build a dense array so unfilled roles are "" rather than holes.
    const next = OTHER_ROLES.map((_, i) => (i === index ? value : (matchup[list][i] ?? "")));
    update({ [list]: next });
  };

  const { outcome, notes, enemyTags } = useMemo(() => {
    const ctx = buildEvaluationContext(matchup, gameData.registry);
    return {
      outcome: selectItemSets(buildRules, itemSets, ctx),
      notes: findMatchupNotes(
        matchupNotes,
        {
          myChampion: ctx.slots.my_champion,
          mySupport: ctx.slots.my_support,
          enemyAdc: ctx.slots.enemy_adc,
          enemySupport: ctx.slots.enemy_support,
        },
        (name) => gameData.registry.keyOf(name),
      ),
      enemyTags: [...tagCounts(ctx.teams.enemy, ctx.tagsOf)].sort((a, b) => b[1] - a[1]),
    };
  }, [matchup, gameData, buildRules, itemSets, matchupNotes]);

  return (
    <div className="matchup">
      <ChampionNameList gameData={gameData} />

      <section className="pickers" aria-label="Matchup">
        <div className="lane">
          {BOT_LANE.map(({ field, label }) => (
            <ChampionPicker
              key={field}
              label={label}
              value={matchup[field]}
              gameData={gameData}
              onChange={(value) => {
                update({ [field]: value });
              }}
            />
          ))}
        </div>
        <details className="rest-of-teams">
          <summary>Rest of both teams</summary>
          <div className="lane">
            {OTHER_ROLES.map((role, i) => (
              <ChampionPicker
                key={`enemy-${role}`}
                label={`Enemy ${role.toLowerCase()}`}
                value={matchup.otherEnemies[i] ?? ""}
                gameData={gameData}
                onChange={(value) => {
                  setListEntry("otherEnemies", i, value);
                }}
              />
            ))}
          </div>
          <div className="lane">
            {OTHER_ROLES.map((role, i) => (
              <ChampionPicker
                key={`ally-${role}`}
                label={`Your ${role.toLowerCase()}`}
                value={matchup.otherAllies[i] ?? ""}
                gameData={gameData}
                onChange={(value) => {
                  setListEntry("otherAllies", i, value);
                }}
              />
            ))}
          </div>
        </details>
        <div className="comp-tags" aria-label="Enemy comp">
          {enemyTags.map(([tag, count]) => (
            <span key={tag} className="chip">
              {TAG_LABELS[tag]} × {count}
            </span>
          ))}
          <button
            className="link"
            onClick={() => {
              setMatchup(EMPTY_MATCHUP);
            }}
          >
            Clear
          </button>
        </div>
      </section>

      <div className="results">
        <section aria-labelledby="build-heading">
          <h2 id="build-heading">Build</h2>
          {outcome.best ? (
            <ItemSetCard match={outcome.best} gameData={gameData} />
          ) : (
            <p className="muted">No build rule matches yet. Add one under Build rules.</p>
          )}
          {outcome.alternatives.length > 0 && (
            <>
              <h3 className="subhead">Also matches</h3>
              {outcome.alternatives.map((match) => (
                <ItemSetCard key={match.rule.id} match={match} gameData={gameData} compact />
              ))}
            </>
          )}
          {outcome.problems.map(({ rule, message }) => (
            <p key={rule.id} className="banner warning">
              Rule <code>{rule.condition}</code> was skipped: {message}
            </p>
          ))}
        </section>

        <section aria-labelledby="notes-heading">
          <h2 id="notes-heading">Lane notes</h2>
          {notes.length === 0 ? (
            <p className="muted">No notes for this matchup yet. Add one under Matchup notes.</p>
          ) : (
            notes.map((match) => <NoteCard key={match.note.id} match={match} />)
          )}
        </section>
      </div>
    </div>
  );
}

function ItemSetCard({
  match,
  gameData,
  compact = false,
}: {
  match: RuleMatch;
  gameData: GameData;
  compact?: boolean;
}) {
  const { rule, itemSet } = match;
  return (
    <article className={compact ? "card item-set compact" : "card item-set"}>
      <header>
        <h3>{itemSet?.name ?? rule.itemSet}</h3>
        <code className="why" title="The rule that picked this set">
          {rule.condition}
        </code>
      </header>
      {itemSet ? (
        <>
          <ItemRow label="Start" names={itemSet.starter} gameData={gameData} />
          <ItemRow label="Core" names={itemSet.core} gameData={gameData} />
          {!compact && (
            <ItemRow label="Situational" names={itemSet.situational} gameData={gameData} />
          )}
          {!compact && itemSet.notes && <p className="set-notes">{itemSet.notes}</p>}
        </>
      ) : (
        <p className="banner warning">No item set is named "{rule.itemSet}".</p>
      )}
    </article>
  );
}
