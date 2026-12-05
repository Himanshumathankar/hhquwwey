import { TicketPriority, TicketStatus, TeamLeaderStatus, VerificationStatus } from "@prisma/client";

export const DEFAULT_CATEGORIES = [
  { slug: "general-hackathon-queries", name: "General Hackathon Queries", departmentSlug: "general-support-team", sortOrder: 1 },
  { slug: "registration", name: "Registration", departmentSlug: "registration-team", sortOrder: 2 },
  { slug: "accommodation", name: "Accommodation", departmentSlug: "accommodation-team", sortOrder: 3 },
  { slug: "food-and-hospitality", name: "Food and Hospitality", departmentSlug: "hospitality-team", sortOrder: 4 },
  { slug: "review-and-evaluation", name: "Review and Evaluation", departmentSlug: "review-and-evaluation-team", sortOrder: 5 },
  { slug: "review-rescheduling", name: "Review Rescheduling", departmentSlug: "review-and-evaluation-team", sortOrder: 6 },
  { slug: "event-schedule-and-timings", name: "Event Schedule and Timings", departmentSlug: "event-operations-team", sortOrder: 7 },
  { slug: "team-management", name: "Team Management", departmentSlug: "registration-team", sortOrder: 8 },
  { slug: "team-member-changes", name: "Team Member Changes", departmentSlug: "registration-team", sortOrder: 9 },
  { slug: "problem-statement", name: "Problem Statement", departmentSlug: "review-and-evaluation-team", sortOrder: 10 },
  { slug: "submission-and-project-requirements", name: "Submission and Project Requirements", departmentSlug: "review-and-evaluation-team", sortOrder: 11 },
  { slug: "technical-issues", name: "Technical Issues", departmentSlug: "technical-support-team", sortOrder: 12 },
  { slug: "venue-and-transportation", name: "Venue and Transportation", departmentSlug: "event-operations-team", sortOrder: 13 },
  { slug: "certificates-and-participation", name: "Certificates and Participation", departmentSlug: "general-support-team", sortOrder: 14 },
  { slug: "other", name: "Other", departmentSlug: "general-support-team", sortOrder: 15 },
] as const;

export const DEFAULT_DEPARTMENTS = [
  { slug: "registration-team", name: "Registration Team", description: "Handles team registration, member changes, and onboarding." },
  { slug: "accommodation-team", name: "Accommodation Team", description: "Manages participant lodging and room allocations." },
  { slug: "review-and-evaluation-team", name: "Review and Evaluation Team", description: "Handles mentoring, judging, review slots, and problem statements." },
  { slug: "technical-support-team", name: "Technical Support Team", description: "Resolves portal, Wi-Fi, hardware, and submission platform issues." },
  { slug: "hospitality-team", name: "Hospitality Team", description: "Coordinates meals, refreshments, and dietary requirements." },
  { slug: "event-operations-team", name: "Event Operations Team", description: "Manages venue logistics, transport, and event schedule." },
  { slug: "general-support-team", name: "General Support Team", description: "Handles general queries, certificates, and miscellaneous requests." },
] as const;

export const PERMISSIONS = {
  TICKETS_VIEW_ALL: "tickets.view_all",
  TICKETS_VIEW_ASSIGNED: "tickets.view_assigned",
  TICKETS_REPLY_PUBLIC: "tickets.reply_public",
  TICKETS_ADD_INTERNAL_NOTE: "tickets.add_internal_note",
  TICKETS_ASSIGN: "tickets.assign",
  TICKETS_CLAIM: "tickets.claim",
  TICKETS_CHANGE_STATUS: "tickets.change_status",
  TICKETS_CHANGE_PRIORITY: "tickets.change_priority",
  TICKETS_CHANGE_CATEGORY: "tickets.change_category",
  TICKETS_CLOSE: "tickets.close",
  TICKETS_REOPEN: "tickets.reopen",
  TICKETS_ESCALATE: "tickets.escalate",
  TICKETS_BULK_ACTIONS: "tickets.bulk_actions",
  PARTICIPANTS_VIEW: "participants.view",
  PARTICIPANTS_VERIFY: "participants.verify",
  USERS_MANAGE: "users.manage",
  ROLES_MANAGE: "roles.manage",
  DEPARTMENTS_MANAGE: "departments.manage",
  CATEGORIES_MANAGE: "categories.manage",
  FAQS_MANAGE: "faqs.manage",
  ANALYTICS_VIEW: "analytics.view",
  DATA_EXPORT: "data.export",
  AUDIT_LOGS_VIEW: "audit_logs.view",
  SETTINGS_MANAGE: "settings.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_DEFINITIONS: Array<{
  key: PermissionKey;
  name: string;
  groupName: string;
  description: string;
}> = [
  { key: PERMISSIONS.TICKETS_VIEW_ALL, name: "View All Tickets", groupName: "Tickets", description: "View all tickets across all departments." },
  { key: PERMISSIONS.TICKETS_VIEW_ASSIGNED, name: "View Assigned/Department Tickets", groupName: "Tickets", description: "View tickets assigned to self, unassigned, or in own departments." },
  { key: PERMISSIONS.TICKETS_REPLY_PUBLIC, name: "Send Public Replies", groupName: "Tickets", description: "Respond publicly to participants." },
  { key: PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE, name: "Add Internal Notes", groupName: "Tickets", description: "Post private internal notes visible only to admins." },
  { key: PERMISSIONS.TICKETS_ASSIGN, name: "Assign & Transfer Tickets", groupName: "Tickets", description: "Assign or transfer tickets to any agent or department." },
  { key: PERMISSIONS.TICKETS_CLAIM, name: "Claim Unassigned Tickets", groupName: "Tickets", description: "Self-assign unassigned tickets." },
  { key: PERMISSIONS.TICKETS_CHANGE_STATUS, name: "Change Ticket Status", groupName: "Tickets", description: "Transition ticket statuses and resolve tickets." },
  { key: PERMISSIONS.TICKETS_CHANGE_PRIORITY, name: "Change Ticket Priority", groupName: "Tickets", description: "Modify ticket priority levels." },
  { key: PERMISSIONS.TICKETS_CHANGE_CATEGORY, name: "Change Ticket Category", groupName: "Tickets", description: "Re-categorize tickets." },
  { key: PERMISSIONS.TICKETS_CLOSE, name: "Close Tickets", groupName: "Tickets", description: "Formally close tickets." },
  { key: PERMISSIONS.TICKETS_REOPEN, name: "Reopen Tickets", groupName: "Tickets", description: "Reopen resolved or closed tickets." },
  { key: PERMISSIONS.TICKETS_ESCALATE, name: "Escalate Tickets", groupName: "Tickets", description: "Flag tickets as escalated." },
  { key: PERMISSIONS.TICKETS_BULK_ACTIONS, name: "Bulk Ticket Actions", groupName: "Tickets", description: "Execute bulk updates across multiple tickets." },
  { key: PERMISSIONS.PARTICIPANTS_VIEW, name: "View Participants", groupName: "Participants", description: "Access participant directory and profiles." },
  { key: PERMISSIONS.PARTICIPANTS_VERIFY, name: "Verify Participants", groupName: "Participants", description: "Manually mark participant profiles as verified, unverified, or invalid." },
  { key: PERMISSIONS.USERS_MANAGE, name: "Manage Admin Users", groupName: "Administration", description: "Create, activate, deactivate, and edit admin accounts." },
  { key: PERMISSIONS.ROLES_MANAGE, name: "Manage Roles & Permissions", groupName: "Administration", description: "Configure role and per-user permission overrides." },
  { key: PERMISSIONS.DEPARTMENTS_MANAGE, name: "Manage Departments", groupName: "Administration", description: "Create and update departments and memberships." },
  { key: PERMISSIONS.CATEGORIES_MANAGE, name: "Manage Query Categories", groupName: "Administration", description: "Manage ticket categories and routing." },
  { key: PERMISSIONS.FAQS_MANAGE, name: "Manage FAQs", groupName: "Content", description: "Create, edit, publish, and unpublish FAQs." },
  { key: PERMISSIONS.ANALYTICS_VIEW, name: "View Analytics", groupName: "Reporting", description: "Access analytics and performance metrics." },
  { key: PERMISSIONS.DATA_EXPORT, name: "Export Reports", groupName: "Reporting", description: "Export tickets and analytics to CSV/Excel." },
  { key: PERMISSIONS.AUDIT_LOGS_VIEW, name: "View Audit Logs", groupName: "Security", description: "Inspect system-wide administrative audit logs." },
  { key: PERMISSIONS.SETTINGS_MANAGE, name: "Manage System Settings", groupName: "Security", description: "Modify global portal settings and maintenance mode." },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  "super-admin": Object.values(PERMISSIONS),
  "support-manager": [
    PERMISSIONS.TICKETS_VIEW_ALL,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
    PERMISSIONS.TICKETS_REPLY_PUBLIC,
    PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE,
    PERMISSIONS.TICKETS_ASSIGN,
    PERMISSIONS.TICKETS_CLAIM,
    PERMISSIONS.TICKETS_CHANGE_STATUS,
    PERMISSIONS.TICKETS_CHANGE_PRIORITY,
    PERMISSIONS.TICKETS_CHANGE_CATEGORY,
    PERMISSIONS.TICKETS_CLOSE,
    PERMISSIONS.TICKETS_REOPEN,
    PERMISSIONS.TICKETS_ESCALATE,
    PERMISSIONS.TICKETS_BULK_ACTIONS,
    PERMISSIONS.PARTICIPANTS_VIEW,
    PERMISSIONS.PARTICIPANTS_VERIFY,
    PERMISSIONS.CATEGORIES_MANAGE,
    PERMISSIONS.FAQS_MANAGE,
    PERMISSIONS.ANALYTICS_VIEW,
    PERMISSIONS.DATA_EXPORT,
  ],
  "support-agent": [
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
    PERMISSIONS.TICKETS_REPLY_PUBLIC,
    PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE,
    PERMISSIONS.TICKETS_CLAIM,
    PERMISSIONS.TICKETS_CHANGE_STATUS,
    PERMISSIONS.TICKETS_ESCALATE,
    PERMISSIONS.PARTICIPANTS_VIEW,
  ],
  "read-only-viewer": [
    PERMISSIONS.TICKETS_VIEW_ALL,
    PERMISSIONS.PARTICIPANTS_VIEW,
    PERMISSIONS.ANALYTICS_VIEW,
  ],
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  AWAITING_PARTICIPANT_RESPONSE: "Awaiting Participant Response",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REOPENED: "Reopened",
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  UNVERIFIED: "Unverified",
  MANUALLY_VERIFIED: "Manually Verified",
  INVALID: "Invalid",
};

export const TEAM_LEADER_LABELS: Record<TeamLeaderStatus, string> = {
  YES: "Yes, I am the team leader",
  NO: "No, I am a team member",
  NOT_APPLICABLE: "Not applicable",
};

export const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ["IN_PROGRESS", "AWAITING_PARTICIPANT_RESPONSE", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["AWAITING_PARTICIPANT_RESPONSE", "RESOLVED", "CLOSED", "OPEN"],
  AWAITING_PARTICIPANT_RESPONSE: ["IN_PROGRESS", "RESOLVED", "CLOSED", "REOPENED"],
  RESOLVED: ["CLOSED", "REOPENED", "IN_PROGRESS"],
  CLOSED: ["REOPENED"],
  REOPENED: ["IN_PROGRESS", "AWAITING_PARTICIPANT_RESPONSE", "RESOLVED", "CLOSED"],
};

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
]);

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".pdf"]);
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ATTACHMENTS_PER_TICKET = 3;

export const DEFAULT_APP_SETTINGS = {
  eventName: "HealthHack 2027",
  ticketIdPrefix: "HH27-SUP",
  responseWindowHours: 3,
  defaultPriority: "NORMAL" as TicketPriority,
  maxAttachmentsPerTicket: 3,
  maxAttachmentSizeMb: 10,
  maintenanceMode: false,
  allowNewSubmissions: true,
  allowTicketReopening: true,
  autoCategoryRouting: true,
  welcomeMessage:
    "Have a question, facing an issue, or need assistance? Our organising team is here to help you throughout your HealthHack journey.",
  participantInstructions:
    "Submit queries at any time. Please allow at least 3 hours for review. Revisit this portal with your Ticket ID or Recovery Key to check updates — no email notifications are sent.",
};
