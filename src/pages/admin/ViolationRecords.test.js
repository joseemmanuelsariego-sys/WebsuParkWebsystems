import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import ViolationRecords from "./ViolationRecords";
import api from "../../services/api";

jest.mock("../../components/admin/AdminSidebar", () => () => null);

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    patch: jest.fn(),
  },
}));

const reports = [
  {
    id: "INC-100",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    violationType: "Wrong Parking Area",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-02",
    severity: "high",
    reportedAt: "2026-11-26T10:00:00.000Z",
    reviewedAt: "2026-11-26T10:30:00.000Z",
    status: "confirmed",
  },
  {
    id: "INC-101",
    plateNumber: "ABC1234",
    driverName: "Juan Dela Cruz",
    violationType: "Wrong Parking Area",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-03",
    reportedAt: "2026-11-26T10:10:00.000Z",
    reviewedAt: "2026-11-26T10:40:00.000Z",
    status: "confirmed",
  },
];

describe("ViolationRecords", () => {
  const originalConfirm = window.confirm;

  beforeEach(() => {
    api.get.mockResolvedValue({ data: reports });
    api.patch.mockResolvedValue({
      data: { ...reports[1], duplicateOf: "INC-100" },
    });
    window.confirm = jest.fn(() => true);
  });

  afterEach(() => {
    window.confirm = originalConfirm;
    jest.clearAllMocks();
  });

  test("does not display report severity in the table or detail view", async () => {
    render(<ViolationRecords />);

    const reportRow = await screen.findByRole("row", { name: /INC-100/ });
    expect(within(reportRow).queryByText("high")).not.toBeInTheDocument();
    expect(within(reportRow).queryByText("Severity")).not.toBeInTheDocument();

    fireEvent.click(within(reportRow).getByRole("button", { name: /view/i }));

    expect(screen.queryByText("Severity")).not.toBeInTheDocument();
    expect(screen.queryByText("high")).not.toBeInTheDocument();
  });

  test("allows Admin to merge duplicate reports without deleting or changing their statuses", async () => {
    render(<ViolationRecords />);

    const reportRow = await screen.findByRole("row", { name: /INC-101/ });
    fireEvent.click(within(reportRow).getByRole("button", { name: /view/i }));

    fireEvent.change(screen.getByLabelText("Primary report"), {
      target: { value: "INC-100" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save merge/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/violations/INC-101", {
        duplicateOf: "INC-100",
      });
    });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Report INC-101 was merged into INC-100."),
    ).toBeInTheDocument();
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty("status");
    expect(api.get).toHaveBeenCalledWith("/violations");
  });
});
