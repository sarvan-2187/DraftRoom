import { duePostIds } from "./posts";
import { publishPost } from "./publish";

/** Publishes every APPROVED post whose time has come. Drafts are never touched. */
export async function publishDue() {
  const now = new Date();
  const due = await duePostIds(now);
  const results = [];
  for (const id of due) results.push({ id, ...(await publishPost(id, { dueBy: now })) });
  return { checked: now.toISOString(), due: due.length, results };
}
