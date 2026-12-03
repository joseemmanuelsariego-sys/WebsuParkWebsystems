import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import ReportViolation from "./ReportViolation";
import api from "../../services/api";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const vehicles = [
  {
    id: "V001",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    assignedSlot: "P-1-01",
  },
];

const parkingSlots = [
  { id: "P-1-01", slotNumber: "P-1-01", vehicleId: "V001" },
  { id: "P-1-02", slotNumber: "P-1-02", vehicleId: "V001" },
];

const violationHistory = [
  {
    id: "INC-001",
    reportId: "INC-001",
    plateNumber: "ABC-1234",
    violationType: "Wrong Parking Area",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-03",
    reportedAt: "2026-11-28T10:00:00.000Z",
    reviewedAt: "2026-11-28T10:30:00.000Z",
    status: "confirmed",
  },
  {
    id: "INC-002",
    reportId: "INC-002",
    plateNumber: "ABC1234",
    violationType: "Blocking Access",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-04",
    reportedAt: "2026-11-29T10:00:00.000Z",
    status: "pending",
  },
  {
    id: "INC-003",
    reportId: "INC-003",
    plateNumber: "ABC1234",
    violationType: "Unauthorized Parking",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-05",
    reportedAt: "2026-11-29T11:00:00.000Z",
    status: "rejected",
  },
];

describe("ReportViolation", () => {
  beforeEach(() => {
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/parkingSlots") return Promise.resolve({ data: parkingSlots });
      if (path === "/violations") {
        return Promise.resolve({ data: violationHistory });
      }
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });
    // json-server v1 generates the primary key while preserving reportId.
    api.post.mockImplementation(async (_path, data) => ({
      data: { ...data, id: "serverGeneratedId" },
    }));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const waitForFormData = () =>
    waitFor(() =>
      expect(screen.getByLabelText("Detected Parking Slot")).not.toBeDisabled(),
    );

  test("submits a pending report without severity and shows the provisional offense", async () => {
    render(<ReportViolation />);

    await waitForFormData();

    fireEvent.change(screen.getByLabelText("Vehicle Plate Number"), {
      target: { value: "ABC-1234" },
    });
    fireEvent.change(screen.getByLabelText("Detected Parking Slot"), {
      target: { value: "P-1-02" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("Describe the parking violation..."),
      { target: { value: "Vehicle parked in an unauthorized slot." } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /submit violation report/i }),
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/violations",
        expect.objectContaining({
          reportId: "INC-004",
          vehicleId: "V001",
          plateNumber: "ABC-1234",
          violationType: "Wrong Parking Area",
          assignedSlot: "P-1-01",
          detectedSlot: "P-1-02",
          status: "pending",
        }),
      );
    });

    expect(api.get).toHaveBeenCalledTimes(3);
    expect(api.post.mock.calls[0][1]).not.toHaveProperty("id");
    expect(api.post.mock.calls[0][1]).not.toHaveProperty("severity");
    expect(
      await screen.findByText(
        "Report INC-004 submitted and awaiting Admin review. If confirmed, this would be a second offense.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Violation Severity"),
    ).not.toBeInTheDocument();
  });

  test("does not create a second report when submit is clicked twice", async () => {
    render(<ReportViolation />);

    await waitForFormData();

    fireEvent.change(screen.getByLabelText("Vehicle Plate Number"), {
      target: { value: "ABC-1234" },
    });
    fireEvent.change(screen.getByLabelText("Detected Parking Slot"), {
      target: { value: "P-1-02" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("Describe the parking violation..."),
      { target: { value: "Duplicate click test." } },
    );

    const submitButton = screen.getByRole("button", {
      name: /submit violation report/i,
    });
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    await screen.findByText(/Report INC-004 submitted/);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  test("renders both parking slot fields as dropdowns from parkingSlots", async () => {
    render(<ReportViolation />);

    await waitForFormData();

    const assignedSlot = screen.getByLabelText("Assigned Parking Slot");
    const detectedSlot = screen.getByLabelText("Detected Parking Slot");

    expect(assignedSlot.tagName).toBe("SELECT");
    expect(detectedSlot.tagName).toBe("SELECT");
    expect(assignedSlot).toHaveValue("");
    expect(detectedSlot).toHaveValue("");
    expect(
      within(assignedSlot).getByRole("option", {
        name: "Select Assigned Parking Slot",
      }),
    ).toBeInTheDocument();
    expect(
      within(detectedSlot).getByRole("option", {
        name: "Select Detected Parking Slot",
      }),
    ).toBeInTheDocument();
    expect(
      within(assignedSlot).getByRole("option", { name: "P-1-01" }),
    ).toBeInTheDocument();
    expect(
      within(detectedSlot).getByRole("option", { name: "P-1-02" }),
    ).toBeInTheDocument();
  });

  test("auto-fills the assigned slot and keeps the detected slot independent", async () => {
    render(<ReportViolation />);

    await waitForFormData();

    const assignedSlot = screen.getByLabelText("Assigned Parking Slot");
    const detectedSlot = screen.getByLabelText("Detected Parking Slot");

    fireEvent.change(screen.getByLabelText("Vehicle Plate Number"), {
      target: { value: "ABC-1234" },
    });

    expect(assignedSlot).toHaveValue("P-1-01");
    expect(detectedSlot).toHaveValue("");

    fireEvent.change(detectedSlot, { target: { value: "P-1-02" } });

    expect(assignedSlot).toHaveValue("P-1-01");
    expect(detectedSlot).toHaveValue("P-1-02");
  });

  test("blocks submission when the detected slot is not selected", async () => {
    render(<ReportViolation />);

    await waitForFormData();

    fireEvent.change(screen.getByLabelText("Vehicle Plate Number"), {
      target: { value: "ABC-1234" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("Describe the parking violation..."),
      { target: { value: "Missing detected slot." } },
    );

    fireEvent.submit(
      screen.getByRole("form", { name: "Report violation form" }),
    );

    expect(
      await screen.findByText("Please select the detected parking slot."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  test("shows a message and disables submission when no parking slots exist", async () => {
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/parkingSlots") return Promise.resolve({ data: [] });
      if (path === "/violations") {
        return Promise.resolve({ data: violationHistory });
      }
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });

    render(<ReportViolation />);

    expect(
      await screen.findByText(
        "No parking slots are available. Please contact the administrator.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Assigned Parking Slot")).toBeDisabled();
    expect(screen.getByLabelText("Detected Parking Slot")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /submit violation report/i }),
    ).toBeDisabled();
  });

  test("shows an error and disables submission when parking slots fail to load", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/parkingSlots") {
        return Promise.reject(new Error("parking slot failure"));
      }
      if (path === "/violations") {
        return Promise.resolve({ data: violationHistory });
      }
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });

    render(<ReportViolation />);

    expect(
      await screen.findByText(/Unable to load parking slots/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /submit violation report/i }),
    ).toBeDisabled();

    consoleError.mockRestore();
  });
});
