import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import NominationForm from "@/components/nomination/nomination-form"
import { getCurrentElection } from "@/lib/election"

export const metadata = {
  title: "Leadership Nomination - APTSAICUF",
  description: "Submit your nomination for AP-TG State AICUF Leadership positions.",
}

export const dynamic = 'force-dynamic'

export default async function NominationPage() {
  const election = await getCurrentElection()
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1">
        <PageHeader
          title="AP-TG State AICUF Leadership Nomination"
          description={election?.status === "draft" ? `Submit your nomination for ${election.name}` : "Nominations are closed."}
        />

        <section className="w-full site-section bg-white">
          <div className="site-container max-w-4xl mx-auto">
            {election?.status === "draft" && <NominationForm />}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
