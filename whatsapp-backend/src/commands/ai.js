import { register } from "./registry.js";
import { clearAiMemory, getAiConfig, updateAiConfig } from "../lib/ai-engine.js";
const STYLES = ["auto","chill","funny","thug","lover","emotional","supportive","helpful","professional","tutor"];
const usage = (ctx) => ctx.reply("🤖 *AI COMMANDS*\n.ai on/off\n.ai status\n.ai style auto\n.ai style lover+funny\n.ai group on/off\n.ai memory on/off/clear\n.ai instruction your custom instructions\n.ai reset");
register({ pattern:"ai", category:"AI", desc:"Configure multi-system AI with OpenAI and Claude fallback", permission:"owner",
  run: async (ctx) => {
    const [action="status", ...rest] = ctx.args, value = rest.join(" ").trim(), key = ctx.entry.sessionKey;
    const cfg = getAiConfig(key);
    if (action === "help") return usage(ctx);
    if (action === "on" || action === "off") {
      const next = updateAiConfig(key,{enabled:action==="on"});
      return ctx.reply("🤖 AI is now " + (next.enabled ? "ON" : "OFF") + ". Group replies stay off unless enabled separately.");
    }
    if (action === "status") return ctx.reply([
      "🤖 *AI STATUS*", "Enabled: " + (cfg.enabled?"ON":"OFF"), "Style: " + cfg.style,
      "Group replies: " + (cfg.groupEnabled?"ON":"OFF"), "Memory: " + (cfg.memoryEnabled?"ON":"OFF"),
      "OpenAI: " + (cfg.openaiConfigured?"configured":"missing key"), "Claude fallback: " + (cfg.claudeConfigured?"configured":"missing key"),
      "Dawinix: " + (cfg.dawinixConfigured?"credentials detected; adapter not connected yet":"ready to add later")
    ].join("\n"));
    if (action === "style") {
      if (!value) return ctx.reply("Styles: " + STYLES.join(", ") + "\nExample: .ai style lover+funny");
      const list = value.toLowerCase().split(/[+,\s]+/).filter(Boolean);
      if (list.length>3 || list.some(x=>!STYLES.includes(x))) return ctx.reply("Choose auto or up to 3 styles: " + STYLES.join(", "));
      const style = list.includes("auto") ? "auto" : list.join("+");
      updateAiConfig(key,{style}); return ctx.reply("✅ AI style set to " + style);
    }
    if (action === "group") {
      if (!["on","off"].includes(value.toLowerCase())) return ctx.reply("Usage: .ai group on/off");
      const on = value.toLowerCase()==="on"; updateAiConfig(key,{groupEnabled:on});
      return ctx.reply("Group AI " + (on?"enabled":"disabled") + ". When enabled, it only replies when mentioned.");
    }
    if (action === "memory") {
      const v=value.toLowerCase();
      if (v==="clear") { clearAiMemory(key); return ctx.reply("🧹 AI conversation memory cleared."); }
      if (!["on","off"].includes(v)) return ctx.reply("Usage: .ai memory on/off/clear");
      updateAiConfig(key,{memoryEnabled:v==="on"}); if(v==="off") clearAiMemory(key);
      return ctx.reply("AI memory " + v.toUpperCase());
    }
    if (action === "instruction") {
      if (!value) return ctx.reply("Usage: .ai instruction your custom behavior instructions");
      updateAiConfig(key,{customInstruction:value.slice(0,1500)});
      return ctx.reply("✅ Owner AI instructions saved.");
    }
    if (action === "reset") {
      clearAiMemory(key); updateAiConfig(key,{enabled:false,groupEnabled:false,style:"auto",customInstruction:"",ownerInstruction:"",memoryEnabled:true});
      return ctx.reply("♻️ AI reset. It is OFF by default.");
    }
    return usage(ctx);
  }
});
