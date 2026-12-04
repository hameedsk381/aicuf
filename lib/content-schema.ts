import { z } from "zod"

const imagePath = z.string().trim().max(1000).refine((image) => {
  if (!image || /^\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i.test(image)) return true
  try {
    const url = new URL(image)
    return url.origin === "https://hebbkx1anhila5yf.public.blob.vercel-storage.com" &&
      !url.username && !url.password
  } catch {
    return false
  }
}, "Use a local image path or a URL from the site's image host")

export const contentSchema = z.object({
  kind: z.enum(["event", "news"]),
  slug: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(2000),
  body: z.string().trim().max(20000),
  date: z.iso.date(),
  category: z.string().trim().min(1).max(100),
  location: z.string().trim().max(200),
  fee: z.string().trim().max(100),
  deadline: z.string().trim().max(100),
  author: z.string().trim().max(150),
  image: imagePath,
  status: z.enum(["draft", "published"]),
}).refine((item) => item.kind !== "event" || item.location.length > 0, {
  path: ["location"], message: "Enter the event location",
})

export type ContentFields = z.infer<typeof contentSchema>
