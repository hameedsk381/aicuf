import { notFound } from "next/navigation"
import Link from "next/link"
import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import { getPublishedNews } from "@/lib/content"

export const dynamic = "force-dynamic"

export default async function NewsArticle({ params }: { params: { slug: string } }) {
  const article = await getPublishedNews(params.slug)
  if (!article) notFound()
  return (
    <>
      <Header />
      <main id="main-content" className="site-container max-w-3xl py-12">
        <Link href="/news" className="underline">All news</Link>
        <h1 className="mt-5 text-3xl font-semibold text-maroon">{article.title}</h1>
        <p className="mt-2 text-muted-foreground"><time dateTime={article.date}>{article.date}</time> {article.author}</p>
        <p className="mt-6 text-lg">{article.summary}</p>
        {article.body && <p className="mt-5 whitespace-pre-wrap">{article.body}</p>}
      </main>
      <Footer />
    </>
  )
}
