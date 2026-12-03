import { render, screen } from "@testing-library/react";
import DriverDashboard from "./DriverDashboard";
import useAuth from "../../hooks/useAuth";
import api from "../../services/api";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock("../../hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("../../services/authService", () => ({
  logoutUser: jest.fn(),
}));

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

const vehicles = [
  {
    id: "V001",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    vehicleType: "Toyota Vios",
    color: "White",
    passType: "Student",
    passNumber: "S124",
    assignedSlot: "P-1-01",
    assignedArea: "P-1",
    status: "active",
  },
  {
    id: "V002",
    plateNumber: "XYZ-5678",
    driverName: "Maria Santos",
    vehicleType: "Honda City",
    color: "Silver",
    passType: "Employee",
    passNumber: "E123",
    assignedSlot: "P-2-01",
    assignedArea: "P-2",
    status: "active",
  },
];

describe("DriverDashboard", () => {
  beforeEach(() => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Maria Santos" },
      loading: false,
    });
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/parkingAreas") return Promise.resolve({ data: [] });
      if (path === "/notifications") return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("shows the vehicle belonging to the signed-in driver, not the first record", async () => {
    render(<DriverDashboard />);

    expect(
      await screen.findByRole("heading", {
        name: "Welcome back, Maria Santos!",
      }),
    ).toBeInTheDocument();
    expect(await screen.findAllByText("XYZ-5678")).toHaveLength(2);
    expect(screen.getByText("Honda City")).toBeInTheDocument();
    expect(screen.queryByText("ABC-1234")).not.toBeInTheDocument();
  });

  test("does not show a vehicle when the signed-in driver has no match", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Unregistered Driver" },
      loading: false,
    });

    render(<DriverDashboard />);

    expect(
      await screen.findByText("No vehicle information is available."),
    ).toBeInTheDocument();
    expect(screen.queryByText("ABC-1234")).not.toBeInTheDocument();
    expect(screen.queryByText("XYZ-5678")).not.toBeInTheDocument();
  });
});
