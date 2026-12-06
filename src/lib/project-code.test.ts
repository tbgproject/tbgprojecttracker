import { describe, expect, it } from "vitest";
import {
  buildBaseCode,
  buildCode,
  code2Schema,
  codeSearchTerms,
  describeCodeChange,
  matchesCode,
  nextFreeCode,
  normalizeCode2,
  parseCode,
  serialCounterId,
  yymm,
} from "./project-code";

describe("2-digit codes", () => {
  it("zero-pads and validates", () => {
    expect(normalizeCode2("1")).toBe("01");
    expect(normalizeCode2(" 12 ")).toBe("12");
    expect(normalizeCode2("0")).toBeNull();
    expect(normalizeCode2("123")).toBeNull();
    expect(normalizeCode2("a1")).toBeNull();
    expect(code2Schema.parse("7")).toBe("07");
    expect(code2Schema.safeParse("00").success).toBe(false);
    expect(code2Schema.safeParse("x").success).toBe(false);
  });
  it("finds the next free code", () => {
    expect(nextFreeCode(["01", "02", "04"])).toBe("03");
    expect(nextFreeCode([])).toBe("01");
  });
});

describe("building codes", () => {
  it("builds the spec example", () => {
    const base = buildBaseCode({
      projectDate: "2026-12-07",
      typeCode: "01",
      companyCode: "01",
      serial: 1,
    });
    expect(base).toBe("2612.01.01.0001");
    expect(buildCode(base, "01")).toBe("2612.01.01.0001.01");
    expect(yymm("2027-03-31")).toBe("2703");
  });
  it("parses codes and rejects legacy ones", () => {
    expect(parseCode("2612.01.01.0001.05")).toEqual({
      yymm: "2612",
      type: "01",
      company: "01",
      serial: "0001",
      phase: "05",
    });
    expect(parseCode("TBG-0001")).toBeNull();
  });
  it("picks the counter for each serial scope", () => {
    const i = { projectDate: "2026-12-07", companyId: "c1" };
    expect(serialCounterId("global", i)).toBe("projectSerial");
    expect(serialCounterId("perYear", i)).toBe("projectSerial_2026");
    expect(serialCounterId("perCompany", i)).toBe("projectSerial_company_c1");
  });
});

describe("search and history", () => {
  it("indexes prefixes, the serial and old codes", () => {
    const t = codeSearchTerms(["2612.01.01.0001.02", "2612.01.01.0001.01", "TBG-0001"]);
    expect(t).toEqual(
      expect.arrayContaining([
        "2612",
        "2612.01",
        "2612.01.01",
        "2612.01.01.0001",
        "2612.01.01.0001.01",
        "2612.01.01.0001.02",
        "0001",
        "TBG-0001",
      ]),
    );
    const p = { code: "2612.01.01.0001.02", codeSearch: t };
    expect(matchesCode(p, "0001")).toBe(true);
    expect(matchesCode(p, "2612.01")).toBe(true);
    expect(matchesCode(p, "0001.01")).toBe(true);
    expect(matchesCode(p, "tbg-0001")).toBe(true);
    expect(matchesCode(p, "0002")).toBe(false);
  });
  it("describes a phase-only change compactly", () => {
    expect(describeCodeChange("2612.01.01.0001.04", "2612.01.01.0001.05")).toBe(
      "2612.01.01.0001.04 → .05",
    );
    expect(describeCodeChange("2612.01.01.0001.04", "2611.02.01.0001.04")).toBe(
      "2612.01.01.0001.04 → 2611.02.01.0001.04",
    );
  });
});
