"use client"

import { useState, useEffect } from "react"
import { useForm, FormProvider } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { registrationSchema, type RegistrationFields as FormValues } from "@/lib/registration-schema"
import { Button } from "@/components/ui/button"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import StepOne from "./step-one"
import StepTwo from "./step-two"
import StepThree from "./step-three"
import StepFour from "./step-four"
import SuccessMessage from "./success-message"
import PasskeyPrompt from "./passkey-prompt"
import { useFormPersistence, getSavedFormData } from "@/hooks/use-form-persistence"
import { FORM_CONSTANTS } from "@/lib/constants"

export default function RegistrationForm() {
  const reduceMotion = useReducedMotion()
  const [currentStep, setCurrentStep] = useState(1)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [showRestorePrompt, setShowRestorePrompt] = useState(false)
  const [showPasskeyPrompt, setShowPasskeyPrompt] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState<string>("")
  const [passkeyRegistered, setPasskeyRegistered] = useState(false)

  const methods = useForm<FormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      applicationType: "membership",
      skills: [],
      declaration: false,
    },
    mode: "onChange",
  })

  const { handleSubmit, watch, trigger, reset } = methods
  const applicationType = watch("applicationType")
  const draft = { ...watch(), password: undefined, confirmPassword: undefined }

  const totalSteps = applicationType === "leadership" ? 4 : 3

  useEffect(() => {
    const savedData = getSavedFormData<FormValues>(FORM_CONSTANTS.STORAGE_KEYS.REGISTRATION_DRAFT)
    if (savedData && !isSubmitted) {
      setShowRestorePrompt(true)
    }
  }, [isSubmitted])

  const { clearSavedData } = useFormPersistence(
    FORM_CONSTANTS.STORAGE_KEYS.REGISTRATION_DRAFT,
    draft,
    !isSubmitted
  )

  const restoreDraft = () => {
    const savedData = getSavedFormData<FormValues>(FORM_CONSTANTS.STORAGE_KEYS.REGISTRATION_DRAFT)
    if (savedData) {
      reset({ ...savedData, password: "", confirmPassword: "" })
      setShowRestorePrompt(false)
    }
  }

  const discardDraft = () => {
    clearSavedData()
    setShowRestorePrompt(false)
  }

  const goToNextStep = async () => {
    let fieldsToValidate: (keyof FormValues)[] = []

    switch (currentStep) {
      case 1:
        fieldsToValidate = [
          "applicationType",
          "name",
          "gender",
          "registrationNo",
          "course",
          "age",
          "mobileNo",
          "whatsappNo",
          "emailId",
          "password",
          "confirmPassword",
          "religion",
          "address",
        ]
        break
      case 2:
        fieldsToValidate = [] // Skills are optional
        break
      case 3:
        if (applicationType === "leadership") {
          fieldsToValidate = ["justSocietyDefinition", "communicationExample", "aicufVision"]
        } else {
          fieldsToValidate = ["declaration"]
        }
        break
      case 4:
        fieldsToValidate = ["leadershipPosition", "declaration"]
        break
    }

    const isValid = await trigger(fieldsToValidate, { shouldFocus: true })

    if (isValid) {
      if (currentStep < totalSteps) {
        setCurrentStep((prev) => prev + 1)
      }
    }
  }

  const goToPreviousStep = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1)
    }
  }

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to submit registration")
      }

      console.log("Registration successful:", result)
      clearSavedData()

      setRegisteredEmail(data.emailId.toLowerCase())
      setShowPasskeyPrompt(true)
    } catch (error) {
      console.error("Registration error:", error)
      setSubmitError(error instanceof Error ? error.message : "Failed to submit registration. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const variants = {
    hidden: { opacity: 0, y: 8 },
    visible: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
  }

  // Show passkey prompt after successful registration
  if (showPasskeyPrompt) {
    return (
      <PasskeyPrompt
        email={registeredEmail}
        onComplete={(success) => {
          setPasskeyRegistered(success);
          setIsSubmitted(true);
        }}
      />
    );
  }

  // Show final success message
  if (isSubmitted) {
    return <SuccessMessage passkeyRegistered={passkeyRegistered} />
  }

  return (
    <FormProvider {...methods}>
      {showRestorePrompt && (
        <div className="mb-6 p-4 bg-blue-50 border border-primary/20 rounded">
          <p className="text-sm text-primary mb-3">
            We found a saved draft of your registration. Would you like to continue where you left off?
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              onClick={restoreDraft}
              className="rounded-none bg-primary hover:bg-primary/90 text-white text-sm"
            >
              Restore Draft
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={discardDraft}
              className="rounded-none border-primary text-primary text-sm"
            >
              Start Fresh
            </Button>
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-8">
          <h2 className="text-2xl font-light text-maroon">
            Application for {applicationType === "membership" ? "Membership" : "Leadership"}
          </h2>
          <div className="flex items-center gap-2">
            {Array.from({ length: totalSteps }).map((_, index) => (
              <div
                key={index}
                className={`h-2 w-8 rounded-full ${currentStep >= index + 1 ? "bg-maroon" : "bg-gray-200"}`}
              />
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={variants}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
          >
            {currentStep === 1 && <StepOne />}
            {currentStep === 2 && <StepTwo />}
            {currentStep === 3 && (applicationType === "leadership" ? <StepThree /> : <StepFour />)}
            {currentStep === 4 && <StepFour />}
          </motion.div>
        </AnimatePresence>

        <p className="sr-only" role="status">Step {currentStep} of {totalSteps}</p>
        {submitError && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
            <p className="text-sm" role="alert">{submitError}</p>
          </div>
        )}

        <div className="flex justify-between mt-8">
          {currentStep > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={goToPreviousStep}
              disabled={isSubmitting}
              className="rounded-none border-primary hover:bg-blue-50 text-primary"
            >
              Previous
            </Button>
          )}

          {currentStep < totalSteps ? (
            <Button
              type="button"
              onClick={goToNextStep}
              disabled={isSubmitting}
              className="ml-auto rounded-none bg-maroon hover:bg-maroon/90 text-white"
            >
              Next
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={isSubmitting}
              className="ml-auto rounded-none bg-maroon hover:bg-maroon/90 text-white"
            >
              {isSubmitting ? "Submitting..." : "Submit Application"}
            </Button>
          )}
        </div>
      </form>
    </FormProvider>
  )
}
