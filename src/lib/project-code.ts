/**
 * Project codes — pure helpers (no Firebase), unit tested.
 *
 *   2612.01.01.0001.05  =  YYMM . TypeCode . CompanyCode . Serial . PhaseCode
 *
 * baseCode (YYMM.TT.CC.SSSS) never changes on its own; the phase segment follows the project's
 * current phase. Only the Super Admin can change the type / company / date (serial is kept).
 */
import { z } from "zod";

/** How the 4-digit serial is counted. Never reset, never reused within its scope. */
export type SerialScope = "global" | "perYear" | "perCompany";
export const PROJECT_SERIAL_SCOPE: SerialScope = "global";

/** Code master collections in Firestore. */
export const CODE_MASTERS = {
  types: { collection: "projectTypes", label: "Project type", plural: "Project types" },
  companies: { collection: "companies", label: "Company", plural: "Companies" },
  phases: { collection: "phaseMasters", label: "Phase", plural: "Phases" },
} as const;
export type CodeMasterKind = keyof typeof CODE_MASTERS;
export const CODE_MASTER_KINDS = Object.keys(CODE_MASTERS) as CodeMasterKind[];

export const SEGMENTS = [
  { key: "yymm", label: "Year + month of the project date" },
  { key: "type", label: "Project type" },
  { key: "company", label: "Company" },
  { key: "serial", label: "Serial number" },
  { key: "phase", label: "Current phase" },
] as const;
export type SegmentKey = (typeof SEGMENTS)[number]["key"];

/** "1" → "01". Returns null for anything that isn't a 1–2 digit number from 01 to 99. */
export function normalizeCode2(input: string): string | null {
  const s = input.trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const v = s.padStart(2, "0");
  return v === "00" ? null : v;
}

/** zod: 2-digit, numeric, zero-padded code. Shared by client and server. */
export const code2Schema = z
  .string()
  .trim()
  .regex(/^\d{1,2}$/, "Use 1–2 digits (01–99)")
  .transform((s) => s.padStart(2, "0"))
  .refine((s) => s !== "00", "Use a code from 01 to 99");

export const padSerial = (n: number) => String(n).padStart(4, "0");

/** "2026-12-07" → "2612" */
export function yymm(projectDate: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(projectDate);
  if (!m) throw new Error(`Invalid project date: ${projectDate}`);
  return `${m[1].slice(2)}${m[2]}`;
}

export function buildBaseCode(input: {
  projectDate: string;
  typeCode: string;
  companyCode: string;
  serial: number;
}): string {
  return [yymm(input.projectDate), input.typeCode, input.companyCode, padSerial(input.serial)].join(
    ".",
  );
}

export const buildCode = (baseCode: string, phaseCode: string | null | undefined) =>
  phaseCode ? `${baseCode}.${phaseCode}` : baseCode;

export type ParsedCode = Record<SegmentKey, string>;

/** Splits a full code into its segments, or null when it isn't in the new format (e.g. "TBG-0001"). */
export function parseCode(code: string | null | undefined): ParsedCode | null {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})\.(\d{4,})(?:\.(\d{2}))?$/.exec(code ?? "");
  if (!m) return null;
  return { yymm: m[1], type: m[2], company: m[3], serial: m[4], phase: m[5] ?? "" };
}

/** Counter document id (under `counters/`) that holds the last serial for this scope. */
export function serialCounterId(
  scope: SerialScope,
  input: { projectDate: string; companyId: string },
): string {
  if (scope === "perYear") return `projectSerial_${input.projectDate.slice(0, 4)}`;
  if (scope === "perCompany") return `projectSerial_company_${input.companyId}`;
  return "projectSerial";
}

/**
 * Search terms for a project: every code it has had, each dotted prefix, the serial and legacy codes.
 * Stored as `codeSearch` (array-contains) and also used for in-memory substring search.
 */
export function codeSearchTerms(codes: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const c of codes) {
    if (!c) continue;
    out.add(c);
    const p = parseCode(c);
    if (!p) continue;
    const parts = c.split(".");
    for (let i = 1; i < parts.length; i++) out.add(parts.slice(0, i).join("."));
    out.add(p.serial);
  }
  return [...out];
}

/** "2612.01.01.0001.04 → .05" when only the phase moved, otherwise both codes in full. */
export function describeCodeChange(from: string | null | undefined, to: string): string {
  if (!from) return to;
  const a = parseCode(from);
  const b = parseCode(to);
  if (a && b && from.slice(0, from.lastIndexOf(".")) === to.slice(0, to.lastIndexOf(".")))
    return `${from} → .${b.phase}`;
  return `${from} → ${to}`;
}

/** Lowest unused 2-digit code ("01"…"99"), or null when all are taken. */
export function nextFreeCode(used: Iterable<string>): string | null {
  const taken = new Set(used);
  for (let i = 1; i <= 99; i++) {
    const c = String(i).padStart(2, "0");
    if (!taken.has(c)) return c;
  }
  return null;
}

/** Does a free-text query match any of the project's codes? ("0001", "2612.01", old codes…) */
export function matchesCode(
  p: { code?: string | null; codeSearch?: string[] | null },
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [p.code, ...(p.codeSearch ?? [])].some((c) => c?.toLowerCase().includes(needle));
}

export const SEED_PROJECT_TYPES = [
  { code: "01", name: "Website" },
  { code: "02", name: "Mobile App" },
  { code: "03", name: "Event" },
  { code: "04", name: "Procurement" },
];
export const SEED_COMPANIES = [{ code: "01", name: "TBG" }];
export const SEED_PHASES = [
  { code: "01", name: "Vendor Hunting" },
  { code: "02", name: "Vendor Selection" },
  { code: "03", name: "Requirement Gathering" },
  { code: "04", name: "Development" },
  { code: "05", name: "Testing" },
  { code: "06", name: "Deployment" },
  { code: "07", name: "Live" },
];
