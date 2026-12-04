export const metadata = {
  title: "Voter Registration",
  description: "Register as a voter by providing your details and creating a passkey.",
}

import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import VoterRegistrationForm from "@/components/voter/voter-registration-form"

export default function VoterRegistrationPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <PageHeader
        title="Voter Registration"
        description="Fill in your details and create a passkey to receive your voter ID."
        bgClass="bg-blue-50"
      />
      <main id="main-content" tabIndex={-1} className="site-container flex-1 py-6 sm:py-9 lg:py-12">
        <div className="max-w-xl mx-auto border border-primary/10 bg-white site-card-padding shadow-sm">
          <VoterRegistrationForm />
        </div>
      </main>
      <Footer />
    </div>
  )
}
