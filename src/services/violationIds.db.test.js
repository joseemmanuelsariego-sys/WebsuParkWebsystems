import fs from "fs";
import path from "path";

const dbPath = path.resolve(__dirname, "../../mock-api/db.json");
const db = JSON.parse(fs.readFileSync(dbPath, "utf8"));
const violations = db.violations;

const reportSequence = (reportId) => {
  const match = /^INC-(\d+)$/.exec(reportId);
  return match ? Number(match[1]) : null;
};

describe("violation report IDs in mock-api/db.json", () => {
  test("every violation has a unique sequential INC-xxx report ID", () => {
    const sequences = violations.map((violation) => {
      expect(violation.reportId).toMatch(/^INC-\d+$/);
      return reportSequence(violation.reportId);
    });

    expect(new Set(violations.map((violation) => violation.reportId)).size).toBe(
      violations.length,
    );
    expect(sequences).toEqual(
      violations.map((_, index) => index + 1),
    );
    expect(violations[0].reportId).toBe("INC-001");
  });

  test("keeps internal primary keys unique and separate from the report order", () => {
    const ids = violations.map((violation) => violation.id);

    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("stores records oldest first by reportedAt", () => {
    const timestamps = violations.map(
      (violation) => violation.reportedAt || "",
    );

    expect(timestamps).toEqual([...timestamps].sort());
  });
});
