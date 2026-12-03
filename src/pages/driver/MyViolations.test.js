import { render, screen } from "@testing-library/react";
import MyViolations from "./MyViolations";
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
  },
  {
    id: "V002",
    plateNumber: "XYZ-5678",
    driverName: "Maria Santos",
  },
];

const violations = [
  {
    id: "1JjBHJtvmRA",
    reportId: "INC-005",
    vehicleId: "V002",
    plateNumber: "XYZ-5678",
    driverName: "Maria Santos",
    violationType: "Blocking Access",
    status: "pending",
  },
  {
    id: "puqsNbRwBCE",
    reportId: "INC-006",
    vehicleId: "V002",
    plateNumber: "XYZ-5678",
    violationType: "Wrong Parking Area",
    status: "confirmed",
  },
  {
    id: "bLFjyM7OwQA",
    reportId: "INC-012",
    vehicleId: "V001",
    plateNumber: "ABC-1234",
    driverName: "Juan Dela Cruz",
    violationType: "Improper Parking",
    status: "pending",
  },
];

describe("MyViolations driver filtering", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/violations") return Promise.resolve({ data: violations });
      return Promise.resolve({ data: [] });
    });
  });

  test("shows only violations linked to the signed-in driver's vehicles", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Maria Santos" },
      loading: false,
    });

    render(<MyViolations />);

    expect(await screen.findByText("INC-005")).toBeInTheDocument();
    expect(screen.getByText("INC-006")).toBeInTheDocument();
    expect(screen.queryByText("INC-012")).not.toBeInTheDocument();
    expect(screen.queryByText("1JjBHJtvmRA")).not.toBeInTheDocument();
  });

  test("uses the violationType field and styles confirmed records as resolved", async () => {
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Maria Santos" },
      loading: false,
    });

    render(<MyViolations />);

    expect(await screen.findByText("Blocking Access")).toBeInTheDocument();
    expect(screen.getByText("confirmed")).toHaveClass("violation-resolved");
  });
});
