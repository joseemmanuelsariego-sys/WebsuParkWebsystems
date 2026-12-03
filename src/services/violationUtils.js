export const normalizeViolationStatus = (status) =>
  String(status || "pending").trim().toLowerCase();

export const normalizePlateNumber = (plateNumber) =>
  String(plateNumber || "")
    .replace(/[\s-]/g, "")
    .toUpperCase();

// reportId is the user-facing sequential ID. Legacy records without it fall
// back to their primary key so older data stays readable.
export const getReportId = (violation) =>
  String(violation?.reportId || violation?.id || "").trim();

export const getNextViolationId = (violations) => {
  if (!Array.isArray(violations)) {
    throw new TypeError("Violation records must be an array.");
  }

  const highestSequence = violations.reduce((highest, violation) => {
    return [violation?.reportId, violation?.id].reduce((current, value) => {
      const match = /^INC-(\d+)$/i.exec(String(value || "").trim());
      if (!match) return current;

      const sequence = Number(match[1]);
      return Number.isSafeInteger(sequence)
        ? Math.max(current, sequence)
        : current;
    }, highest);
  }, 0);

  if (highestSequence >= Number.MAX_SAFE_INTEGER) {
    throw new Error("The violation ID sequence is exhausted.");
  }

  return `INC-${String(highestSequence + 1).padStart(3, "0")}`;
};

const normalizeText = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const getIncidentDate = (reportedAt) => {
  const date = new Date(reportedAt);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

export const getIncidentSignature = (report) => {
  const plateNumber = normalizePlateNumber(report?.plateNumber);
  const violationType = normalizeText(report?.violationType || report?.type);
  const incidentDate = getIncidentDate(report?.reportedAt);
  const parkingLocation = normalizeText(
    report?.detectedSlot || report?.assignedSlot,
  );

  if (!plateNumber || !violationType || !incidentDate || !parkingLocation) {
    return null;
  }

  return JSON.stringify([
    plateNumber,
    violationType,
    incidentDate,
    parkingLocation,
  ]);
};

const createIncidentIndex = (records) => {
  const recordById = new Map(
    records
      .filter((record) => record && record.id !== undefined)
      .map((record) => [String(record.id), record]),
  );
  const parentById = new Map(
    [...recordById.keys()].map((id) => [id, id]),
  );

  const findRootId = (id) => {
    let currentId = id;
    while (parentById.get(currentId) !== currentId) {
      currentId = parentById.get(currentId);
    }

    let pathId = id;
    while (parentById.get(pathId) !== currentId) {
      const nextId = parentById.get(pathId);
      parentById.set(pathId, currentId);
      pathId = nextId;
    }

    return currentId;
  };

  const joinGroups = (leftId, rightId) => {
    const leftRoot = findRootId(leftId);
    const rightRoot = findRootId(rightId);
    if (leftRoot !== rightRoot) parentById.set(leftRoot, rightRoot);
  };

  for (const report of records) {
    const reportId = String(report?.id);
    const duplicateId = String(report?.duplicateOf || "");
    if (parentById.has(reportId) && parentById.has(duplicateId)) {
      joinGroups(reportId, duplicateId);
    }
  }

  const firstReportBySignature = new Map();
  for (const report of records) {
    const signature = getIncidentSignature(report);
    const reportId = String(report?.id);
    if (!signature || !parentById.has(reportId)) continue;

    const firstReportId = firstReportBySignature.get(signature);
    if (firstReportId) {
      joinGroups(reportId, firstReportId);
    } else {
      firstReportBySignature.set(signature, reportId);
    }
  }

  return {
    getCanonicalReport(report) {
      const reportId = String(report?.id);
      const rootId = parentById.has(reportId)
        ? findRootId(reportId)
        : reportId;
      return recordById.get(rootId) || report;
    },
    getKey(report) {
      const reportId = String(report?.id);
      if (parentById.has(reportId)) {
        return `group:${findRootId(reportId)}`;
      }

      const signature = getIncidentSignature(report);
      return signature ? `incident:${signature}` : `report:${reportId}`;
    },
  };
};

const getReportTimestamp = (report) => {
  const timestamp = new Date(report.reviewedAt || report.reportedAt).getTime();
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp;
};

const getConfirmedIncidents = (plateNumber, records, incidentIndex) => {
  const normalizedPlate = normalizePlateNumber(plateNumber);
  const groups = new Map();

  for (const report of records) {
    if (normalizeViolationStatus(report.status) !== "confirmed") continue;

    const root = incidentIndex.getCanonicalReport(report);
    if (normalizePlateNumber(root.plateNumber) !== normalizedPlate) continue;

    const key = incidentIndex.getKey(report);
    const timestamp = getReportTimestamp(report);
    const existing = groups.get(key);

    if (!existing || timestamp < existing.timestamp) {
      groups.set(key, { key, timestamp });
    }
  }

  return [...groups.values()].sort(
    (left, right) =>
      left.timestamp - right.timestamp || left.key.localeCompare(right.key),
  );
};

const getOrdinal = (number) => {
  if (number === 1) return "first";
  if (number === 2) return "second";
  if (number === 3) return "third";

  const lastTwoDigits = number % 100;
  const suffix =
    lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? "th"
      : number % 10 === 1
        ? "st"
        : number % 10 === 2
          ? "nd"
          : number % 10 === 3
            ? "rd"
            : "th";

  return `${number}${suffix}`;
};

export const getOffenseClassification = (report, records = []) => {
  if (!report || normalizeViolationStatus(report.status) === "rejected") {
    return { number: null, label: "Not counted", isProvisional: false };
  }

  const allRecords = Array.isArray(records) ? records : [];
  const incidentIndex = createIncidentIndex(allRecords);
  const root = incidentIndex.getCanonicalReport(report);
  const plateNumber = root.plateNumber || report.plateNumber;

  if (!normalizePlateNumber(plateNumber)) {
    return { number: null, label: "Unable to classify", isProvisional: false };
  }

  const confirmedIncidents = getConfirmedIncidents(
    plateNumber,
    allRecords,
    incidentIndex,
  );
  const reportKey = incidentIndex.getKey(report);
  const confirmedIndex = confirmedIncidents.findIndex(
    (incident) => incident.key === reportKey,
  );

  if (confirmedIndex !== -1) {
    const ordinal = getOrdinal(confirmedIndex + 1);
    return {
      number: confirmedIndex + 1,
      label:
        normalizeViolationStatus(report.status) === "pending"
          ? `Same incident as ${ordinal} offense`
          : `${ordinal[0].toUpperCase()}${ordinal.slice(1)} offense`,
      isProvisional: false,
    };
  }

  if (normalizeViolationStatus(report.status) !== "pending") {
    return { number: null, label: "Not counted", isProvisional: false };
  }

  const number = confirmedIncidents.length + 1;
  return {
    number,
    label: `Potential ${getOrdinal(number)} offense`,
    isProvisional: true,
  };
};
