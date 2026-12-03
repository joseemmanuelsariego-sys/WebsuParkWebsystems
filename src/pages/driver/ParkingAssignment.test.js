import { render, screen } from "@testing-library/react";
import ParkingAssignment from "./ParkingAssignment";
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
  },
}));

const vehicles = [
  {
    id: "V001",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    assignedSlot: "P-1-01",
    assignedArea: "P-1",
    passNumber: "S124",
    passType: "Student",
    status: "active",
  },
  {
    id: "V002",
    plateNumber: "XYZ-5678",
    driverName: "Maria Santos",
    assignedSlot: "P-2-01",
    assignedArea: "P-2",
    passNumber: "E123",
    passType: "Employee",
    status: "active",
  },
];

const mockParkingData = () => {
  api.get.mockImplementation((path) => {
    if (path === "/vehicles") return Promise.resolve({ data: vehicles });
    return Promise.resolve({ data: [] });
  });
};

describe("ParkingAssignment driver matching", () => {
  beforeEach(() => {
    api.get.mockReset();
  });

  test("shows the signed-in driver's vehicle instead of the first record", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Maria Santos" },
      loading: false,
    });
    mockParkingData();

    render(<ParkingAssignment />);

    expect(await screen.findByText("P-2-01")).toBeInTheDocument();
    expect(screen.getByText("XYZ-5678")).toBeInTheDocument();
    expect(screen.queryByText("ABC-1234")).not.toBeInTheDocument();
  });

  test("asks for a driver account when no driver is signed in", async () => {
    useAuth.mockReturnValue({ user: null, loading: false });
    mockParkingData();

    render(<ParkingAssignment />);

    expect(
      await screen.findByText(
        "Sign in with a driver account to view parking information.",
      ),
    ).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});
