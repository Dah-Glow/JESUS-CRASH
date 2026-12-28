import { register } from "./registry.js";
import { getState, patchState } from "../lib/bot-state.js";

const LABELS = {
  autotyping: "Auto-typing",
  autoread: "Auto-read",
  autostatus: "Auto-status",
  autostatusReact: "Auto-status reactions",
  privateMode: "Private mode",
};

function parseAction(args) {
  const action = String(args?.[0] || "status").toLowerCase();
  if (["on", "enable", "true"].includes(action)) return "on";
  if (["off", "disable", "false"].includes(action)) return "off";
  return "status";
}

function setFlag(ctx, key, action) {
  const next = patchState(ctx.entry.sessionKey, { automations: { [key]: action === "on" } });
  return Boolean(next.automations[key]);
}

function simpleToggle(ctx, key, hint = "") {
  const state = getState(ctx.entry.sessionKey);
  const action = parseAction(ctx.args);
  if (action === "status") {
    return ctx.reply(`⚙️ ${LABELS[key]} is *${state.automations[key] ? "ON" : "OFF"}*.${hint}`);
  }
  const value = setFlag(ctx, key, action);
  return ctx.reply(`✅ ${LABELS[key]} turned *${value ? "ON" : "OFF"}*.${hint}`);
}

register({
  pattern: "autotyping",
  category: "automation",
  desc: "Show the typing indicator while the bot prepares a reply",
  usage: ".autotyping on | off | status",
  permission: "sudo",
  run: (ctx) => simpleToggle(ctx, "autotyping"),
});

register({
  pattern: "autoread",
  category: "automation",
  desc: "Mark incoming messages as read automatically",
  usage: ".autoread on | off | status",
  permission: "sudo",
  run: (ctx) => simpleToggle(ctx, "autoread"),
});

register({
  pattern: "autostatus",
  category: "automation",
  desc: "View statuses automatically and optionally react to them",
  usage: ".autostatus on | off | react on | react off | status",
  permission: "sudo",
  run: async (ctx) => {
    const sub = String(ctx.args[0] || "").toLowerCase();
    if (sub === "react") {
      const action = parseAction(ctx.args.slice(1));
      const state = getState(ctx.entry.sessionKey);
      if (action === "status") {
        return ctx.reply(`⚙️ ${LABELS.autostatusReact} are *${state.automations.autostatusReact ? "ON" : "OFF"}*.`);
      }
      const value = setFlag(ctx, "autostatusReact", action);
      return ctx.reply(`✅ ${LABELS.autostatusReact} turned *${value ? "ON" : "OFF"}*.`);
    }
    return simpleToggle(ctx, "autostatus", " Reactions: *.autostatus react on*");
  },
});

register({
  alias: ["privatemode", "mode"],
  alias: ["privatemode"],
  category: "automation",
  desc: "Only answer the owner, sudo users and paired users",
  usage: ".private on | off | status",
  permission: "sudo",
  run: (ctx) => simpleToggle(ctx, "privateMode", " Manage access with *.pair*"),
});