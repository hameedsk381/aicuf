import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import SectionHeader from "@/components/shared/section-header"
import NewsletterSection from "@/components/home/newsletter-section"
import { ArrowRight } from "lucide-react"
import Image from "next/image"
import EventsPreview from "@/components/home/events-preview"
import { listUpcomingEvents } from "@/lib/content"

export const metadata = {
  title: "Programs & Initiatives",
  description:
    "Explore APTSAICUF programs including leadership training, social service, faith formation, and community development initiatives.",
  openGraph: {
    title: "Programs & Initiatives | APTSAICUF",
    description: "Explore leadership training, social service, faith formation programs by APTSAICUF.",
    url: "https://aptsaicuf.org/programs",
    type: "website",
  },
}

export const revalidate = 0

export default async function ProgramsPage() {
  const events = await listUpcomingEvents().catch((error: unknown) => {
    console.error("Could not load upcoming events", error)
    return undefined
  })

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1">
        <PageHeader
          title="Our Programs"
          description="Discover the various programs and initiatives we offer to empower students and create social change."
        />

        <section id="leadership" className="w-full site-section bg-white">
          <div className="site-container">
            <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12 items-center">
              <div>
                <SectionHeader
                  title="Leadership Training"
                  description="Developing the next generation of socially conscious leaders"
                  align="left"
                  subtitle="Core Program"
                />
                <div className="space-y-4 text-muted-foreground font-extralight">
                  <p>
                    Our leadership training programs equip students with the skills, knowledge, and values needed to
                    become effective agents of social change. Through workshops, seminars, and experiential learning,
                    participants develop critical thinking, social analysis, and organizational skills.
                  </p>
                  <p>Key components of our leadership training include:</p>
                  <ul className="grid gap-2 mt-4">
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Annual Leadership Camps: Intensive residential programs focusing on leadership development and
                        social analysis
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Campus Leadership Workshops: Regular sessions on specific leadership skills and social issues
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Peer Mentoring: Experienced student leaders mentoring new members
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
              <div className="relative">
                <Image
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-18%20at%204.58-o2eNrP3v7W6Se9JYGuWfNdpch3HQbg.jpeg"
                  alt="APTSAICUF Leadership Training"
                  width={600}
                  height={400}
                  className="h-auto w-full rounded-lg object-cover shadow-lg"
                />
              </div>
            </div>
          </div>
        </section>

        <section id="social-service" className="w-full site-section bg-blue-50">
          <div className="site-container">
            <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12 items-center">
              <div className="order-2 lg:order-1 relative">
                <Image
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-18%20at%204.58.1-laM6KEOcXevAzwId6tbkOQDE3y0KMn.jpeg"
                  alt="APTSAICUF Social Service"
                  width={600}
                  height={400}
                  className="h-auto w-full rounded-lg object-cover shadow-lg"
                />
              </div>
              <div className="order-1 lg:order-2">
                <SectionHeader
                  title="Social Service"
                  description="Serving marginalized communities through direct action"
                  align="left"
                  subtitle="Core Program"
                />
                <div className="space-y-4 text-muted-foreground font-extralight">
                  <p>
                    Our social service programs provide opportunities for students to engage directly with marginalized
                    communities, understand their challenges, and work together to address them. These experiences help
                    students develop empathy, solidarity, and a commitment to social justice.
                  </p>
                  <p>Our social service initiatives include:</p>
                  <ul className="grid gap-2 mt-4">
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-maroon mt-1" />
                      <span className="font-extralight">
                        Community Development Projects: Long-term partnerships with specific communities
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-maroon mt-1" />
                      <span className="font-extralight">
                        Rural Exposure Programs: Immersion experiences in rural villages
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-maroon mt-1" />
                      <span className="font-extralight">
                        Dalit Solidarity Initiatives: Programs focused on Dalit rights and dignity
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="faith-formation" className="w-full site-section bg-white">
          <div className="site-container">
            <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-12 items-center">
              <div>
                <SectionHeader
                  title="Faith Formation"
                  description="Deepening understanding of faith and its social dimensions"
                  align="left"
                  subtitle="Core Program"
                />
                <div className="space-y-4 text-muted-foreground font-extralight">
                  <p>
                    Our faith formation programs help students deepen their understanding of the Catholic faith and its
                    call to social justice. Through prayer, reflection, and theological discussions, participants
                    explore the connection between faith and action.
                  </p>
                  <p>Key elements of our faith formation include:</p>
                  <ul className="grid gap-2 mt-4">
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Spiritual Retreats: Opportunities for prayer, reflection, and spiritual renewal
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Bible Study Groups: Regular gatherings to study Scripture and its relevance to social issues
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ArrowRight className="h-4 w-4 text-primary mt-1" />
                      <span className="font-extralight">
                        Catholic Social Teaching Workshops: Exploring the Church&apos;s teachings on social justice
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
              <div className="relative">
                <Image
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-19-eN65t7FeFIU0KHZvHfMQcBg0iakwXI.jpeg"
                  alt="APTSAICUF Faith Formation"
                  width={600}
                  height={400}
                  className="h-auto w-full rounded-lg object-cover shadow-lg"
                />
              </div>
            </div>
          </div>
        </section>

        <EventsPreview events={events} title="Upcoming Program Events" subtitle="Get Involved" />

        <NewsletterSection />
      </main>
      <Footer />
    </div>
  )
}
