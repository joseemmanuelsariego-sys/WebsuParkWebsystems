const getHighestVehicleSequence = (vehicles) =>
  vehicles.reduce((highest, vehicle) => {
    const match = /^V(\d{3,})$/.exec(String(vehicle?.id ?? "").trim());

    if (!match) return highest;

    const sequence = Number(match[1]);
    return Number.isSafeInteger(sequence) && sequence > 0
      ? Math.max(highest, sequence)
      : highest;
  }, 0);

const getNextVehicleId = (vehicles, storedSequence) => {
  const highestExisting = getHighestVehicleSequence(vehicles);
  const stored =
    Number.isSafeInteger(storedSequence) && storedSequence > 0
      ? storedSequence
      : 0;
  const existingIds = new Set(
    vehicles.map((vehicle) => String(vehicle?.id ?? "")),
  );

  let sequence = Math.max(highestExisting, stored) + 1;
  let id = `V${String(sequence).padStart(3, "0")}`;

  while (existingIds.has(id)) {
    sequence += 1;
    id = `V${String(sequence).padStart(3, "0")}`;
  }

  if (!Number.isSafeInteger(sequence)) {
    throw new Error("The vehicle ID sequence is exhausted.");
  }

  return { id, sequence };
};

module.exports = { getHighestVehicleSequence, getNextVehicleId };
