import { damageFirst } from "./tags";

describe("damageFirst", () => {
  it("moves the damage tag to the front and keeps the rest in order", () => {
    expect(damageFirst(["assassin", "burst", "ap"])).toEqual(["ap", "assassin", "burst"]);
    expect(damageFirst(new Set(["tank", "hybrid", "melee"]))).toEqual(["hybrid", "tank", "melee"]);
  });

  it("leaves tags without a damage type unchanged", () => {
    expect(damageFirst(["poke", "shielding"])).toEqual(["poke", "shielding"]);
    expect(damageFirst([])).toEqual([]);
  });
});
