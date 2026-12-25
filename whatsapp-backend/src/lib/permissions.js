// Who may do what. The owner is the number the session is linked to; sudo users
// are granted by the owner; group admins come from live group metadata. Every
// check runs on the backend — the dashboard only mirrors the result.

export const jidDigits = (jid) =>
  String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");

export function isOwner(entry, jid) {
  const phone = jidDigits(entry?.phone);
  const target = jidDigits(jid);
  return Boolean(phone && target && phone === target);
}

export function isSudo(state, jid) {
  const target = jidDigits(jid);
  if (!target) return false;
  return (state?.sudo || []).some((value) => jidDigits(value) === target);
}

export function isStaff(entry, state, jid) {
  return isOwner(entry, jid) || isSudo(state, jid);
}

export function isAllowed(entry, state, jid) {
  const target = jidDigits(jid);
  if (!target) return false;
  return (state?.allowed || []).some((value) => jidDigits(value) === target);
}

export async function isGroupAdmin(sock, groupJid, jid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const target = jidDigits(jid);
    const participant = meta.participants.find((p) => jidDigits(p.id) === target);
    return Boolean(participant?.admin);
  } catch {
    return false;
  }
}

export async function botIsGroupAdmin(sock, groupJid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const me = jidDigits(sock.user?.id);
    const participant = meta.participants.find((p) => jidDigits(p.id) === me);
    return Boolean(participant?.admin);
  } catch {
    return false;
  }
}

// Owner or sudo, or an admin of the group the command was sent in.
export async function canModerate(ctx) {
  if (ctx.isStaff) return true;
  if (!ctx.isGroup) return false;
  return isGroupAdmin(ctx.sock, ctx.from, ctx.sender);
}

export function mentionsOrQuoted(ctx) {
  const context = ctx.quotedContext;
  const mentioned = context?.mentionedJid || [];
  const targets = [...mentioned];
  if (context?.participant && context.stanzaId) targets.push(context.participant);
  return [...new Set(targets.map((jid) => String(jid)).filter(Boolean))];
}