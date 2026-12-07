import { ConditionError } from "./errors";

export type TokenKind =
  | "name" // enemy, count, Kai'Sa, heavy_cc
  | "string" // "Miss Fortune"
  | "number" // 3
  | "op" // >= > <= < == !=
  | "lparen"
  | "rparen"
  | "comma"
  | "dot"
  | "eof";

export interface Token {
  kind: TokenKind;
  text: string;
  offset: number;
}

const COMPARISON_OPS = [">=", "<=", "==", "!=", ">", "<"] as const;
const PUNCTUATION: Record<string, TokenKind> = {
  "(": "lparen",
  ")": "rparen",
  ",": "comma",
  ".": "dot",
};

const isNameStart = (ch: string) => /[A-Za-z_]/.test(ch);
// Apostrophes are allowed inside names so Kai'Sa and Cho'Gath can be typed bare.
const isNamePart = (ch: string) => /[A-Za-z0-9_']/.test(ch);
const isDigit = (ch: string) => /[0-9]/.test(ch);

/** Splits a condition string into tokens. Throws ConditionError on bad input. */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source.charAt(i);

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    const op = COMPARISON_OPS.find((candidate) => source.startsWith(candidate, i));
    if (op) {
      tokens.push({ kind: "op", text: op, offset: i });
      i += op.length;
      continue;
    }

    const punctuation = PUNCTUATION[ch];
    if (punctuation) {
      tokens.push({ kind: punctuation, text: ch, offset: i });
      i++;
      continue;
    }

    if (isDigit(ch)) {
      const start = i;
      while (i < source.length && isDigit(source.charAt(i))) i++;
      tokens.push({ kind: "number", text: source.slice(start, i), offset: start });
      continue;
    }

    if (isNameStart(ch)) {
      const start = i;
      while (i < source.length && isNamePart(source.charAt(i))) i++;
      tokens.push({ kind: "name", text: source.slice(start, i), offset: start });
      continue;
    }

    if (ch === '"') {
      const start = i;
      const end = source.indexOf('"', i + 1);
      if (end === -1) throw new ConditionError("Missing closing quote", start);
      tokens.push({ kind: "string", text: source.slice(i + 1, end), offset: start });
      i = end + 1;
      continue;
    }

    throw new ConditionError(`Unexpected character "${ch}"`, i);
  }

  tokens.push({ kind: "eof", text: "", offset: source.length });
  return tokens;
}
