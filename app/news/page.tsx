import { siteConfig } from "@/lib/config"
import { listPublishedContent } from "@/lib/content"
import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import SectionHeader from "@/components/shared/section-header"
import NewsletterSection from "@/components/home/newsletter-section"
import Image from "next/image"
import Link from "next/link"
import { Calendar, User } from "lucide-react"

export const metadata = {
  title: "News & Updates",
  description: "Latest news, updates, and announcements from APTSAICUF. Stay informed about our activities and initiatives.",
  openGraph: {
    title: "News & Updates | APTSAICUF",
    description: "Latest news, updates, and announcements from APTSAICUF.",
    url: new URL("/news", siteConfig.url).href,
    type: "website",
  },
}

export const dynamic = "force-dynamic"

export default async function NewsPage() {
  const newsArticles = await listPublishedContent("news")

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1" id="main-content" role="main">
        <PageHeader
          title="News & Updates"
          description="Stay informed about our latest activities, initiatives, and impact in the community."
        />

        <section className="w-full site-section bg-white">
          <div className="site-container">
            <SectionHeader
              title="Latest News"
              description="Recent updates from APTSAICUF"
              subtitle="Stay Connected"
            />

            {newsArticles.length === 0 && <p>No news has been published yet.</p>}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {newsArticles.map((article) => {
                const articleDate = new Date(article.date + "T00:00:00")
                const formattedDate = articleDate.toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })

                return (
                  <article
                    key={article.id}
                    className="group relative overflow-hidden rounded-lg border border-primary/10 transition-all hover:border-primary/30 hover:shadow-lg"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden">
                      <Image
                        src={article.image || "/carousel-image-1.jpeg"}
                        alt={article.title}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute top-4 left-4">
                        <span className="inline-block px-3 py-1 text-xs font-semibold text-white bg-maroon rounded-full">
                          {article.category}
                        </span>
                      </div>
                    </div>

                    <div className="site-card-padding">
                      <div className="flex items-center gap-4 text-xs text-muted-foreground mb-3">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <time dateTime={article.date}>{formattedDate}</time>
                        </div>
                        <div className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          <span>{article.author}</span>
                        </div>
                      </div>

                      <h3 className="text-xl font-light text-maroon mb-2 line-clamp-2 group-hover:text-primary transition-colors">
                        {article.title}
                      </h3>

                      <p className="text-muted-foreground font-extralight line-clamp-3 mb-4">
                        {article.summary}
                      </p>

                      <Link
                        href={`/news/${article.slug}`}
                        className="text-sm text-primary hover:text-primary/80 font-light transition-colors"
                      >
                        Read more →
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        <NewsletterSection />
      </main>
      <Footer />
    </div>
  )
}
