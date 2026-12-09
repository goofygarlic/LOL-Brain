import { ChampionRegistry, type StaticChampion, type StaticItem } from "./champions";
import { POSITIONS } from "./positions";
import type { ItemLookup } from "./proBuilds";
import type { ProGame } from "./proGames";
import type { ManualTag } from "./tags";

/** A small, fixed champion list for unit tests, so tests never hit the network. */
export const TEST_CHAMPIONS: StaticChampion[] = [
  { id: "Kaisa", name: "Kai'Sa", attackRange: 525, image: "Kaisa.png" },
  { id: "Caitlyn", name: "Caitlyn", attackRange: 650, image: "Caitlyn.png" },
  { id: "Draven", name: "Draven", attackRange: 550, image: "Draven.png" },
  { id: "MissFortune", name: "Miss Fortune", attackRange: 550, image: "MissFortune.png" },
  { id: "Ezreal", name: "Ezreal", attackRange: 550, image: "Ezreal.png" },
  { id: "Lulu", name: "Lulu", attackRange: 550, image: "Lulu.png" },
  { id: "Karma", name: "Karma", attackRange: 525, image: "Karma.png" },
  { id: "Nautilus", name: "Nautilus", attackRange: 175, image: "Nautilus.png" },
  { id: "Thresh", name: "Thresh", attackRange: 450, image: "Thresh.png" },
  { id: "Leona", name: "Leona", attackRange: 125, image: "Leona.png" },
  { id: "Malphite", name: "Malphite", attackRange: 125, image: "Malphite.png" },
  { id: "Zed", name: "Zed", attackRange: 125, image: "Zed.png" },
  { id: "Xerath", name: "Xerath", attackRange: 525, image: "Xerath.png" },
  { id: "Soraka", name: "Soraka", attackRange: 550, image: "Soraka.png" },
];

export const TEST_TAGS: { champion: string; tags: ManualTag[] }[] = [
  { champion: "Malphite", tags: ["tank", "engage", "heavy_cc", "ap"] },
  { champion: "Nautilus", tags: ["tank", "engage", "heavy_cc", "ap"] },
  { champion: "Leona", tags: ["tank", "engage", "heavy_cc", "ap"] },
  { champion: "Zed", tags: ["assassin", "burst", "ad"] },
  { champion: "Xerath", tags: ["poke", "burst", "ap"] },
  { champion: "Karma", tags: ["poke", "shielding", "ap"] },
  { champion: "Kai'Sa", tags: ["hybrid"] },
  { champion: "Caitlyn", tags: ["ad"] },
  { champion: "Soraka", tags: ["healing", "ap"] },
];

export function testRegistry(): ChampionRegistry {
  return new ChampionRegistry(TEST_CHAMPIONS, TEST_TAGS);
}

const item = (id: string, name: string, gold: number, tags: string[], into: string[] = []) => ({
  id,
  name,
  image: `${id}.png`,
  gold,
  tags,
  into,
});

/** A handful of real items with real prices, tags and build paths, trimmed for tests. */
export const TEST_ITEMS: StaticItem[] = [
  item("3031", "Infinity Edge", 3450, ["CriticalStrike", "Damage"]),
  item("6672", "Kraken Slayer", 3100, ["AttackSpeed", "Damage", "OnHit"]),
  item("3036", "Lord Dominik's Regards", 3100, ["ArmorPenetration", "Damage"]),
  item("3115", "Nashor's Tooth", 2900, ["AttackSpeed", "SpellDamage"]),
  item("3026", "Guardian Angel", 3200, ["Armor", "Damage"]),
  item("3006", "Berserker's Greaves", 1100, ["AttackSpeed", "Boots"]),
  item("1001", "Boots", 300, ["Boots"], ["3006"]),
  item("1038", "B. F. Sword", 1300, ["Damage"], ["3031"]),
  item("1055", "Doran's Blade", 450, ["Damage", "Lane"]),
  item("2003", "Health Potion", 50, ["Consumable"]),
  item("1083", "Cull", 450, ["Damage", "LifeSteal", "Lane"]),
];

export function testFindItem(name: string): StaticItem | undefined {
  return TEST_ITEMS.find((i) => i.name.toLowerCase() === name.toLowerCase());
}

export const testItems: ItemLookup = {
  byName: testFindItem,
  byId: (id) => TEST_ITEMS.find((i) => i.id === id),
};

/** Five champions per side, in lane order: top, jungle, mid, bot, support. */
export function testProGame(
  id: string,
  {
    blue,
    red,
    blueWon = true,
    items = {},
  }: {
    blue: [string, string, string, string, string];
    red: [string, string, string, string, string];
    blueWon?: boolean;
    /** Final items by champion name. */
    items?: Record<string, string[]>;
  },
): ProGame {
  const team = (name: string, champions: readonly string[], won: boolean) => ({
    name,
    won,
    players: POSITIONS.map((position, i) => {
      const champion = champions[i] ?? "";
      return { name: `${name} ${position}`, position, champion, items: items[champion] ?? [] };
    }),
  });
  return {
    id,
    event: "Test Worlds",
    patch: "26.20",
    playedAt: "2026-10-20T08:00:00.000Z",
    statsPage: "",
    timelinePage: "",
    blue: team("Blue Team", blue, blueWon),
    red: team("Red Team", red, !blueWon),
  };
}
