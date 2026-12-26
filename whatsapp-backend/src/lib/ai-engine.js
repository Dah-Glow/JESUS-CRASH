import { getState, patchState } from "./bot-state.js";
import { logger } from "./logger.js";

const STYLES = {
  chill: "Relaxed, natural, friendly, and conversational.",
  funny: "Use quick clever humor when it fits; never force jokes.",
  thug: "Confident street-casual energy and light slang, without threats or hateful language.",
  lover: "Warm, affectionate, caring, and emotionally attentive; do not pretend to be a real romantic partner.",
  emotional: "Empathetic, patient, emotionally aware, and validating.",
  supportive: "Encouraging and sincere, without cheesy motivational speeches.",
  helpful: "Clear, practical, accurate, and solution-focused.",
  professional: "Polished, calm, respectful, and concise.",
  tutor: "Patiently explain ideas step by step with simple examples."
};
const MAX_HISTORY = 12, MAX_CHATS = 40, MAX_TEXT = 5000;

function detectLanguage(text) {
  const s = String(text).toLowerCase();
  if (/\b(mwen|ou|li|nou|yo|kijan|poukisa|eske|kisa|tanpri|mesi|sak pase|bonswa|bonjou|pa gen)\b/.test(s)) return "Haitian Creole";
  if (/\b(je|tu|vous|nous|pourquoi|comment|merci|salut|bonjour|bonsoir|est-ce)\b/.test(s)) return "French";
  if (/\b(hola|gracias|porque|como estas|buenos dias)\b/.test(s)) return "Spanish";
  return "the language used in the latest message";
}
function detectStyles(text) {
  const s = String(text).toLowerCase(), found = [];
  const add = (x) => { if (!found.includes(x)) found.push(x); };
  if (/\b(lol|lmao|😂|🤣|joke|funny|haha|😭)\b/.test(s)) add("funny");
  if (/\b(love|miss you|baby|babe|honey|cheri|chéri|my love|❤️|😘)\b/.test(s)) add("lover");
  if (/\b(sad|hurt|cry|grief|died|death|lonely|tris|lapenn|manke|mouri|soufri)\b/.test(s)) add("emotional");
  if (/\b(help|how do|how can|fix|explain|kijan|kisa|poukisa|ede m|tanpri|code|api|server|error)\b/.test(s)) add("helpful");
  if (/\b(motivate|give up|tired|discouraged|ankouraj|dekouraje)\b/.test(s)) add("supportive");
  if (/\b(bro|bruh|gang|cuh|ngl|frr|yo|fam|homie)\b/.test(s)) add("chill");
  return (found.length ? found : ["chill"]).slice(0, 3);
}
function historyOf(value) {
  return Array.isArray(value) ? value.filter(x => x && ["user","assistant"].includes(x.role) && typeof x.content === "string").slice(-MAX_HISTORY) : [];
}
function instructions(config, styles, language) {
  return [
    "You are the AI assistant inside a WhatsApp bot. Be natural, emotionally intelligent, direct, and useful.",
    "Blend these personality traits into one coherent voice; never announce the traits: " + styles.map(x => STYLES[x]).join(" "),
    "Match the latest message's language. When it is Haitian Creole, use natural Haitian Creole and casual English code-switching only when it fits.",
    "Understand typos, slang, shorthand, and incomplete messages without needless clarification. Keep replies concise unless detail is requested.",
    "Use slang naturally, never in every sentence. Be honest; never claim you performed an action you did not perform.",
    "Reply in " + language + ".",
    config.customInstruction ? "OWNER CUSTOM INSTRUCTIONS: " + config.customInstruction : "",
    config.ownerInstruction ? "OWNER PERSONALITY NOTES: " + config.ownerInstruction : ""
  ].filter(Boolean).join("\n");
}
async function openai(system, messages) {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY missing");
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { authorization: "Bearer " + process.env.OPENAI_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-6.3-astra", instructions: system, input: messages, max_output_tokens: Number(process.env.AI_MAX_OUTPUT_TOKENS || 500), store: false }),
    signal: AbortSignal.timeout(45000)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || "OpenAI HTTP " + r.status);
  const out = d.output_text || (d.output || []).flatMap(x => x.content || []).filter(x => x.type === "output_text").map(x => x.text).join("\n");
  if (!out?.trim()) throw new Error("OpenAI returned an empty response");
  return out.trim();
}
async function claude(system, messages) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY missing");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": process.env.ANTHROPIC_VERSION || "2026-10-21", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.CLAUDE_MODEL || "claude-opus-5-6", system, max_tokens: Number(process.env.AI_MAX_OUTPUT_TOKENS || 500), messages }),
    signal: AbortSignal.timeout(45000)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || "Claude HTTP " + r.status);
  const out = (d.content || []).filter(x => x.type === "text").map(x => x.text).join("\n");
  if (!out.trim()) throw new Error("Claude returned an empty response");
  return out.trim();
}
export function getAiConfig(key) {
  const s = getState(key), a = s.ai || {};
  return { enabled: !!a.enabled, groupEnabled: !!a.groupEnabled, style: a.style || "auto",
    customInstruction: a.customInstruction || "", ownerInstruction: a.ownerInstruction || "",
    memoryEnabled: a.memoryEnabled !== false, openaiConfigured: !!process.env.OPENAI_API_KEY,
    claudeConfigured: !!process.env.ANTHROPIC_API_KEY,
    dawinixConfigured: !!(process.env.DAWINIX_API_URL && process.env.DAWINIX_API_KEY) };
}
export function updateAiConfig(key, patch) {
  const s = getState(key); patchState(key, { ai: { ...(s.ai || {}), ...patch } }); return getAiConfig(key);
}
export function clearAiMemory(key, chatId) {
  const s = getState(key), memories = { ...(s.aiMemory || {}) };
  if (chatId) delete memories[chatId]; else for (const id of Object.keys(memories)) delete memories[id];
  patchState(key, { aiMemory: memories });
}
export async function generateAiReply({ sessionKey, chatId, text, pushname = "User" }) {
  const cfg = getAiConfig(sessionKey);
  if (!cfg.enabled || !String(text || "").trim()) return null;
  const s = getState(sessionKey), memories = { ...(s.aiMemory || {}) };
  const styles = cfg.style === "auto" ? detectStyles(text) : String(cfg.style).split(/[+,\s]+/).filter(x => STYLES[x]).slice(0,3);
  const selected = styles.length ? styles : ["chill"];
  const history = cfg.memoryEnabled ? historyOf(memories[chatId]) : [];
  const system = instructions(cfg, selected, detectLanguage(text));
  const messages = [...history, { role: "user", content: "Name: " + String(pushname).slice(0,80) + "\nMessage: " + String(text).slice(0,MAX_TEXT) }];
  const order = (process.env.AI_PROVIDER || "openai").toLowerCase() === "claude" ? [["claude",claude],["openai",openai]] : [["openai",openai],["claude",claude]];
  let answer = null, provider = "", lastError;
  for (const [name, call] of order) {
    if (name === "openai" && !cfg.openaiConfigured) continue;
    if (name === "claude" && !cfg.claudeConfigured) continue;
    try { answer = await call(system, messages); provider = name; break; }
    catch (e) { lastError = e; logger.warn("AI provider failed; trying fallback", { provider:name, error:e.message }); }
  }
  if (!answer) { logger.error("AI unavailable", { sessionKey, error:lastError?.message || "No provider configured" }); return null; }
  if (cfg.memoryEnabled) {
    memories[chatId] = [...history, {role:"user",content:String(text).slice(0,MAX_TEXT)}, {role:"assistant",content:answer}].slice(-MAX_HISTORY);
    const ids = Object.keys(memories); while (ids.length > MAX_CHATS) delete memories[ids.shift()];
    patchState(sessionKey, { aiMemory: memories });
  }
  logger.info("AI reply generated", { sessionKey, provider, styles:selected });
  return answer;
}
