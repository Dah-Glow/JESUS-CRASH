// Who may do what. The owner is the number the session is linked to; sudo users
// are granted by the owner; group admins come from live group metadata. Every
// check runs on the backend — the dashboard only mirrors the result.

export const jidDigits = (jid) =>
  String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");

export function normalizeIdentityJid(jid) {
  const raw = String(jid || "").trim();
  if (!raw) return "";
  const [userPart, suffix = ""] = raw.split("@");
  const user = userPart.split(":")[0];
  return suffix ? `${user}@${suffix.toLowerCase()}` : user;
}

export async function resolveIdentity(sock, ...jids) {
  const candidates = new Set();
  for (const jid of jids) {
    const normalized = normalizeIdentityJid(jid);
    if (!normalized) continue;
    candidates.add(normalized);

    const mapping = sock?.signalRepository?.lidMapping;
    if (!mapping) continue;
    try {
      if (normalized.endsWith("@lid")) {
        const pn = await mapping.getPNForLID(normalized);
        if (pn) candidates.add(normalizeIdentityJid(pn));
      } else if (normalized.endsWith("@s.whatsapp.net")) {
        const lid = await mapping.getLIDForPN(normalized, { useUSync: false });
        if (lid) candidates.add(normalizeIdentityJid(lid));
      }
    } catch {
      // One unavailable mapping must not remove the original identity candidate.
    }
  }
  return [...candidates];
}

export function identityMatches(entry, sock, candidates, targetJids) {
  const ownerIds = [entry?.phone, sock?.user?.id, sock?.user?.lid, ...(targetJids || [])];
  const ownerDigits = new Set(ownerIds.map(jidDigits).filter(Boolean));
  return [...candidates].some((candidate) => ownerDigits.has(jidDigits(candidate)));
}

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
  if (context?.participantAlt && context.stanzaId) targets.push(context.participantAlt);
  return [...new Set(targets.map((jid) => String(jid)).filter(Boolean))];
}