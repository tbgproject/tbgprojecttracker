import { z } from "zod";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

export const linkSchema = z.object({
  url: z.url("Enter a valid link (https://…)").max(2000),
  label: z.string().trim().max(120).default(""),
});

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "in_review", "done"] as const;
export const taskStatusSchema = z.enum(TASK_STATUSES);
export const prioritySchema = z.enum(["low", "medium", "high", "critical"]);

export const taskFieldsSchema = z.object({
  title: z.string().trim().min(2, "Give the task a title").max(200),
  description: z.string().trim().max(5000).default(""),
  phaseId: z.string().nullable().default(null),
  assigneeIds: z.array(z.string()).max(20).default([]),
  priority: prioritySchema.default("medium"),
  startDate: dateStr.nullable().default(null),
  dueDate: dateStr.nullable().default(null),
  estimateHours: z.number().min(0).max(10000).nullable().default(null),
  links: z.array(linkSchema).max(20).default([]),
});

export const createTaskSchema = taskFieldsSchema
  .extend({ status: taskStatusSchema.default("todo") })
  .refine((t) => !t.startDate || !t.dueDate || t.dueDate >= t.startDate, {
    path: ["dueDate"],
    message: "Due date must be on or after the start date",
  });
export type CreateTaskInput = z.input<typeof createTaskSchema>;

export const updateTaskSchema = taskFieldsSchema
  .partial()
  .refine((t) => !t.startDate || !t.dueDate || t.dueDate >= t.startDate, {
    path: ["dueDate"],
    message: "Due date must be on or after the start date",
  });

export const taskStatusChangeSchema = z.object({
  status: taskStatusSchema,
  /** Board position within the target column. */
  order: z.number().optional(),
});

export const workUpdateSchema = z.object({
  text: z.string().trim().min(2, "Write what you did").max(5000),
  hoursSpent: z.number().min(0).max(24, "At most 24 hours per update").nullable().default(null),
  status: taskStatusSchema.nullable().default(null),
  progressNote: z.string().trim().max(500).default(""),
  links: z.array(linkSchema).max(10).default([]),
});
export type WorkUpdateInput = z.input<typeof workUpdateSchema>;
