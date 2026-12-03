import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PassRenewal from "./PassRenewal";
import useAuth from "../../hooks/useAuth";
import api from "../../services/api";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock("../../hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    patch: jest.fn(),
  },
}));

const vehicles = [
  {
    id: "V002",
    plateNumber: "XYZ-5678",
    driverName: "Maria Santos",
    vehicleType: "Honda City",
    color: "Silver",
    passType: "Employee",
    passNumber: "E123",
    status: "active",
  },
  {
    id: "V001",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    vehicleType: "Toyota Vios",
    color: "White",
    passType: "Student",
    passNumber: "S124",
    assignedSlot: "P-1-01",
    status: "active",
    renewalStatus: "Pending",
  },
];

describe("PassRenewal", () => {
  const originalConfirm = window.confirm;

  beforeEach(() => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Juan Dela Cruz" },
      loading: false,
    });
    api.get.mockResolvedValue({ data: vehicles });
    api.patch.mockResolvedValue({
      data: {
        ...vehicles[1],
        renewalStatus: "Pending",
        renewalRequest: {
          status: "Pending",
          requestedDetails: {
            plateNumber: "NEW-1234",
            vehicleType: "Honda Civic",
            color: "Blue",
            renewalNotes: "Please review my renewal.",
          },
        },
      },
    });
    window.confirm = jest.fn(() => true);
  });

  afterEach(() => {
    window.confirm = originalConfirm;
    jest.clearAllMocks();
  });

  test("stores requested vehicle details without applying them before admin review", async () => {
    const vehicleWithoutPendingRequest = {
      ...vehicles[1],
      renewalStatus: undefined,
    };
    api.get.mockResolvedValue({
      data: [vehicles[0], vehicleWithoutPendingRequest],
    });

    render(<PassRenewal />);

    expect(await screen.findByText("S124")).toBeInTheDocument();
    expect(screen.queryByText("E123")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Plate Number"), {
      target: { value: "NEW-1234" },
    });
    fireEvent.change(screen.getByLabelText("Vehicle Model"), {
      target: { value: "Honda Civic" },
    });
    fireEvent.change(screen.getByLabelText("Vehicle Color"), {
      target: { value: "Blue" },
    });
    fireEvent.change(screen.getByLabelText("Renewal notes (optional)"), {
      target: { value: "Please review my renewal." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /submit renewal request/i }),
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/vehicles/V001", {
        renewalStatus: "Pending",
        renewalRequest: expect.objectContaining({
          status: "Pending",
          requestedDetails: {
            plateNumber: "NEW-1234",
            vehicleType: "Honda Civic",
            color: "Blue",
            renewalNotes: "Please review my renewal.",
          },
        }),
      });
    });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(
        "Your renewal request has been submitted for review.",
      ),
    ).toBeInTheDocument();
  });

  test("does not display another driver's pass information", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Not Juan Dela Cruz" },
      loading: false,
    });

    render(<PassRenewal />);

    expect(
      await screen.findByText("No registered vehicle found."),
    ).toBeInTheDocument();
    expect(screen.queryByText("S124")).not.toBeInTheDocument();
  });

  test("rejects a plate number registered to another vehicle", async () => {
    api.get.mockResolvedValue({
      data: [vehicles[0], { ...vehicles[1], renewalStatus: undefined }],
    });

    render(<PassRenewal />);

    await screen.findByText("S124");
    fireEvent.change(screen.getByLabelText("Plate Number"), {
      target: { value: "XYZ5678" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /submit renewal request/i }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("That plate number is already registered.");
    expect(api.patch).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("keeps vehicle fields read-only while a request is pending", async () => {
    render(<PassRenewal />);

    const submitButton = await screen.findByRole("button", {
      name: /request already submitted/i,
    });
    expect(submitButton).toBeDisabled();
    expect(screen.getByLabelText("Plate Number")).toBeDisabled();
    expect(api.patch).not.toHaveBeenCalled();
  });
});
