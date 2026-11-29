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
