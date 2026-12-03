const {
  getHighestVehicleSequence,
  getNextVehicleId,
} = require("../../mock-api/vehicleIds.cjs");

describe("vehicle ID sequence", () => {
  test("uses the greatest valid sequential ID and ignores malformed IDs", () => {
    const vehicles = [
      { id: "V001" },
      { id: "V014" },
      { id: "random-id-99" },
      { id: "V15" },
      { id: "v999" },
      { id: "V99999999999999999999" },
    ];

    expect(getHighestVehicleSequence(vehicles)).toBe(14);
    expect(getNextVehicleId(vehicles, 0)).toEqual({ id: "V015", sequence: 15 });
  });

  test("does not reuse an ID after the highest vehicle was deleted", () => {
    expect(getNextVehicleId([{ id: "V013" }], 14)).toEqual({
      id: "V015",
      sequence: 15,
    });
  });

  test("keeps consecutive registrations unique", () => {
    const first = getNextVehicleId([{ id: "V014" }], 14);
    const second = getNextVehicleId(
      [{ id: "V014" }, { id: first.id }],
      first.sequence,
    );

    expect(first.id).toBe("V015");
    expect(second.id).toBe("V016");
  });
});
