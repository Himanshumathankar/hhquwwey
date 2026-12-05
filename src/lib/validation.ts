import { z } from "zod";

export const teamPasswordSchema = z
  .string()
  .min(9, "Password must be more than 8 characters (at least 9 characters)")
  .max(128, "Password is too long")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(
    /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/,
    "Password must include at least one special character (e.g. !@#$%^&*)"
  );

export function normalizeTeamId(raw: string): string {
  return raw
    .trim()
    .replace(/^[\s.,;:!?"'()]+|[\s.,;:!?"'()]+$/g, "")
    .toUpperCase();
}

export const teamIdCodeSchema = z
  .string()
  .transform(normalizeTeamId)
  .pipe(
    z
      .string()
      .min(3, "Team ID must be at least 3 characters")
      .max(60, "Team ID is too long")
      .regex(
        /^[A-Z0-9-]+$/,
        "Team ID can only contain letters, numbers, and hyphens (e.g. HH-VITB-JHU-2027-00204)"
      )
  );

export const teamIdAccessSchema = z.object({
  teamIdCode: teamIdCodeSchema,
  teamName: z.string().trim().max(120).optional(),
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
});

export const teamIdForgotPasswordSchema = z
  .object({
    teamIdCode: teamIdCodeSchema,
    recoveryKey: z
      .string()
      .trim()
      .min(10, "Enter your valid Recovery Key")
      .max(64)
      .transform((v) => v.toUpperCase()),
    newPassword: teamPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const noTeamIdAccessSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(160)
    .transform((v) => v.toLowerCase()),
  teamName: z
    .string()
    .trim()
    .min(2, "Team name must be at least 2 characters")
    .max(120, "Team name cannot exceed 120 characters"),
});

export const restoreAccessSchema = z.object({
  identifier: z.string().trim().min(2, "Enter your Team ID or email address").max(160),
  teamName: z.string().trim().max(120).optional(),
  recoveryKey: z
    .string()
    .trim()
    .min(10, "Enter your valid Recovery Key")
    .max(64)
    .transform((v) => v.toUpperCase()),
});

export const createTicketSchema = z.object({
  categoryId: z.string().min(1, "Please select a query category"),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional().default("NORMAL"),
  teamLeaderStatus: z.enum(["YES", "NO", "NOT_APPLICABLE"]).optional().default("NOT_APPLICABLE"),
  submittedTeamName: z
    .string()
    .trim()
    .min(2, "Team name is required")
    .max(120, "Team name cannot exceed 120 characters"),
  submittedByName: z
    .string()
    .trim()
    .min(2, "Your full name is required")
    .max(120, "Name cannot exceed 120 characters"),
  subject: z
    .string()
    .trim()
    .min(5, "Subject must be at least 5 characters")
    .max(150, "Subject cannot exceed 150 characters"),
  description: z
    .string()
    .trim()
    .min(20, "Please provide at least 20 characters describing your question or issue")
    .max(5000, "Description cannot exceed 5,000 characters"),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const participantReplySchema = z.object({
  body: z
    .string()
    .trim()
    .min(2, "Message cannot be empty")
    .max(5000, "Message cannot exceed 5,000 characters"),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email("Valid email required").transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password is required").max(200),
  rememberMe: z.boolean().optional().default(false),
});

export const adminReplySchema = z.object({
  body: z.string().trim().min(1, "Message cannot be empty").max(10000),
  visibility: z.enum(["PUBLIC", "INTERNAL"]),
  newStatus: z
    .enum([
      "OPEN",
      "IN_PROGRESS",
      "AWAITING_PARTICIPANT_RESPONSE",
      "RESOLVED",
      "CLOSED",
      "REOPENED",
    ])
    .optional(),
});
