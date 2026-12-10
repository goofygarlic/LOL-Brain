import { useMemo } from "react";
import {
  type BuildRule,
  type ChampionPower,
  buildEvaluationContext,
  type CompTarget,
  EMPTY_MATCHUP,
  findMatchupNotes,
  type ItemSet,
  type Matchup,
  type MatchupNote,
  matchupSchema,
  proPickCounts,
  type RuleMatch,
  selectItemSets,
} from "../../core";
import type { GameData } from "../gameData";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { useProGames } from "../hooks/useProGames";
import { DraftBoard } from "./DraftBoard";
import { ItemRow } from "./ItemRow";
import { NoteCard } from "./NoteCard";

interface Props {
  gameData: GameData;
  itemSets: readonly ItemSet[];
  buildRules: readonly BuildRule[];
  matchupNotes: readonly MatchupNote[];
  compTargets: readonly CompTarget[];
  championPower: readonly ChampionPower[];
}

/**
 * Lay out both teams on the draft board; see the item set your rules pick
 * and every matchup note that applies. Updates with every pick.
 */
export function MatchupScreen({
  gameData,
  itemSets,
  buildRules,
  matchupNotes,
  compTargets,
  championPower,
}: Props) {
  // Pro picks only break ties between suggestions, so the board works without a sync.
  const { games } = useProGames();
  const proPicks = useMemo(() => proPickCounts(games), [games]);
  const [matchup, setMatchup] = useLocalStorage<Matchup>(
    "lol-brain.matchup",
    EMPTY_MATCHUP,
    (value) => matchupSchema.parse(value),
  );
  const { outcome, notes } = useMemo(() => {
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
    };
  }, [matchup, gameData, buildRules, itemSets, matchupNotes]);

  return (
    <div className="matchup">
      <DraftBoard
        matchup={matchup}
        onChange={setMatchup}
        gameData={gameData}
        compTargets={compTargets}
        championPower={championPower}
        proPicks={proPicks}
      />
      <div className="draft-actions">
        <button
          type="button"
          className="link"
          onClick={() => {
            // Keep the side you play on; only the picks are cleared.
            setMatchup({ ...EMPTY_MATCHUP, side: matchup.side });
          }}
        >
          Clear board
        </button>
      </div>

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
