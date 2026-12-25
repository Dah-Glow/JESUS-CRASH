import { register } from "./registry.js";

// Safe arithmetic evaluator — tokenised and parsed, never eval'd.
function calculate(expression) {
  const tokens = String(expression)
    .replace(/\s+/g, "")
    .match(/(\d+\.?\d*|[+\-*/%^()])/g);
  if (!tokens || tokens.join("") !== String(expression).replace(/\s+/g, "")) {
    throw new Error("Invalid expression");
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseExpression() {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = next();
      const rhs = parseTerm();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  }

  function parseTerm() {
    let value = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = next();
      const rhs = parsePower();
      if (op === "*") value *= rhs;
      else if (op === "/") {
        if (rhs === 0) throw new Error("Division by zero");
        value /= rhs;
      } else value %= rhs;
    }
    return value;
  }

  function parsePower() {
    let value = parseUnary();
    while (peek() === "^") {
      next();
      value = Math.pow(value, parseUnary());
    }
    return value;
  }

  function parseUnary() {
    if (peek() === "-") {
      next();
      return -parseUnary();
    }
    if (peek() === "+") {
      next();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const token = next();
    if (token === "(") {
      const value = parseExpression();
      if (next() !== ")") throw new Error("Missing closing bracket");
      return value;
    }
    const num = Number(token);
    if (!Number.isFinite(num)) throw new Error("Invalid number");
    return num;
  }

  const result = parseExpression();
  if (pos !== tokens.length) throw new Error("Unexpected token");
  if (!Number.isFinite(result)) throw new Error("Result is not a number");
  return result;
}

register({
  pattern: "calc",
  category: "tools",
  desc: "Safely calculate mathematical expressions",
  run: (ctx) => {
    const expression = ctx.args.join(" ");
    if (!expression) return ctx.reply(`🧮 Usage: ${ctx.prefix}calc 2 + 2 * (3 - 1)`);
    try {
      const result = calculate(expression);
      return ctx.reply(`🧮 *${expression}*\n= *${result}*`);
    } catch (error) {
      return ctx.reply(`❌ ${error.message}`);
    }
  },
});

register({
  pattern: "weather",
  category: "tools",
  desc: "Retrieve actual weather information",
  run: async (ctx) => {
    const city = ctx.args.join(" ").trim();
    if (!city) return ctx.reply(`🌤️ Usage: ${ctx.prefix}weather Paris`);
    try {
      const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, {
        headers: { "user-agent": "curl/8.0" },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) throw new Error("Weather service unavailable");
      const data = await res.json();
      const current = data.current_condition?.[0];
      const area = data.nearest_area?.[0];
      if (!current) throw new Error("No weather data for that place");
      return ctx.reply(
        `🌍 *${area?.areaName?.[0]?.value || city}*\n\n` +
          `🌡️ Temp: *${current.temp_C}°C* (feels ${current.FeelsLikeC}°C)\n` +
          `☁️ ${current.weatherDesc?.[0]?.value || "—"}\n` +
          `💧 Humidity: *${current.humidity}%*\n` +
          `🌬️ Wind: *${current.windspeedKmph} km/h*`,
      );
    } catch (error) {
      return ctx.reply(`❌ Could not fetch weather: ${error.message}`);
    }
  },
});

register({
  pattern: "translate",
  category: "tools",
  desc: "Translate text",
  run: async (ctx) => {
    const lang = ctx.args[0];
    const text = ctx.args.slice(1).join(" ");
    if (!lang || !text) return ctx.reply(`🌐 Usage: ${ctx.prefix}translate es Hello there`);
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) throw new Error("Translation service unavailable");
      const data = await res.json();
      const translated = (data?.[0] || []).map((part) => part?.[0]).filter(Boolean).join("");
      return ctx.reply(`🌐 *${lang}*\n\n${translated || "No translation returned."}`);
    } catch (error) {
      return ctx.reply(`❌ ${error.message}`);
    }
  },
});

register({
  pattern: "define",
  category: "tools",
  desc: "Define a word",
  run: async (ctx) => {
    const word = ctx.args[0];
    if (!word) return ctx.reply(`📖 Usage: ${ctx.prefix}define serendipity`);
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) throw new Error(`No definition found for "${word}"`);
      const data = await res.json();
      const entry = data?.[0];
      const meaning = entry?.meanings?.[0];
      const definition = meaning?.definitions?.[0]?.definition;
      return ctx.reply(
        `📖 *${entry?.word || word}*\n` +
          `${entry?.phonetic ? `${entry.phonetic}\n` : ""}\n` +
          `*${meaning?.partOfSpeech || "definition"}*: ${definition || "—"}`,
      );
    } catch (error) {
      return ctx.reply(`❌ ${error.message}`);
    }
  },
});

register({
  pattern: "poll",
  category: "tools",
  desc: "Create WhatsApp polls",
  run: async (ctx) => {
    const raw = ctx.args.join(" ");
    const [question, optionsPart] = raw.split("|").map((part) => (part || "").trim());
    const options = (optionsPart || "").split(",").map((o) => o.trim()).filter(Boolean);
    if (!question || options.length < 2) {
      return ctx.reply(`📊 Usage: ${ctx.prefix}poll Best day? | Monday, Friday, Sunday`);
    }
    await ctx.sock.sendMessage(ctx.from, {
      poll: { name: question, values: options.slice(0, 12), selectableCount: 1 },
    });
    return null;
  },
});