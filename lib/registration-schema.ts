import { z } from "zod"
import { FORM_CONSTANTS } from "./constants"

// Define the form schema
export const registrationSchema = z.object({
  applicationType: z.enum(["membership", "leadership"], {
    message: "Please select an application type",
  }),

  name: z.string().trim().max(255).min(FORM_CONSTANTS.VALIDATION.MIN_NAME_LENGTH, {
    message: `Name must be at least ${FORM_CONSTANTS.VALIDATION.MIN_NAME_LENGTH} characters`
  }),
  gender: z.string().trim().max(20).min(1, { message: "Please select your gender" }),
  registrationNo: z.string().trim().max(100).min(1, { message: "Registration number is required" }),
  course: z.string().trim().max(255).min(1, { message: "Course is required" }),
  age: z.string().trim().max(2).min(1, { message: "Age is required" }).refine((val) => {
    const num = parseInt(val)
    return /^\d+$/.test(val) && num >= FORM_CONSTANTS.VALIDATION.MIN_AGE && num <= FORM_CONSTANTS.VALIDATION.MAX_AGE
  }, { message: `Age must be between ${FORM_CONSTANTS.VALIDATION.MIN_AGE} and ${FORM_CONSTANTS.VALIDATION.MAX_AGE}` }),
  instagramId: z.string().trim().max(100).optional(),
  mobileNo: z.string()
    .min(FORM_CONSTANTS.VALIDATION.MIN_PHONE_LENGTH, {
      message: `Mobile number must be at least ${FORM_CONSTANTS.VALIDATION.MIN_PHONE_LENGTH} digits`
    })
    .regex(/^[0-9]{10,15}$/, { message: "Please enter a valid mobile number (digits only)" }),
  whatsappNo: z.string()
    .min(FORM_CONSTANTS.VALIDATION.MIN_PHONE_LENGTH, {
      message: `WhatsApp number must be at least ${FORM_CONSTANTS.VALIDATION.MIN_PHONE_LENGTH} digits`
    })
    .regex(/^[0-9]{10,15}$/, { message: "Please enter a valid WhatsApp number (digits only)" }),
  emailId: z.string().trim().max(255).email({ message: "Please enter a valid email address" }),
  password: z.string().max(72).min(8, {
    message: "Password must be at least 8 characters"
  }).refine((value) => new TextEncoder().encode(value).length <= 72, { message: "Password must fit within 72 bytes" }),
  confirmPassword: z.string().min(1, {
    message: "Please confirm your password"
  }),
  religion: z.enum(["catholic", "christian", "other"], {
    message: "Please select your religion",
  }),
  address: z.string().trim().max(2000).min(FORM_CONSTANTS.VALIDATION.MIN_ADDRESS_LENGTH, {
    message: `Address must be at least ${FORM_CONSTANTS.VALIDATION.MIN_ADDRESS_LENGTH} characters`
  }),

  // Skills
  skills: z.array(z.string().max(100)).max(50).optional(),
  otherSkills: z.string().trim().max(1000).optional(),

  // Experience
  eventExperience: z.string().trim().max(4000).optional(),

  // Leadership questions (conditional)
  justSocietyDefinition: z.string().trim().max(4000).optional(),
  communicationExample: z.string().trim().max(4000).optional(),
  aicufVision: z.string().trim().max(4000).optional(),

  // Leadership position (conditional)
  leadershipPosition: z.string().trim().max(200).optional(),

  declaration: z.boolean().refine((val) => val === true, {
    message: "You must agree to the declaration to proceed with your application",
  }),

  // Additional message
  additionalMessage: z.string().trim().max(4000).trim().max(2).optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export type RegistrationFields = z.infer<typeof registrationSchema>
