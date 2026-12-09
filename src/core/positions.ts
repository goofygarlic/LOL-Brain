import { championKey } from "./champions";

/** The five lanes, in the order draft slots are laid out (slot 1 = top ... slot 5 = support). */
export const POSITIONS = ["top", "jungle", "mid", "bot", "support"] as const;

export type Position = (typeof POSITIONS)[number];

export const POSITION_LABELS: Record<Position, string> = {
  top: "Top",
  jungle: "Jungle",
  mid: "Mid",
  bot: "Bot",
  support: "Support",
};

/**
 * Where each champion is commonly played, for the role filter on the draft
 * board. A champion can sit in several lanes. This is a filter aid, not a
 * rule: you can still place any champion in any slot.
 */
// One long list per lane is easier to scan than one name per line.
// prettier-ignore
const CHAMPIONS_BY_POSITION: Record<Position, readonly string[]> = {
  top: [
    "Aatrox", "Akali", "Akshan", "Ambessa", "Aurora", "Camille", "Cho'Gath", "Darius",
    "Dr. Mundo", "Fiora", "Gangplank", "Garen", "Gnar", "Gragas", "Gwen", "Heimerdinger",
    "Illaoi", "Irelia", "Jax", "Jayce", "K'Sante", "Kayle", "Kennen", "Kled", "Locke",
    "Malphite", "Mordekaiser", "Nasus", "Olaf", "Ornn", "Pantheon", "Poppy", "Quinn",
    "Renekton", "Riven", "Rumble", "Sett", "Shen", "Singed", "Sion", "Skarner", "Tahm Kench",
    "Teemo", "Trundle", "Tryndamere", "Urgot", "Vayne", "Vladimir", "Volibear", "Warwick",
    "Wukong", "Yasuo", "Yone", "Yorick", "Zaahen", "Zac",
  ],
  jungle: [
    "Amumu", "Bel'Veth", "Brand", "Briar", "Diana", "Ekko", "Elise", "Evelynn", "Fiddlesticks",
    "Gragas", "Graves", "Hecarim", "Ivern", "Jarvan IV", "Jax", "Karthus", "Kayn", "Kha'Zix",
    "Kindred", "Lee Sin", "Lillia", "Maokai", "Master Yi", "Naafiri", "Nidalee", "Nocturne",
    "Nunu & Willump", "Olaf", "Poppy", "Qiyana", "Rammus", "Rek'Sai", "Rengar", "Sejuani",
    "Shaco", "Shyvana", "Skarner", "Sylas", "Talon", "Trundle", "Udyr", "Vi", "Viego",
    "Volibear", "Warwick", "Wukong", "Xin Zhao", "Zac", "Zyra",
  ],
  mid: [
    "Ahri", "Akali", "Akshan", "Anivia", "Annie", "Aurelion Sol", "Aurora", "Azir",
    "Cassiopeia", "Corki", "Diana", "Ekko", "Fizz", "Galio", "Heimerdinger", "Hwei", "Irelia",
    "Jayce", "Kassadin", "Katarina", "LeBlanc", "Lissandra", "Locke", "Lux", "Malzahar", "Mel",
    "Naafiri", "Neeko", "Orianna", "Qiyana", "Ryze", "Smolder", "Swain", "Sylas", "Syndra",
    "Taliyah", "Talon", "Twisted Fate", "Veigar", "Vel'Koz", "Vex", "Viktor", "Vladimir",
    "Xerath", "Yasuo", "Yone", "Zed", "Ziggs", "Zilean", "Zoe",
  ],
  bot: [
    "Aphelios", "Ashe", "Caitlyn", "Corki", "Draven", "Ezreal", "Jhin", "Jinx", "Kai'Sa",
    "Kalista", "Kog'Maw", "Lucian", "Miss Fortune", "Nilah", "Samira", "Seraphine", "Sivir",
    "Smolder", "Swain", "Tristana", "Twitch", "Varus", "Vayne", "Xayah", "Yunara", "Zeri",
    "Ziggs",
  ],
  support: [
    "Alistar", "Ashe", "Bard", "Blitzcrank", "Brand", "Braum", "Elise", "Heimerdinger", "Hwei",
    "Janna", "Karma", "Leona", "Lulu", "Lux", "Maokai", "Mel", "Milio", "Morgana", "Nami",
    "Nautilus", "Neeko", "Pantheon", "Poppy", "Pyke", "Rakan", "Rell", "Renata Glasc", "Senna",
    "Seraphine", "Sona", "Soraka", "Swain", "Tahm Kench", "Taric", "Thresh", "Vel'Koz",
    "Xerath", "Yuumi", "Zilean", "Zyra",
  ],
};

const positionsByChampion = new Map<string, Position[]>();
for (const position of POSITIONS) {
  for (const name of CHAMPIONS_BY_POSITION[position]) {
    const key = championKey(name);
    positionsByChampion.set(key, [...(positionsByChampion.get(key) ?? []), position]);
  }
}

/** The lanes a champion is commonly played in, or [] if it is not in the list (e.g. brand new). */
export function positionsOf(nameOrId: string): readonly Position[] {
  return positionsByChampion.get(championKey(nameOrId)) ?? [];
}
