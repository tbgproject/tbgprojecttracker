import { z } from "zod";
import { linkSchema } from "./tasks";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

export const ISSUE_TYPES = ["bug", "blocker", "risk", "change_request", "question"] as const;
export const ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;

export const createIssueSchema = z.object({
  title: z.string().trim().min(3, "Describe the issue in a few words").max(200),
  description: z.string().trim().max(5000).default(""),
  type: z.enum(ISSUE_TYPES).default("bug"),
  severity: z.enum(ISSUE_SEVERITIES).default("medium"),
  phaseId: z.string().nullable().default(null),
  assigneeId: z.string().nullable().default(null),
  dueDate: dateStr.nullable().default(null),
  links: z.array(linkSchema).max(10).default([]),
});
export type CreateIssueInput = z.input<typeof createIssueSchema>;

export const updateIssueSchema = createIssueSchema.omit({ assigneeId: true }).partial();

export const issueActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), assigneeId: z.string().nullable() }),
  z.object({ action: z.literal("start") }),
  z.object({
    action: z.literal("resolve"),
    note: z.string().trim().min(2, "Add a short note on how it was resolved").max(3000),
  }),
  z.object({ action: z.literal("close"), note: z.string().trim().max(1000).default("") }),
  z.object({
    action: z.literal("reopen"),
    note: z.string().trim().min(2, "Say why it's being reopened").max(1000),
  }),
]);
export type IssueAction = z.input<typeof issueActionSchema>;

export const commentSchema = z.object({
  text: z.string().trim().min(1, "Write a comment").max(4000),
});
