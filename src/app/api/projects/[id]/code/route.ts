import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requireSuper } from "@/lib/api/server";
import { buildBaseCode, buildCode } from "@/lib/project-code";
import { changeCodeIdentitySchema } from "@/lib/schemas/lifecycle";
import { bumpUsage, readMasters, usageDelta } from "@/lib/server/code-masters";
import { mutateProject } from "@/lib/server/projects";

/**
 * Super Admin only: change a project's type / company / project date after creation.
 * The serial is kept; the rest of the code is rebuilt and the change is recorded in codeHistory.
 */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/code">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requireSuper(caller, "change a project's code");
  const body = await parseBody(req, changeCodeIdentitySchema);

  return mutateProject(id, caller, async (c) => {
    const p = c.project;
    if (!p.baseCode || !p.serial)
      throw Errors.conflict("This project has no code yet. Run the project-code migration first.");
    const typeChanged = body.projectTypeId !== p.projectTypeId;
    const companyChanged = body.companyId !== p.companyId;
    if (!typeChanged && !companyChanged && body.projectDate === p.projectDate)
      throw Errors.invalid("Nothing changed.");

    const [types, companies] = await Promise.all([
      readMasters(c.tx, "types", [body.projectTypeId], typeChanged ? [body.projectTypeId] : []),
      readMasters(c.tx, "companies", [body.companyId], companyChanged ? [body.companyId] : []),
    ]);
    const type = types.get(body.projectTypeId)!;
    const company = companies.get(body.companyId)!;
    const baseCode = buildBaseCode({
      projectDate: body.projectDate,
      typeCode: type.code,
      companyCode: company.code,
      serial: p.serial,
    });
    const newCode = buildCode(baseCode, p.currentPhaseCode);

    bumpUsage(c.tx, "types", usageDelta([p.projectTypeId], [type.id]));
    bumpUsage(c.tx, "companies", usageDelta([p.companyId], [company.id]));
    Object.assign(c.projectPatch, {
      baseCode,
      projectTypeId: type.id,
      typeCode: type.code,
      companyId: company.id,
      companyCode: company.code,
      projectDate: body.projectDate,
    });
    c.codeChangeReason = body.reason;
    const what = [
      typeChanged && `type → ${type.name}`,
      companyChanged && `company → ${company.name}`,
      body.projectDate !== p.projectDate && `project date → ${body.projectDate}`,
    ].filter(Boolean);
    c.activity({
      type: "project.code_identity_changed",
      entityType: "project",
      entityId: id,
      summary: `changed the project code ${p.code} → ${newCode} (${what.join(", ")}) — ${body.reason}`,
      meta: {
        from: p.code,
        to: newCode,
        reason: body.reason,
        projectTypeId: type.id,
        companyId: company.id,
        projectDate: body.projectDate,
      },
    });
    return { code: newCode };
  });
});
