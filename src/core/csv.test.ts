import { joinList, parseCsv, splitList, toCsv } from "./csv";

describe("csv", () => {
  it("round-trips commas, quotes and newlines", () => {
    const rows = [["Kai'Sa", 'Says "hi", then\nleaves', ""]];
    const text = toCsv(["a", "b", "c"], rows);
    expect(parseCsv(text)).toEqual([["a", "b", "c"], ...rows]);
  });

  it("handles LF and CRLF line endings and a byte-order mark", () => {
    expect(parseCsv("﻿a,b\r\n1,2\n3,4")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  it("splits and joins list cells", () => {
    expect(splitList(" Doran's Blade |Health Potion| ")).toEqual([
      "Doran's Blade",
      "Health Potion",
    ]);
    expect(joinList(["A", "B"])).toBe("A | B");
  });
});
