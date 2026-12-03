import { render, screen } from "@testing-library/react";
import AdminDashboard from "./AdminDashboard";
import api from "../../services/api";

jest.mock("react-router-dom", () => ({
  NavLink: ({ to, children, className, ...props }) => (
    <a href={to} className={className} {...props}>
      {children}
    </a>
  ),
}));

jest.mock("../../components/admin/AdminSidebar", () => () => null);

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

describe("AdminDashboard renewal requests", () => {
  beforeEach(() => {
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") {
        return Promise.resolve({
          data: [
            {
              id: "V001",
              plateNumber: "ABC-1234",
              driverName: "Juan Dela Cruz",
              vehicleType: "Toyota Vios",
              color: "White",
              renewalStatus: "Pending",
              renewalRequest: {
                status: "Pending",
                requestedAt: "2026-11-30T08:00:00.000Z",
                requestedDetails: {
                  plateNumber: "NEW-9876",
                  vehicleType: "Honda Civic",
                  color: "Blue",
                  renewalNotes: "Please review my updated vehicle.",
                },
              },
            },
          ],
        });
      }
      if (path === "/violations") {
        return Promise.resolve({
          data: [
            {
              id: "bLFjyM7OwQA",
              reportId: "INC-100",
              plateNumber: "ABC-1234",
              violationType: "Wrong Parking Area",
              severity: "high",
              status: "confirmed",
            },
          ],
        });
      }

      return Promise.resolve({ data: [] });
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("notifies admins about pending requests and shows submitted details", async () => {
    render(<AdminDashboard />);

    expect(
      await screen.findByRole("heading", { name: "Pass Renewal Requests" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Juan Dela Cruz")).toBeInTheDocument();
    expect(
      screen.getByText(/Requested vehicle: NEW-9876 · Honda Civic · Blue/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Driver note: Please review my updated vehicle."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review in Vehicle Database" }),
    ).toHaveAttribute("href", "/admin/vehicles");
    expect(screen.queryByText("Severity")).not.toBeInTheDocument();
    expect(screen.queryByText("high")).not.toBeInTheDocument();
    expect(await screen.findByText("INC-100")).toBeInTheDocument();
    expect(screen.queryByText("bLFjyM7OwQA")).not.toBeInTheDocument();
  });
});
