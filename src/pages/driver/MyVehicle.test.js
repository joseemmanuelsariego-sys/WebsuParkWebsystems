import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import MyVehicle from "./MyVehicle";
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
    assignedSlot: "P-2-01",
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
  },
];

describe("MyVehicle", () => {
  const originalConfirm = window.confirm;

  beforeEach(() => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Juan Dela Cruz" },
      loading: false,
    });
    api.get.mockResolvedValue({ data: vehicles });
    api.patch.mockResolvedValue({
      data: { ...vehicles[1], plateNumber: "NEW-1234" },
    });
    window.confirm = jest.fn(() => true);
  });

  afterEach(() => {
    window.confirm = originalConfirm;
    jest.clearAllMocks();
  });

  test("loads and updates only the signed-in driver's permitted fields", async () => {
    render(<MyVehicle />);

    expect(await screen.findByText("Juan Dela Cruz")).toBeInTheDocument();
    expect(screen.queryByText("XYZ-5678")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /edit details/i }));
    fireEvent.change(screen.getByLabelText("Plate Number"), {
      target: { value: "NEW-1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/vehicles/V001", {
        plateNumber: "NEW-1234",
        vehicleType: "Toyota Vios",
        color: "White",
      });
    });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Vehicle information updated successfully."),
    ).toBeInTheDocument();
  });

  test("rejects a plate number already assigned to another vehicle", async () => {
    render(<MyVehicle />);

    await screen.findByText("Juan Dela Cruz");
    fireEvent.click(screen.getByRole("button", { name: /edit details/i }));
    fireEvent.change(screen.getByLabelText("Plate Number"), {
      target: { value: "XYZ5678" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    expect(
      await screen.findByText("That plate number is already registered."),
    ).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("does not display another driver's vehicle for the current profile", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Not Juan Dela Cruz" },
      loading: false,
    });

    render(<MyVehicle />);

    expect(await screen.findByText("No Vehicle Registered")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit details/i })).toBeNull();
  });
});
