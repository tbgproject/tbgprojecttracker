import { z } from "zod";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
export const dateSchema = dateStr;

const phaseMasterId = z.string().min(1, "Pick each phase from the Phase master");

export const templatePhaseSchema = z.object({
  key: z.string().min(1).max(60),
  phaseMasterId,
  /** Informational — the server always resolves the code from the Phase master. */
  phaseCode: z.string().optional(),
  name: z.string().trim().min(1, "Name the phase").max(80),
  description: z.string().trim().max(500).default(""),
  weight: z.number().min(0).max(100),
  defaultDays: z.number().int().min(1, "At least 1 day").max(3650),
  checklist: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
});

const weightsTo100 = (phases: { weight: number }[]) =>
  Math.abs(phases.reduce((s, p) => s + p.weight, 0) - 100) < 0.01;

const uniqueMasters = (phases: { phaseMasterId: string }[]) =>
  new Set(phases.map((p) => p.phaseMasterId)).size === phases.length;
const UNIQUE_MSG = "Each phase from the Phase master can be used only once";

export const templateSchema = z
  .object({
    name: z.string().trim().min(2, "Name the template").max(80),
    description: z.string().trim().max(300).default(""),
    phases: z.array(templatePhaseSchema).min(1, "Add at least one phase").max(30),
    isActive: z.boolean().default(true),
  })
  .refine((t) => weightsTo100(t.phases), {
    path: ["phases"],
    message: "Phase weights must total 100",
  })
  .refine((t) => uniqueMasters(t.phases), { path: ["phases"], message: UNIQUE_MSG });
export type TemplateInput = z.input<typeof templateSchema>;

/** A phase as edited in the wizard / phase editor (planned dates included). */
export const projectPhaseInputSchema = templatePhaseSchema.extend({
  id: z.string().optional(),
  plannedStart: dateStr,
  plannedEnd: dateStr,
  ownerId: z.string().nullable().default(null),
});

const vendorSchema = z
  .object({
    name: z.string().trim().max(120).default(""),
    contactPerson: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(40).default(""),
    email: z.union([z.literal(""), z.email("Enter a valid email")]).default(""),
  })
  .nullable()
  .default(null);

export const projectBasicsSchema = z.object({
  name: z.string().trim().min(2, "Name the project").max(120),
  description: z.string().trim().max(4000).default(""),
  category: z.string().trim().max(60).default(""),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  client: z.string().trim().max(120).default(""),
  managerId: z.string().min(1, "Choose a project manager"),
  vendor: vendorSchema,
});

export const memberInputSchema = z.object({
  uid: z.string().min(1),
  role: z.enum(["manager", "member", "viewer"]),
});

/** Fields that make up the project code (besides the serial and the phase). */
export const codeIdentitySchema = z.object({
  projectTypeId: z.string().min(1, "Choose a project type"),
  companyId: z.string().min(1, "Choose a company"),
  projectDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the project date"),
});

/** Super Admin only: change type / company / date after creation. */
export const changeCodeIdentitySchema = codeIdentitySchema.extend({
  reason: z.string().trim().min(5, "Explain why the code is changing").max(500),
});

export const createProjectSchema = projectBasicsSchema
  .extend(codeIdentitySchema.shape)
  .extend({
    templateId: z.string().nullable().default(null),
    startDate: dateStr,
    phases: z.array(projectPhaseInputSchema).min(1, "Add at least one phase").max(30),
    members: z.array(memberInputSchema).max(200).default([]),
  })
  .refine((p) => weightsTo100(p.phases), {
    path: ["phases"],
    message: "Phase weights must total 100",
  })
  .refine((p) => p.phases.every((ph) => ph.plannedEnd >= ph.plannedStart), {
    path: ["phases"],
    message: "Each phase must end on or after its start date",
  })
  .refine((p) => uniqueMasters(p.phases), { path: ["phases"], message: UNIQUE_MSG });
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const projectStatusSchema = z.object({
  status: z.enum(["planning", "active", "on_hold", "completed", "cancelled", "archived"]),
  note: z.string().trim().max(500).default(""),
});

/** Replace a project's phase structure (add / remove / reorder / rename / reweight). */
export const editPhasesSchema = z
  .object({
    phases: z
      .array(
        z.object({
          id: z.string().optional(),
          phaseMasterId,
          name: z.string().trim().min(1, "Name the phase").max(80),
          description: z.string().trim().max(500).default(""),
          weight: z.number().min(0).max(100),
          plannedStart: dateStr,
          plannedEnd: dateStr,
          checklist: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
        }),
      )
      .min(1)
      .max(30),
  })
  .refine((p) => weightsTo100(p.phases), {
    path: ["phases"],
    message: "Phase weights must total 100",
  })
  .refine((p) => uniqueMasters(p.phases), { path: ["phases"], message: UNIQUE_MSG });

export const phaseUpdateSchema = z.object({
  ownerId: z.string().nullable().optional(),
  manualProgress: z.number().int().min(0).max(100).optional(),
});

export const completePhaseSchema = z.object({
  note: z.string().trim().max(2000).default(""),
  startNext: z.boolean().default(true),
});

export const checklistToggleSchema = z.object({ itemId: z.string().min(1), done: z.boolean() });

export const timelineChangeSchema = z.object({
  reason: z.string().trim().min(5, "Explain why the timeline is changing").max(1000),
  changes: z
    .array(z.object({ phaseId: z.string().min(1), plannedStart: dateStr, plannedEnd: dateStr }))
    .min(1, "Change at least one phase")
    .refine(
      (cs) => cs.every((c) => c.plannedEnd >= c.plannedStart),
      "End must be on or after start",
    ),
});
