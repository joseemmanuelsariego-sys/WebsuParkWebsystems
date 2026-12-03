import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useNavigate } from "react-router-dom";

import DriverDashboard from "../pages/driver/DriverDashboard";
import PatrolDashboard from "../pages/security/PatrolDashboard";
import AdminSidebar from "../components/admin/AdminSidebar";
import useAuth from "../hooks/useAuth";
import api from "../services/api";
import { logoutUser } from "../services/authService";

jest.mock("react-router-dom", () => ({
  useNavigate: jest.fn(),
  NavLink: ({ to, children, className }) => (
    <a
      href={to}
      className={
        typeof className === "function"
          ? className({ isActive: false })
          : className
      }
    >
      {children}
    </a>
  ),
}));

jest.mock("../hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("../services/authService", () => ({
  logoutUser: jest.fn(),
}));

jest.mock("../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    patch: jest.fn(),
    post: jest.fn(),
  },
}));

describe("logout navigation for each role", () => {
  const navigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useNavigate.mockReturnValue(navigate);
    logoutUser.mockResolvedValue();
    useAuth.mockReturnValue({
      user: { role: "driver", name: "Maria Santos" },
      loading: false,
    });
    api.get.mockResolvedValue({ data: [] });
  });

  test("driver logout signs out and redirects to login", async () => {
    render(<DriverDashboard />);

    fireEvent.click(await screen.findByRole("button", { name: /sign out/i }));

    await waitFor(() => {
      expect(logoutUser).toHaveBeenCalledTimes(1);
    });
    expect(navigate).toHaveBeenCalledWith("/login", { replace: true });
  });

  test("security logout signs out and redirects to login", async () => {
    render(<PatrolDashboard />);

    fireEvent.click(await screen.findByRole("button", { name: /log out/i }));

    await waitFor(() => {
      expect(logoutUser).toHaveBeenCalledTimes(1);
    });
    expect(navigate).toHaveBeenCalledWith("/login");
  });

  test("admin sidebar logout signs out and redirects to login", async () => {
    render(<AdminSidebar />);

    fireEvent.click(screen.getByRole("button", { name: /log out/i }));

    await waitFor(() => {
      expect(logoutUser).toHaveBeenCalledTimes(1);
    });
    expect(navigate).toHaveBeenCalledWith("/login");
  });
});
