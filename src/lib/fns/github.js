import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { logActivity } from "@/lib/server/account.server";

const OWNER = "Dah-Glow";
const REPO = "JESUS-CRASH";
const API = "https://api.github.com";

function requireAdmin(context) {
  if (context.user?.role !== "admin") {
    throw Object.assign(new Error("Administrator access required"), { status: 403 });
  }
}

async function tokenFor(context) {
  try {
    const { accessToken } = await context.getBase44().asServiceRole.connectors.getConnection("github");
    return accessToken || null;
  } catch {
    return null;
  }
}

async function gh(token, path, init = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "jesus-crash-v2",
      ...(init.headers || {}),
    },
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.json())?.message || "";
    } catch {
      detail = "";
    }
    throw Object.assign(new Error(`GitHub ${response.status}${detail ? `: ${detail}` : ""}`), {
      status: response.status,
    });
  }
  return response.status === 204 ? null : response.json();
}

const cleanPath = (value) => value.replace(/^\/+/, "").replace(/\\/g, "/");

export const githubStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const token = await tokenFor(context);
    if (!token) return { connected: false, repo: null, commits: [] };

    const repo = await gh(token, `/repos/${OWNER}/${REPO}`);
    let commits = [];
    try {
      commits = await gh(token, `/repos/${OWNER}/${REPO}/commits?per_page=8`);
    } catch (error) {
      if (error.status !== 409 && error.status !== 404) throw error;
    }

    return {
      connected: true,
      repo: {
        full_name: repo.full_name,
        default_branch: repo.default_branch,
        private: Boolean(repo.private),
        html_url: repo.html_url,
      },
      commits: commits.map((commit) => ({
        sha: commit.sha.slice(0, 7),
        message: (commit.commit?.message || "").split("\n")[0],
        date: commit.commit?.author?.date || null,
        author: commit.commit?.author?.name || null,
      })),
    };
  });

export const githubCommitFiles = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      message: z.string().trim().min(3).max(200),
      branch: z.string().trim().max(80).optional(),
      files: z
        .array(
          z.object({
            path: z
              .string()
              .trim()
              .min(1)
              .max(240)
              .regex(/^[\w./-]+$/, "Use letters, numbers, dots, dashes and slashes only"),
            content: z.string().max(400000),
          })
        )
        .min(1)
        .max(20),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const token = await tokenFor(context);
    if (!token) {
      throw Object.assign(new Error("Connect your GitHub account in the editor first."), { status: 400 });
    }

    const repo = await gh(token, `/repos/${OWNER}/${REPO}`);
    const branch = data.branch || repo.default_branch || "main";

    let headSha = null;
    try {
      const ref = await gh(token, `/repos/${OWNER}/${REPO}/git/ref/heads/${branch}`);
      headSha = ref.object.sha;
    } catch (error) {
      if (error.status !== 404) throw error;
    }

    let baseTree = null;
    if (headSha) {
      const head = await gh(token, `/repos/${OWNER}/${REPO}/git/commits/${headSha}`);
      baseTree = head.tree.sha;
    }

    const tree = [];
    for (const file of data.files) {
      const blob = await gh(token, `/repos/${OWNER}/${REPO}/git/blobs`, {
        method: "POST",
        body: JSON.stringify({ content: file.content, encoding: "utf-8" }),
      });
      tree.push({ path: cleanPath(file.path), mode: "100644", type: "blob", sha: blob.sha });
    }

    const newTree = await gh(token, `/repos/${OWNER}/${REPO}/git/trees`, {
      method: "POST",
      body: JSON.stringify(baseTree ? { base_tree: baseTree, tree } : { tree }),
    });

    const commit = await gh(token, `/repos/${OWNER}/${REPO}/git/commits`, {
      method: "POST",
      body: JSON.stringify({
        message: data.message,
        tree: newTree.sha,
        parents: headSha ? [headSha] : [],
      }),
    });

    if (headSha) {
      await gh(token, `/repos/${OWNER}/${REPO}/git/refs/heads/${branch}`, {
        method: "PATCH",
        body: JSON.stringify({ sha: commit.sha, force: false }),
      });
    } else {
      await gh(token, `/repos/${OWNER}/${REPO}/git/refs`, {
        method: "POST",
        body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
      });
    }

    const svc = context.getBase44().asServiceRole;
    await logActivity(svc, {
      userId: context.user.id,
      action: "admin.github_push",
      description: `${data.files.length} file(s) pushed to ${OWNER}/${REPO}@${branch}: ${data.message}`,
      category: "admin",
      actor: context.user.email,
    });

    return {
      ok: true,
      sha: commit.sha,
      short: commit.sha.slice(0, 7),
      branch,
      url: `https://github.com/${OWNER}/${REPO}/commit/${commit.sha}`,
      files: data.files.length,
    };
  });