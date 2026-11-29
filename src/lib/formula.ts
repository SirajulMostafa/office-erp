// Safe expression evaluator for user-defined custom columns.
//
// A custom column formula is a small string that can reference other columns
// by name with `{{col}}` placeholders — e.g.
//   {{baseSalary}} * 12           -> annual salary (currency)
//   {{fullName}} ({{department}}) -> "Jane Doe (Engineering)" (string)
//   {{estimateHours}} - {{actualHours}} -> variance (number)
//   {{billable}} ? "B" : "NB"      -> ternary on a bool
//
// We do NOT use `eval`/`new Function`. Instead we substitute placeholders
// with literal values, then evaluate a tiny arithmetic/string/ternary
// expression with a hand-written tokenizer + Pratt parser. The grammar
// supports:
//   number  string  boolean  null
//   +  -  *  /  %            (arithmetic — number operands)
//   ==  !=  >  >=  <  <=      (comparison)
//   &&  ||  !                (boolean logic)
//   ? :                      (ternary)
//   ( … )                    (parenthesised sub-expression)
//   “…”                      (string literal, supports escapes)
//   toNumber(x)  toStr(x)  now()  year(d)  month(d)  day(d)
//
// Anything outside this grammar throws a `FormulaError` whose `.message` is
// safe to surface to the user in the customizer.

export class FormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormulaError";
  }
}

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

type Tok =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "bool"; v: boolean }
  | { t: "null" }
  | { t: "ident"; v: string }
  | { t: "op"; v: string }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "comma" }
  | { t: "tern" }
  | { t: "colon" };

const TWO_CHAR_OPS = new Set(["==", "!=", ">=", "<=", "&&", "||"]);
const ONE_CHAR_OPS = new Set(["+", "-", "*", "/", "%", ">", "<", "!"]);

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") { i++; continue; }
    if (ch === "(") { toks.push({ t: "lp" }); i++; continue; }
    if (ch === ")") { toks.push({ t: "rp" }); i++; continue; }
    if (ch === ",") { toks.push({ t: "comma" }); i++; continue; }
    if (ch === "?") { toks.push({ t: "tern" }); i++; continue; }
    if (ch === ":") { toks.push({ t: "colon" }); i++; continue; }
    // string literal — double or single quotes
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let out = "";
      while (i < n && src[i] !== quote) {
        const c = src[i];
        if (c === "\\" && i + 1 < n) {
          const next = src[i + 1];
          if (next === "n") out += "\n";
          else if (next === "t") out += "\t";
          else if (next === "r") out += "\r";
          else out += next;
          i += 2;
          continue;
        }
        out += c;
        i++;
      }
      if (i >= n) throw new FormulaError(`Unterminated string starting near pos ${i}`);
      i++; // consume closing quote
      toks.push({ t: "str", v: out });
      continue;
    }
    // number literal
    if (ch >= "0" && ch <= "9") {
      let num = "";
      while (i < n && ((src[i] >= "0" && src[i] <= "9") || src[i] === ".")) {
        num += src[i];
        i++;
      }
      toks.push({ t: "num", v: Number(num) });
      continue;
    }
    // two-char operator
    if (i + 1 < n) {
      const two = src.slice(i, i + 2);
      if (TWO_CHAR_OPS.has(two)) { toks.push({ t: "op", v: two }); i += 2; continue; }
    }
    if (ONE_CHAR_OPS.has(ch)) { toks.push({ t: "op", v: ch }); i++; continue; }
    // identifier (function name or boolean/null literal)
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < n && /[A-Za-z0-9_]/.test(src[i])) { id += src[i]; i++; }
      if (id === "true") toks.push({ t: "bool", v: true });
      else if (id === "false") toks.push({ t: "bool", v: false });
      else if (id === "null") toks.push({ t: "null" });
      else toks.push({ t: "ident", v: id });
      continue;
    }
    throw new FormulaError(`Unexpected character '${ch}' at pos ${i}`);
  }
  return toks;
}

// ---------------------------------------------------------------------------
// Parser — Pratt-style, minimal precedence table.
// ---------------------------------------------------------------------------

type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "null" }
  | { k: "ident"; name: string }
  | { k: "call"; name: string; args: Node[] }
  | { k: "unary"; op: string; operand: Node }
  | { k: "binary"; op: string; left: Node; right: Node }
  | { k: "tern"; cond: Node; then: Node; else: Node };

const PREC: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "==": 3, "!=": 3,
  ">": 4, ">=": 4, "<": 4, "<=": 4,
  "+": 5, "-": 5,
  "*": 6, "/": 6, "%": 6,
};

class Parser {
  private toks: Tok[];
  private pos = 0;
  constructor(toks: Tok[]) { this.toks = toks; }

  private peek(): Tok | undefined { return this.toks[this.pos]; }
  private next(): Tok | undefined { return this.toks[this.pos++]; }
  private expect(t: Tok["t"]): Tok {
    const tok = this.next();
    if (!tok || tok.t !== t) throw new FormulaError(`Expected ${t}, got ${tok ? tok.t : "end"}`);
    return tok;
  }

  parse(): Node {
    const node = this.parseExpr(0);
    if (this.pos < this.toks.length) {
      const extra = this.toks[this.pos];
      throw new FormulaError(`Unexpected trailing token '${JSON.stringify(extra)}'`);
    }
    return node;
  }

  private parseExpr(minPrec: number): Node {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (!tok || tok.t !== "op") break;
      const op = tok.v;
      const prec = PREC[op];
      if (prec === undefined || prec < minPrec) break;
      this.next();
      const right = this.parseExpr(prec + 1);
      left = { k: "binary", op, left, right };
    }
    // ternary binds looser than everything, and only at the top level (minPrec
    // === 0). Sub-expressions called as operator operands (minPrec > 0) do NOT
    // consume the `?` — that way `a && b ? c : d` parses as `(a && b) ? c : d`
    // rather than `a && (b ? c : d)`.
    if (minPrec === 0 && this.peek()?.t === "tern") {
      this.next();
      const then = this.parseExpr(0);
      this.expect("colon");
      const els = this.parseExpr(0);
      left = { k: "tern", cond: left, then, els };
    }
    return left;
  }

  private parseUnary(): Node {
    const tok = this.peek();
    if (tok && tok.t === "op" && (tok.v === "!" || tok.v === "-")) {
      this.next();
      return { k: "unary", op: tok.v, operand: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Node {
    const tok = this.next();
    if (!tok) throw new FormulaError("Unexpected end of expression");
    switch (tok.t) {
      case "num": return { k: "num", v: tok.v };
      case "str": return { k: "str", v: tok.v };
      case "bool": return { k: "bool", v: tok.v };
      case "null": return { k: "null" };
      case "ident": {
        // function call: ident followed by '('
        if (this.peek()?.t === "lp") {
          this.next(); // consume lp
          const args: Node[] = [];
          if (this.peek()?.t !== "rp") {
            args.push(this.parseExpr(0));
            while (this.peek()?.t === "comma") {
              this.next();
              args.push(this.parseExpr(0));
            }
          }
          this.expect("rp");
          return { k: "call", name: tok.v, args };
        }
        return { k: "ident", name: tok.v };
      }
      case "lp": {
        const inner = this.parseExpr(0);
        this.expect("rp");
        return inner;
      }
      default:
        throw new FormulaError(`Unexpected token '${JSON.stringify(tok)}'`);
    }
  }
}

// ---------------------------------------------------------------------------
// Evaluator — runs an AST against a row, with a fixed function table.
// ---------------------------------------------------------------------------

const ALLOWED_FUNCS: Record<string, (args: any[]) => any> = {
  toNumber: (a) => {
    if (a[0] === null || a[0] === undefined || a[0] === "") return 0;
    const n = Number(a[0]);
    return isNaN(n) ? 0 : n;
  },
  toStr: (a) => (a[0] === null || a[0] === undefined ? "" : String(a[0])),
  upper: (a) => (a[0] === null || a[0] === undefined ? "" : String(a[0]).toUpperCase()),
  lower: (a) => (a[0] === null || a[0] === undefined ? "" : String(a[0]).toLowerCase()),
  now: () => new Date().toISOString().slice(0, 10),
  year: (a) => {
    if (a[0] === null || a[0] === undefined) return 0;
    const d = new Date(a[0]);
    return isNaN(d.getTime()) ? 0 : d.getUTCFullYear();
  },
  month: (a) => {
    if (a[0] === null || a[0] === undefined) return 0;
    const d = new Date(a[0]);
    return isNaN(d.getTime()) ? 0 : d.getUTCMonth() + 1;
  },
  day: (a) => {
    if (a[0] === null || a[0] === undefined) return 0;
    const d = new Date(a[0]);
    return isNaN(d.getTime()) ? 0 : d.getUTCDate();
  },
  abs: (a) => Math.abs(Number(a[0]) || 0),
  round: (a) => Math.round(Number(a[0]) || 0),
  floor: (a) => Math.floor(Number(a[0]) || 0),
  ceil: (a) => Math.ceil(Number(a[0]) || 0),
  contains: (a) => String(a[0] ?? "").includes(String(a[1] ?? "")),
  startsWith: (a) => String(a[0] ?? "").startsWith(String(a[1] ?? "")),
  endsWith: (a) => String(a[0] ?? "").endsWith(String(a[1] ?? "")),
  // Variadic — concatenates all args as strings.
  concat: (a) => a.map((v) => (v === null || v === undefined ? "" : String(v))).join(""),
  // Variadic — joins args with a space (handy for building labels).
  join: (a) => a.filter((v) => v !== null && v !== undefined && v !== "").map(String).join(" "),
};

function evaluate(node: Node, row: Record<string, unknown>): any {
  switch (node.k) {
    case "num": return node.v;
    case "str": return node.v;
    case "bool": return node.v;
    case "null": return null;
    case "ident": return row[node.name] ?? null;
    case "call": {
      const fn = ALLOWED_FUNCS[node.name];
      if (!fn) throw new FormulaError(`Unknown function '${node.name}'`);
      const args = node.args.map((a) => evaluate(a, row));
      return fn(args);
    }
    case "unary": {
      const v = evaluate(node.operand, row);
      if (node.op === "!") return !truthy(v);
      if (node.op === "-") return -(Number(v) || 0);
      return v;
    }
    case "binary": {
      const l = evaluate(node.left, row);
      const r = evaluate(node.right, row);
      switch (node.op) {
        case "+":
          if (typeof l === "string" || typeof r === "string") return String(l ?? "") + String(r ?? "");
          return (Number(l) || 0) + (Number(r) || 0);
        case "-": return (Number(l) || 0) - (Number(r) || 0);
        case "*": return (Number(l) || 0) * (Number(r) || 0);
        case "/":
          if (!Number(r)) return 0;
          return (Number(l) || 0) / Number(r);
        case "%":
          if (!Number(r)) return 0;
          return (Number(l) || 0) % Number(r);
        case "==": return looseEq(l, r);
        case "!=": return !looseEq(l, r);
        case ">":  return (Number(l) || 0) > (Number(r) || 0);
        case ">=": return (Number(l) || 0) >= (Number(r) || 0);
        case "<":  return (Number(l) || 0) < (Number(r) || 0);
        case "<=": return (Number(l) || 0) <= (Number(r) || 0);
        case "&&": return truthy(l) && truthy(r);
        case "||": return truthy(l) || truthy(r);
      }
      return null;
    }
    case "tern":
      return truthy(evaluate(node.cond, row)) ? evaluate(node.then, row) : evaluate(node.els, row);
  }
}

function truthy(v: any): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "" || v === "false" || v === "FALSE") return false;
  return true;
}
function looseEq(l: any, r: any): boolean {
  if (l === r) return true;
  if ((l === null || l === undefined) && (r === null || r === undefined)) return true;
  if (typeof l === "number" || typeof r === "number") return Number(l) === Number(r);
  return String(l) === String(r);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Evaluate a formula for a single row. Substitutes `{{col}}` placeholders
 * with the row's column values, then runs the resulting expression through
 * the safe evaluator. Throws `FormulaError` on any malformed input.
 */
export function evalFormula(formula: string, row: Record<string, unknown>): any {
  if (!formula || !formula.trim()) return null;
  // Substitute {{col}} with a literal — we just emit the value directly so
  // the parser sees it. Numbers/booleans/strings/null come through fine.
  const substituted = formula.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_, name) => {
    const v = row[name];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return String(v);
    if (typeof v === "boolean") return v ? "true" : "false";
    // string — escape and quote
    const escaped = String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return `"${escaped}"`;
  });
  try {
    const toks = tokenize(substituted);
    const ast = new Parser(toks).parse();
    return evaluate(ast, row);
  } catch (e) {
    if (e instanceof FormulaError) throw e;
    throw new FormulaError((e as Error).message ?? "Invalid formula");
  }
}

/**
 * Quick validity check used by the customizer UI to validate user input
 * without crashing. Returns `{ ok: true }` or `{ ok: false, error: string }`.
 */
export function validateFormula(formula: string, sampleRow: Record<string, unknown>): { ok: true } | { ok: false; error: string } {
  try {
    evalFormula(formula, sampleRow);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof FormulaError ? e.message : "Invalid formula" };
  }
}

/**
 * Returns the list of `{{col}}` column references found in a formula. Useful
 * for surfacing "this custom column depends on: baseSalary" hints to the user.
 */
export function formulaRefs(formula: string): string[] {
  const out = new Set<string>();
  const re = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(formula)) !== null) out.add(m[1]);
  return Array.from(out);
}
