export const metadata = {
  title: "Cast Vote",
  description: "Authenticate with your device passkey and cast your vote.",
}

import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import CastVoteForm from "@/components/voter/cast-vote-form"

export default function VotePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <PageHeader title="Cast Your Vote" description="Enter your Voter ID, authenticate with your device, and submit your choice." bgClass="bg-blue-50" />
      <main id="main-content" tabIndex={-1} className="site-container flex-1 py-6 sm:py-9 lg:py-12">
        <div className="max-w-xl mx-auto border border-primary/10 bg-white site-card-padding shadow-sm">
          <CastVoteForm />
        </div>
      </main>
      <Footer />
    </div>
  )
}

