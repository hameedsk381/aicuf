import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import NominationForm from "@/components/nomination/nomination-form"
import { describeElectionWindow, getCurrentElection, nominationsAreOpen } from "@/lib/election"

export const metadata = {
  title: "Leadership Nomination - APTSAICUF",
  description: "Submit your nomination for AP-TG State AICUF Leadership positions.",
}

export const dynamic = 'force-dynamic'

export default async function NominationPage() {
  const election = await getCurrentElection()
  const open = nominationsAreOpen(election)
  const nominationWindow = describeElectionWindow(election?.nominationsStartAt, election?.nominationsEndAt)
  const votingWindow = describeElectionWindow(election?.votingStartAt, election?.votingEndAt)
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1">
        <PageHeader
          title="AP-TG State AICUF Leadership Nomination"
          description={election?.name ?? "Leadership nominations"}
        />

        <section className="w-full site-section bg-white">
          <div className="site-container max-w-4xl mx-auto">
            {(nominationWindow || votingWindow) && (
              <div className="mb-6 space-y-3 rounded border border-primary/20 bg-blue-50 p-6 text-sm text-primary">
                {nominationWindow && <p><strong>Nomination window</strong> · {nominationWindow}</p>}
                {votingWindow && <p><strong>Online voting</strong> · {votingWindow}</p>}
              </div>
            )}
            {open ? <NominationForm /> : <p className="text-center text-muted-foreground">Nominations are currently closed.</p>}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
