import { useMemo } from "react";

const SMALL_CAPS = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ғ", g: "ɢ", h: "ʜ", i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ",
  m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ", s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x",
  y: "ʏ", z: "ᴢ",
};

function toSmallCaps(text) {
  return String(text || "")
    .split("")
    .map((ch) => SMALL_CAPS[ch.toLowerCase()] || ch)
    .join("");
}

// Renders the menu exactly as the bot sends it in WhatsApp.
export default function MenuPreview({ config, commands }) {
  const text = useMemo(() => {
    const prefix = config.prefix || ".";
    const visible = (commands || []).filter((c) => c.enabled !== false && !(config.hiddenCommands || []).includes(c.name));
    const grouped = visible.reduce((acc, c) => {
      const key = (c.category || "general").toUpperCase();
      (acc[key] ||= []).push(c);
      return acc;
    }, {});

    let body = `╭───〔 *${config.botName || "JESUS-CRASH-V2 Bot"} MENU* 〕───⬣
│ 🤖 Bot de: *${config.ownerName || "Owner"}*
│ 💬 User: *Member*
│ ⏱️ Uptime: *0h 0m 0s*
│ ⏺️ Mode: *default*
│ 🛠️ RAM: *—MB / —MB*
│ 🔰 Prefix: *${prefix}*
╰──────────────⬣`;

    Object.keys(grouped)
      .sort()
      .forEach((key) => {
        body += `\n\n╔═══❖•ೋ 🌐 *${key} MENU* ೋ•❖═══╗`;
        grouped[key]
          .sort((a, b) => a.name.localeCompare(b.name))
          .forEach((c) => {
            body += `\n║ ➤ ${prefix}${toSmallCaps(c.name)}`;
          });
        body += `\n╚════════════════════╝`;
      });

    body += `\n\n${config.footer || "🔋 Powered by JESUS-CRASH-V2"}`;
    return body;
  }, [config, commands]);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b141a] p-3">
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <p className="text-[10.5px] uppercase tracking-wider text-white/30">Live preview · as members receive it</p>
      </div>
      <div className="rounded-xl bg-[#0d1f16] p-2.5">
        {config.imageUrl && (
          <div className="mb-2 overflow-hidden rounded-lg border border-white/10 bg-black/30">
            <img src={config.imageUrl} alt="" className="h-28 w-full object-cover" />
          </div>
        )}
        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words font-mono text-[10.5px] leading-[1.5] text-[#e9edef] scrollbar-thin">
          {text}
        </pre>
      </div>
    </div>
  );
}