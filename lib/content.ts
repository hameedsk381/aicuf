import { and, asc, desc, eq } from "drizzle-orm"
import { db } from "./db"
import { siteContent } from "./db/schema"

export function listPublishedContent(kind: "event" | "news") {
  return db.select().from(siteContent)
    .where(and(eq(siteContent.kind, kind), eq(siteContent.status, "published")))
    .orderBy(kind === "event" ? asc(siteContent.date) : desc(siteContent.date), asc(siteContent.id))
}

export async function getPublishedNews(slug: string) {
  const [article] = await db.select().from(siteContent).where(and(
    eq(siteContent.slug, slug), eq(siteContent.kind, "news"), eq(siteContent.status, "published"),
  )).limit(1)
  return article
}
