// Ideas, swipe file and metrics: ordered lists the UI saves whole. Items keep whatever shape the UI gives them.
import { db, defaultClientId } from "./db";

export type ListName = "ideas" | "swipe" | "metrics";

export async function getList(name: ListName): Promise<{ items: unknown[] }> {
  const q = await db();
  const rows = await q.query<{ data: string }>(
    "select data from list_item where client_id = $1 and list = $2 order by position",
    [await defaultClientId(q), name],
  );
  return { items: rows.map((r) => JSON.parse(r.data)) };
}

/** Replaces the whole list in one transaction: on any error the old list stays. */
export async function replaceList(name: ListName, items: unknown[]): Promise<void> {
  const q = await db();
  const client = await defaultClientId(q);
  await q.tx(async (t) => {
    await t.query("delete from list_item where client_id = $1 and list = $2", [client, name]);
    for (const [i, item] of items.entries()) {
      await t.query("insert into list_item (client_id, list, position, data) values ($1, $2, $3, $4)", [client, name, i, JSON.stringify(item)]);
    }
  });
}
