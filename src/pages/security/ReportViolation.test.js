import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    plateNumber: "ABC1234",
    violationType: "Blocking Access",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-04",
    reportedAt: "2026-11-29T10:00:00.000Z",
    status: "pending",
  },
  {
    id: "INC-003",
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
    // json-server v1 replaces the submitted INC-xxx id with its own id.
    api.post.mockImplementation(async (_path, data) => ({
      data: { ...data, id: "serverGeneratedId" },
    }));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("submits a pending report without severity and shows the provisional offense", async () => {
    render(<ReportViolation />);

    fireEvent.change(await screen.findByPlaceholderText("Example: ABC-1234"), {
      target: { value: "ABC-1234" },
    });
    fireEvent.change(screen.getByPlaceholderText("Example: P-1-02"), {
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
          id: "INC-004",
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
    expect(api.post.mock.calls[0][1]).not.toHaveProperty("severity");
    expect(
      await screen.findByText(
        "Report submitted and awaiting Admin review. If confirmed, this would be a second offense.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Violation Severity"),
    ).not.toBeInTheDocument();
  });
});
