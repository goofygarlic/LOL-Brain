import { isCompTag } from "../tags";
import { type ComparisonOp, type Condition, SIDES, SLOTS, type Side, type Slot } from "./ast";
import { ConditionError } from "./errors";
import { type Token, type TokenKind, tokenize } from "./lexer";

/**
 * Grammar (lowest to highest precedence):
 *
 *   condition := or
 *   or        := and ("or" and)*
 *   and       := unary ("and" unary)*
 *   unary     := "not" unary | primary
 *   primary   := "(" condition ")"
 *              | "always"
 *              | side "." "count" "(" tag ")" op number
 *              | side "." "has" "(" champion ")"
 *              | slot ("==" | "!=") champion
 *              | slot ["not"] "in" "(" champion ("," champion)* ")"
 *
 * Keywords are case-insensitive. Champion names may be bare (Kai'Sa) or quoted ("Miss Fortune").
 */
export function parseCondition(source: string): Condition {
  return new Parser(tokenize(source)).parse();
}

class Parser {
  #pos = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Condition {
    if (this.#peek().kind === "eof") throw new ConditionError("Condition is empty", 0);
    const condition = this.#or();
    const next = this.#peek();
    if (next.kind !== "eof") throw new ConditionError(`Unexpected "${next.text}"`, next.offset);
    return condition;
  }

  #or(): Condition {
    let left = this.#and();
    while (this.#matchKeyword("or")) left = { type: "or", left, right: this.#and() };
    return left;
  }

  #and(): Condition {
    let left = this.#unary();
    while (this.#matchKeyword("and")) left = { type: "and", left, right: this.#unary() };
    return left;
  }

  #unary(): Condition {
    if (this.#matchKeyword("not")) return { type: "not", operand: this.#unary() };
    return this.#primary();
  }

  #primary(): Condition {
    if (this.#match("lparen")) {
      const inner = this.#or();
      this.#expect("rparen", 'Expected ")"');
      return inner;
    }

    const head = this.#expect("name", "Expected a condition such as enemy.count(ranged) >= 3");
    const word = head.text.toLowerCase();

    if (word === "always") return { type: "always" };
    if (isSide(word)) return this.#teamQuery(word);
    if (isSlot(word)) return this.#slotTest(word);

    throw new ConditionError(
      `Unknown name "${head.text}". Start with always, enemy, ally, ${SLOTS.join(", ")}`,
      head.offset,
    );
  }

  #teamQuery(side: Side): Condition {
    this.#expect("dot", `Expected "." after ${side}`);
    const method = this.#expect("name", "Expected count or has");
    this.#expect("lparen", `Expected "(" after ${method.text}`);

    switch (method.text.toLowerCase()) {
      case "count": {
        const tagToken = this.#expect("name", "Expected a tag");
        const tag = tagToken.text.toLowerCase();
        if (!isCompTag(tag))
          throw new ConditionError(`Unknown tag "${tagToken.text}"`, tagToken.offset);
        this.#expect("rparen", 'Expected ")"');
        const op = this.#expect("op", "Expected a comparison such as >= 3").text as ComparisonOp;
        const value = Number(this.#expect("number", "Expected a number").text);
        return { type: "count", side, tag, op, value };
      }
      case "has": {
        const champion = this.#championName();
        this.#expect("rparen", 'Expected ")"');
        return { type: "has", side, champion };
      }
      default:
        throw new ConditionError(
          `Unknown method "${method.text}". Use count or has`,
          method.offset,
        );
    }
  }

  #slotTest(slot: Slot): Condition {
    const op = this.#peek();
    if (op.kind === "op" && (op.text === "==" || op.text === "!=")) {
      this.#pos++;
      return { type: "slot", slot, champions: [this.#championName()], negate: op.text === "!=" };
    }

    const negate = this.#matchKeyword("not");
    if (!this.#matchKeyword("in")) {
      throw new ConditionError(`Expected ==, != or in after ${slot}`, this.#peek().offset);
    }
    this.#expect("lparen", 'Expected "(" after in');
    const champions = [this.#championName()];
    while (this.#match("comma")) champions.push(this.#championName());
    this.#expect("rparen", 'Expected ")"');
    return { type: "slot", slot, champions, negate };
  }

  #championName(): string {
    const token = this.#peek();
    if (token.kind === "name" || token.kind === "string") {
      this.#pos++;
      return token.text;
    }
    throw new ConditionError("Expected a champion name", token.offset);
  }

  #peek(): Token {
    // The token list always ends with "eof", and the parser never moves past it.
    return this.tokens[Math.min(this.#pos, this.tokens.length - 1)] as Token;
  }

  #match(kind: TokenKind): boolean {
    if (this.#peek().kind !== kind) return false;
    this.#pos++;
    return true;
  }

  #matchKeyword(keyword: string): boolean {
    const token = this.#peek();
    if (token.kind !== "name" || token.text.toLowerCase() !== keyword) return false;
    this.#pos++;
    return true;
  }

  #expect(kind: TokenKind, message: string): Token {
    const token = this.#peek();
    if (token.kind !== kind) throw new ConditionError(message, token.offset);
    this.#pos++;
    return token;
  }
}

const isSide = (word: string): word is Side => (SIDES as readonly string[]).includes(word);
const isSlot = (word: string): word is Slot => (SLOTS as readonly string[]).includes(word);
