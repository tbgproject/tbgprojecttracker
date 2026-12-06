/**
 * Project-code data steps shared by `seed:superadmin` and `migrate:project-codes`.
 * Every step is idempotent: re-running changes nothing that is already in place.
 */
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { dateKey } from "../../src/lib/dates";
import { currentPhase, type PhaseStatus } from "../../src/lib/progress";
import {
  buildBaseCode,
  buildCode,
  CODE_MASTERS,
  codeSearchTerms,
  nextFreeCode,
  parseCode,
  PROJECT_SERIAL_SCOPE,
  SEED_COMPANIES,
  SEED_PHASES,
  SEED_PROJECT_TYPES,
  serialCounterId,
  type CodeMasterKind,
} from "../../src/lib/project-code";

type Master = { id: string; code: string; name: string; isActive?: boolean };
export type Log = (msg: string) => void;
export type Opts = { dryRun: boolean; log: Log };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Dry run: entries that would have been created, so later steps see them like a real run. */
const pending: Record<CodeMasterKind, Master[]> = { types: [], companies: [], phases: [] };

async function loadMasters(db: Firestore, kind: CodeMasterKind): Promise<Master[]> {
  const snap = await db.collection(CODE_MASTERS[kind].collection).get();
  return [
    ...snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Master, "id">) })),
    ...pending[kind],
  ];
}

/** 1. Seed entries, matched by code (an admin may have renamed them — never overwritten). */
export async function seedMasters(db: Firestore, { dryRun, log }: Opts) {
  const seeds: [CodeMasterKind, Record<string, string>[]][] = [
    ["types", SEED_PROJECT_TYPES],
    ["companies", SEED_COMPANIES],
    ["phases", SEED_PHASES],
  ];
  for (const [kind, items] of seeds) {
    const existing = new Set((await loadMasters(db, kind)).map((m) => m.code));
    for (const item of items) {
      if (existing.has(item.code)) continue;
      log(`✓ ${CODE_MASTERS[kind].label.toLowerCase()} ${item.code} · ${item.name} created`);
      if (dryRun) {
        pending[kind].push({ id: `dry-${kind}-${item.code}`, code: item.code, name: item.name });
        continue;
      }
      await db.collection(CODE_MASTERS[kind].collection).add({
        ...item,
        isActive: true,
        usageCount: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: "seed",
      });
    }
  }
}

/** Finds a phase master by name, creating it with the next free code when there is none. */
class PhaseResolver {
  private byName = new Map<string, Master>();
  private byId = new Map<string, Master>();
  private codes = new Set<string>();
  constructor(
    private db: Firestore,
    private opts: Opts,
  ) {}
  async init() {
    for (const m of await loadMasters(this.db, "phases")) {
      this.byId.set(m.id, m);
      this.codes.add(m.code);
      if (!this.byName.has(norm(m.name))) this.byName.set(norm(m.name), m);
    }
    return this;
  }
  get(id: string | null | undefined) {
    return id ? this.byId.get(id) : undefined;
  }
  async resolve(name: string): Promise<Master> {
    const hit = this.byName.get(norm(name));
    if (hit) return hit;
    const code = nextFreeCode(this.codes);
    if (!code) throw new Error(`No free phase code left for "${name}" (01–99 all used).`);
    const ref = this.db.collection(CODE_MASTERS.phases.collection).doc();
    const m: Master = { id: ref.id, code, name: name.trim(), isActive: true };
    this.opts.log(`✓ phase ${code} · ${m.name} created (no match by name)`);
    if (this.opts.dryRun) pending.phases.push(m);
    else {
      await ref.set({
        code,
        name: m.name,
        isActive: true,
        usageCount: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: "migration",
      });
    }
    this.byId.set(m.id, m);
    this.byName.set(norm(m.name), m);
    this.codes.add(code);
    return m;
  }
}

type TPhase = { name: string; description?: string; phaseMasterId?: string; phaseCode?: string };

/** 2. Lifecycle templates: every phase gets phaseMasterId + phaseCode. */
export async function linkTemplatePhases(db: Firestore, opts: Opts) {
  const phases = await new PhaseResolver(db, opts).init();
  const snap = await db.collection("lifecycleTemplates").orderBy("name").get();
  for (const t of snap.docs) {
    const list = (t.get("phases") as TPhase[]) ?? [];
    let changed = false;
    const next: TPhase[] = [];
    for (const p of list) {
      const m = phases.get(p.phaseMasterId) ?? (await phases.resolve(p.name));
      if (p.phaseMasterId !== m.id || p.phaseCode !== m.code) changed = true;
      next.push({ ...p, phaseMasterId: m.id, phaseCode: m.code });
    }
    if (!changed) continue;
    opts.log(`✓ template ${t.get("name")} linked to the Phase master`);
    if (!opts.dryRun) await t.ref.update({ phases: next });
  }
}

type PPhase = {
  id: string;
  key: string;
  name: string;
  description?: string;
  order: number;
  weight: number;
  status: PhaseStatus;
  plannedStart: string;
  plannedEnd: string;
  phaseMasterId?: string | null;
  phaseCode?: string | null;
};

/**
 * 3. Projects: link phases, then give every project without a baseCode its code.
 * Project Date = createdAt (Asia/Dhaka), Type = 01, Company = 01, serials in createdAt order.
 */
export async function migrateProjects(db: Firestore, opts: Opts) {
  const { dryRun, log } = opts;
  const phases = await new PhaseResolver(db, opts).init();
  const types = await loadMasters(db, "types");
  const companies = await loadMasters(db, "companies");
  const type = types.find((t) => t.code === "01");
  const company = companies.find((c) => c.code === "01");
  if (!type || !company) throw new Error("Project type 01 and company 01 must exist (seed step).");

  const snap = await db.collection("projects").get();
  const projects = snap.docs
    .map((d) => ({ ref: d.ref, id: d.id, data: d.data() }))
    .sort((a, b) => {
      const ta = (a.data.createdAt as Timestamp | undefined)?.toMillis() ?? Number.MAX_SAFE_INTEGER;
      const tb = (b.data.createdAt as Timestamp | undefined)?.toMillis() ?? Number.MAX_SAFE_INTEGER;
      return ta - tb || a.id.localeCompare(b.id);
    });

  // Next serial per counter: above both the stored counter and any serial already assigned.
  const lastSerial = new Map<string, number>();
  const counterFor = (projectDate: string, companyId: string) =>
    serialCounterId(PROJECT_SERIAL_SCOPE, { projectDate, companyId });
  for (const p of projects) {
    if (!p.data.baseCode || !p.data.serial) continue;
    const id = counterFor(p.data.projectDate, p.data.companyId);
    lastSerial.set(id, Math.max(lastSerial.get(id) ?? 0, p.data.serial as number));
  }
  const checked = new Set<string>();
  const counterValue = async (id: string) => {
    if (!checked.has(id)) {
      checked.add(id);
      const c = await db.doc(`counters/${id}`).get();
      lastSerial.set(id, Math.max(lastSerial.get(id) ?? 0, (c.get("value") as number) ?? 0));
    }
    return lastSerial.get(id) ?? 0;
  };

  let assigned = 0;
  for (const p of projects) {
    const phSnap = await p.ref.collection("phases").orderBy("order").get();
    const list = phSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PPhase);
    const batch = db.batch();
    let writes = 0;

    for (const ph of list) {
      const m = phases.get(ph.phaseMasterId) ?? (await phases.resolve(ph.name));
      if (ph.phaseMasterId === m.id && ph.phaseCode === m.code) continue;
      ph.phaseMasterId = m.id;
      ph.phaseCode = m.code;
      batch.update(p.ref.collection("phases").doc(ph.id), {
        phaseMasterId: m.id,
        phaseCode: m.code,
      });
      writes++;
    }

    if (!p.data.baseCode) {
      const created = (p.data.createdAt as Timestamp | undefined)?.toDate();
      const projectDate = created ? dateKey(created) : (p.data.startDate as string) || dateKey();
      const counterId = counterFor(projectDate, company.id);
      const serial = (await counterValue(counterId)) + 1;
      lastSerial.set(counterId, serial);
      const baseCode = buildBaseCode({
        projectDate,
        typeCode: type.code,
        companyCode: company.code,
        serial,
      });
      const cur = list.find((x) => x.key === p.data.currentPhaseKey) ?? currentPhase(list) ?? null;
      const phaseCode = cur?.phaseCode ?? null;
      const code = buildCode(baseCode, phaseCode);
      const old = p.data.code as string | undefined;
      const legacyCode = old && !parseCode(old) ? old : null;
      batch.update(p.ref, {
        code,
        baseCode,
        serial,
        projectTypeId: type.id,
        typeCode: type.code,
        companyId: company.id,
        companyCode: company.code,
        projectDate,
        currentPhaseCode: phaseCode,
        legacyCode,
        codeHistory: [
          {
            code,
            phaseCode,
            phaseName: cur?.name ?? null,
            changedAt: Timestamp.now(),
            changedBy: "migration",
          },
        ],
        codeSearch: codeSearchTerms([code, legacyCode]),
      });
      writes++;
      assigned++;
      log(`✓ ${legacyCode ?? p.id} → ${code} · ${p.data.name}`);
    } else if (p.data.currentPhaseCode === undefined || !p.data.codeSearch) {
      // Partially migrated: fill derived fields only.
      batch.update(p.ref, {
        codeSearch: codeSearchTerms([
          p.data.code,
          ...((p.data.codeHistory as { code: string }[] | undefined) ?? []).map((h) => h.code),
          p.data.legacyCode ?? null,
        ]),
      });
      writes++;
    }
    if (writes && !dryRun) await batch.commit();
  }

  // Counters never go backwards.
  for (const [id, value] of lastSerial) {
    if (!value) continue;
    if (!dryRun)
      await db.runTransaction(async (tx) => {
        const ref = db.doc(`counters/${id}`);
        const cur = ((await tx.get(ref)).get("value") as number) ?? 0;
        if (value > cur) tx.set(ref, { value, scope: PROJECT_SERIAL_SCOPE }, { merge: true });
      });
    log(`• counter ${id} ≥ ${value}`);
  }
  log(`• ${assigned} project${assigned === 1 ? "" : "s"} given a code`);
}

/** 4. usageCount = live references (projects for types/companies, project phases for phases). */
export async function recountUsage(db: Firestore, { dryRun, log }: Opts) {
  const counts: Record<CodeMasterKind, Map<string, number>> = {
    types: new Map(),
    companies: new Map(),
    phases: new Map(),
  };
  const add = (k: CodeMasterKind, id: unknown) => {
    if (typeof id === "string" && id) counts[k].set(id, (counts[k].get(id) ?? 0) + 1);
  };
  for (const p of (await db.collection("projects").get()).docs) {
    add("types", p.get("projectTypeId"));
    add("companies", p.get("companyId"));
    for (const ph of (await p.ref.collection("phases").select("phaseMasterId").get()).docs)
      add("phases", ph.get("phaseMasterId"));
  }
  for (const kind of Object.keys(counts) as CodeMasterKind[]) {
    for (const m of (await db.collection(CODE_MASTERS[kind].collection).get()).docs) {
      const n = counts[kind].get(m.id) ?? 0;
      if (m.get("usageCount") === n) continue;
      log(
        `• ${CODE_MASTERS[kind].label.toLowerCase()} ${m.get("code")} usage ${m.get("usageCount") ?? 0} → ${n}`,
      );
      if (!dryRun) await m.ref.update({ usageCount: n });
    }
  }
}
