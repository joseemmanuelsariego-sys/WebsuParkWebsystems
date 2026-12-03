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
    id: "bLFjyM7OwQA",
    reportId: "INC-100",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    violationType: "Wrong Parking Area",
    assignedSlot: "P-1-01",
    detectedSlot: "P-1-02",
    severity: "high",
    reportedAt: "2026-11-26T10:00:00.000Z",
    status: "pending",
  },
  {
    id: "-w3_JGtO-Pk",
    reportId: "INC-101",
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
      data: { ...reports[1], duplicateOf: reports[0].id },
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
      target: { value: reports[0].id },
    });
    fireEvent.click(screen.getByRole("button", { name: /save merge/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        `/violations/${reports[1].id}`,
        {
          duplicateOf: reports[0].id,
        },
      );
    });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Report INC-101 was merged into INC-100."),
    ).toBeInTheDocument();
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty("status");
    expect(api.get).toHaveBeenCalledWith("/violations");
  });

  test("keeps the Report ID when an Admin confirms a violation", async () => {
    api.patch.mockImplementation(async (_path, data) => ({
      data: { ...reports[0], ...data },
    }));

    render(<ViolationRecords />);

    const reportRow = await screen.findByRole("row", { name: /INC-100/ });
    fireEvent.click(within(reportRow).getByRole("button", { name: /view/i }));

    expect(
      screen.getByRole("heading", { name: "INC-100" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /confirm violation/i }),
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        `/violations/${reports[0].id}`,
        {
          status: "confirmed",
          reviewedAt: expect.any(String),
        },
      );
    });

    expect(
      screen.getByRole("heading", { name: "INC-100" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(reports[0].id),
    ).not.toBeInTheDocument();
  });
});
