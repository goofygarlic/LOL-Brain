import { championKey } from "./champions";
import { findMatchupNotes } from "./notes";
import { type MatchupNote, matchupNoteSchema } from "./schema";
import { testRegistry } from "./testing";

const registry = testRegistry();
const resolve = (name: string) => registry.keyOf(name);

const note = (id: string, keys: Partial<MatchupNote>): MatchupNote =>
  matchupNoteSchema.parse({ id, ...keys });

const notes = [
  note("vs-draven", { enemyAdc: "Draven" }),
  note("naut-vs-draven-thresh", {
    mySupport: "Nautilus",
    enemyAdc: "Draven",
    enemySupport: "Thresh",
  }),
  note("kaisa-naut-vs-draven-thresh", {
    myChampion: "Kai'Sa",
    mySupport: "Nautilus",
    enemyAdc: "Draven",
    enemySupport: "Thresh",
  }),
  note("vs-thresh", { enemySupport: "thresh" }),
  note("vs-leona", { enemySupport: "Leona" }),
  note("blank", {}),
];

describe("findMatchupNotes", () => {
  it("returns every applicable layer, most specific first", () => {
    const found = findMatchupNotes(
      notes,
      {
        myChampion: championKey("Kaisa"),
        mySupport: championKey("Nautilus"),
        enemyAdc: championKey("Draven"),
        enemySupport: championKey("Thresh"),
      },
      resolve,
    );

    expect(found.map((m) => m.note.id)).toEqual([
      "kaisa-naut-vs-draven-thresh",
      "naut-vs-draven-thresh",
      "vs-draven",
      "vs-thresh",
    ]);
    expect(found.map((m) => m.specificity)).toEqual([4, 3, 1, 1]);
  });

  it("skips notes that pin a different champion", () => {
    const found = findMatchupNotes(
      notes,
      {
        mySupport: championKey("Lulu"),
        enemyAdc: championKey("Draven"),
        enemySupport: championKey("Leona"),
      },
      resolve,
    );
    expect(found.map((m) => m.note.id)).toEqual(["vs-draven", "vs-leona"]);
  });

  it("never matches a note with every key empty", () => {
    expect(findMatchupNotes([note("blank", {})], {}, resolve)).toEqual([]);
  });
});
