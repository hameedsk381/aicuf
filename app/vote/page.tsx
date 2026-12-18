export const metadata = {
  title: "Cast Vote",
  description: "Authenticate with your device passkey and cast your vote.",
}

import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import CastVoteForm from "@/components/voter/cast-vote-form"
import { describeElectionWindow, getCurrentElection, votingIsOpen } from "@/lib/election"

export const dynamic = "force-dynamic"

export default async function VotePage() {
  const election = await getCurrentElection()
  const schedule = describeElectionWindow(election?.votingStartAt, election?.votingEndAt)
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <PageHeader title="Cast Your Vote" description="Enter your voter ID or roll ID and sign in with your passkey to open the ballot (email verification is optional)." bgClass="bg-blue-50" />
      <main id="main-content" tabIndex={-1} className="site-container flex-1 py-6 sm:py-9 lg:py-12">
        <div className="max-w-xl mx-auto border border-primary/10 bg-white site-card-padding shadow-sm">
          {schedule && <p className="mb-4 text-sm text-muted-foreground">Voting window · {schedule}</p>}
          {votingIsOpen(election) ? <CastVoteForm /> : <p>Voting is currently closed.</p>}
        </div>
      </main>
      <Footer />
    </div>
  )
}

