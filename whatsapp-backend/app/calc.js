// A tiny recursive-descent calculator. No eval, no Function constructor:
// only numbers, arithmetic, parentheses and a small set of named functions.

const FUNCTIONS = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
};

const MAX_LENGTH = 200;
const MAX_POWER = 64;

function tokenize(input) {
  const tokens = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index];
    if (char === " " || char === "\t") {
      index += 1;
      continue;
    }
    if (/[0-9.]/.test(char)) {
      let number = "";
      while (index < input.length && /[0-9.]/.test(input[index])) {
        number += input[index];
        index += 1;
      }
      if ((number.match(/\./g) || []).length > 1) throw new Error("That number is not valid.");
      tokens.push({ type: "number", value: Number(number) });
      continue;
    }
    if (/[a-zA-Z]/.test(char)) {
      let word = "";
      while (index < input.length && /[a-zA-Z]/.test(input[index])) {
        word += input[index];
        index += 1;
      }
      const key = word.toLowerCase();
      if (!FUNCTIONS[key]) throw new Error(`Unknown function "${word}".`);
      tokens.push({ type: "function", value: key });
      continue;
    }
    if ("+-*/%^()".includes(char)) {
      tokens.push({ type: "operator", value: char });
      index += 1;
      continue;
    }
    if (char === ",") {
      tokens.push({ type: "comma", value: "," });
      index += 1;
      continue;
    }
    throw new Error(`Unexpected character "${char}".`);
  }
  return tokens;
}

export function safeCalculate(raw) {
  const input = String(raw || "").trim();
  if (!input) throw new Error("Send a sum, for example 12 * (3 + 4).");
  if (input.length > MAX_LENGTH) throw new Error("That expression is too long.");

  const tokens = tokenize(input);
  if (!tokens.length) throw new Error("Send a sum, for example 12 * (3 + 4).");

  let position = 0;
  const peek = () => tokens[position];
  const eat = (value) => {
    const token = tokens[position];
    if (!token || token.value !== value) throw new Error("That expression is not valid.");
    position += 1;
    return token;
  };

  function parseExpression() {
    let value = parseTerm();
    while (peek() && (peek().value === "+" || peek().value === "-")) {
      const operator = tokens[position].value;
      position += 1;
      const right = parseTerm();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  function parseTerm() {
    let value = parsePower();
    while (peek() && ["*", "/", "%"].includes(peek().value)) {
      const operator = tokens[position].value;
      position += 1;
      const right = parsePower();
      if ((operator === "/" || operator === "%") && right === 0) throw new Error("Cannot divide by zero.");
      value = operator === "*" ? value * right : operator === "/" ? value / right : value % right;
    }
    return value;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() && peek().value === "^") {
      position += 1;
      const exponent = parsePower();
      if (Math.abs(exponent) > MAX_POWER) throw new Error("That exponent is too large.");
      return base ** exponent;
    }
    return base;
  }

  function parseUnary() {
    if (peek() && (peek().value === "-" || peek().value === "+")) {
      const operator = tokens[position].value;
      position += 1;
      const value = parseUnary();
      return operator === "-" ? -value : value;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const token = peek();
    if (!token) throw new Error("That expression ends too early.");
    if (token.type === "number") {
      position += 1;
      return token.value;
    }
    if (token.type === "function") {
      position += 1;
      eat("(");
      const argument = parseExpression();
      eat(")");
      return FUNCTIONS[token.value](argument);
    }
    if (token.value === "(") {
      position += 1;
      const value = parseExpression();
      eat(")");
      return value;
    }
    throw new Error("That expression is not valid.");
  }

  const result = parseExpression();
  if (position !== tokens.length) throw new Error("That expression is not valid.");
  if (!Number.isFinite(result)) throw new Error("That result is not a finite number.");
  return result;
}