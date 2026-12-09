import { ChampionRegistry, type StaticChampion } from "./champions";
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
