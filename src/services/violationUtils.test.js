import {
  getNextViolationId,
  getReportId,
  getIncidentSignature,
  getOffenseClassification,
} from "./violationUtils";

describe("violation report IDs", () => {
  test("starts at INC-001 when there are no reports", () => {
    expect(getNextViolationId([])).toBe("INC-001");
  });

  test("increments the highest sequential ID and ignores legacy IDs", () => {
    expect(
      getNextViolationId([
        { id: "INC-001" },
        { id: "INC-003" },
        { id: "legacy-report-id" },
      ]),
    ).toBe("INC-004");
  });

  test("uses reportId when the primary key is a generated string", () => {
    expect(
      getNextViolationId([
        { id: "legacy-id", reportId: "INC-014" },
        { id: "INC-002", reportId: "INC-002" },
      ]),
    ).toBe("INC-015");
  });

  test("handles missing or malformed IDs safely", () => {
    expect(
      getNextViolationId([
        {},
        { id: null },
        { id: "INC-not-a-number" },
        { id: "legacy-id", reportId: "" },
      ]),
    ).toBe("INC-001");
  });

  test("getReportId prefers the sequential report ID and falls back to the primary key", () => {
    expect(getReportId({ id: "legacy-id", reportId: "INC-007" })).toBe(
      "INC-007",
    );
    expect(getReportId({ id: "INC-003" })).toBe("INC-003");
    expect(getReportId(null)).toBe("");
  });
});

describe("violation offense classification", () => {
  test("normalizes the four incident signature fields", () => {
    const firstReport = {
      plateNumber: "ab c-1234",
      violationType: "  Wrong   Parking Area ",
      detectedSlot: " p-1-02 ",
      reportedAt: "2026-11-26T01:00:00.000Z",
    };
    const duplicateReport = {
      plateNumber: "ABC1234",
      violationType: "wrong parking area",
      detectedSlot: "P-1-02",
      reportedAt: "2026-11-26T22:00:00.000Z",
    };

    expect(getIncidentSignature(firstReport)).toBe(
      getIncidentSignature(duplicateReport),
    );
  });

  test("counts confirmed incidents only and gives pending reports a provisional number", () => {
    const confirmedReport = {
      id: "INC-1",
      plateNumber: "ABC-1234",
      violationType: "Wrong Parking Area",
      detectedSlot: "P-1-02",
      reportedAt: "2026-11-25T10:00:00.000Z",
      reviewedAt: "2026-11-25T11:00:00.000Z",
      status: "confirmed",
    };
    const pendingReport = {
      id: "INC-2",
      plateNumber: "ABC1234",
      violationType: "Unauthorized Parking",
      detectedSlot: "P-1-03",
      reportedAt: "2026-11-26T10:00:00.000Z",
      status: "pending",
    };
    const rejectedReport = {
      id: "INC-3",
      plateNumber: "ABC1234",
      violationType: "Blocking Access",
      detectedSlot: "P-1-04",
      reportedAt: "2026-11-26T11:00:00.000Z",
      status: "rejected",
    };
    const records = [confirmedReport, pendingReport, rejectedReport];

    expect(getOffenseClassification(confirmedReport, records)).toEqual({
      number: 1,
      label: "First offense",
      isProvisional: false,
    });
    expect(getOffenseClassification(pendingReport, records)).toEqual({
      number: 2,
      label: "Potential second offense",
      isProvisional: true,
    });
    expect(getOffenseClassification(rejectedReport, records)).toEqual({
      number: null,
      label: "Not counted",
      isProvisional: false,
    });
  });

  test("counts identical confirmed reports as one offense", () => {
    const firstReport = {
      id: "INC-1",
      plateNumber: "ABC-1234",
      violationType: "Wrong Parking Area",
      detectedSlot: "P-1-02",
      reportedAt: "2026-11-26T10:00:00.000Z",
      reviewedAt: "2026-11-26T10:30:00.000Z",
      status: "confirmed",
    };
    const duplicateReport = {
      ...firstReport,
      id: "INC-2",
      plateNumber: "ABC1234",
      reportedAt: "2026-11-26T10:10:00.000Z",
      reviewedAt: "2026-11-26T10:40:00.000Z",
    };
    const nextReport = {
      ...firstReport,
      id: "INC-3",
      violationType: "Blocking Access",
      reportedAt: "2026-11-26T10:50:00.000Z",
      reviewedAt: "2026-11-26T11:00:00.000Z",
    };
    const records = [firstReport, duplicateReport, nextReport];

    expect(getOffenseClassification(duplicateReport, records).number).toBe(1);
    expect(getOffenseClassification(nextReport, records)).toEqual({
      number: 2,
      label: "Second offense",
      isProvisional: false,
    });
  });

  test("uses admin duplicate links to merge records with different signatures", () => {
    const primaryReport = {
      id: "INC-1",
      plateNumber: "ABC-1234",
      violationType: "Wrong Parking Area",
      detectedSlot: "P-1-02",
      reportedAt: "2026-11-26T10:00:00.000Z",
      reviewedAt: "2026-11-26T10:30:00.000Z",
      status: "confirmed",
    };
    const mergedReport = {
      ...primaryReport,
      id: "INC-2",
      detectedSlot: "P-1-03",
      duplicateOf: "INC-1",
      reportedAt: "2026-11-26T10:10:00.000Z",
      reviewedAt: "2026-11-26T10:40:00.000Z",
    };

    expect(
      getOffenseClassification(mergedReport, [primaryReport, mergedReport]),
    ).toEqual({
      number: 1,
      label: "First offense",
      isProvisional: false,
    });
  });
});
