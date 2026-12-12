import { getDb } from "./store";
import { publishPost } from "./publish";

/** Publishes every APPROVED post whose time has come. Drafts are never touched. */
export async function publishDue() {
  const now = Date.now();
  const due = (await getDb()).posts
    .filter((p) => p.status === "approved" && p.scheduledAt && +new Date(p.scheduledAt) <= now)
    .sort((a, b) => +new Date(a.scheduledAt!) - +new Date(b.scheduledAt!));
  const results = [];
  for (const p of due) results.push({ id: p.id, ...(await publishPost(p.id)) });
  return { checked: new Date(now).toISOString(), due: due.length, results };
}
