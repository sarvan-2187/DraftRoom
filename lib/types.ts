export type Status = "draft" | "approved" | "publishing" | "published" | "failed";

export interface Post {
  id: string;
  text: string;
  status: Status;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  urn?: string;
  url?: string;
  error?: string;
}

export interface Db { posts: Post[] }

export const MAX_CHARS = 3000;

/** LinkedIn counts characters, not UTF-16 units; styled Unicode letters are 2 units each. */
export const len = (t: string) => [...t].length;

export interface Voice { samples: string[]; profile: string }

/** Install-wide settings, one database row per key. */
export interface Settings { aiProvider?: string; tourDone?: boolean }

/** Unfilled template/placeholder text must never reach LinkedIn. */
export const hasPlaceholder = (t: string) => /\{\{[^}]*\}\}|\[(?:add|draft|todo|insert)\b[^\]]*\]/i.test(t);

export interface Idea { id: string; text: string; angle?: string; pillar?: string; suggestedDate?: string; status: "new" | "used" | "dismissed"; createdAt: string }
export interface SwipeItem { id: string; title: string; kind: "post" | "template"; text: string; createdAt: string }
export interface MetricRow {
  id: string; postId?: string; date: string; url?: string; text?: string;
  impressions: number; reactions: number; comments: number; shares: number; source: "app" | "import" | "manual";
}
/** What the composer opens with. */
export interface Seed { text?: string; idea?: string; when?: string }
