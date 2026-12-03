import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ProtectedRoute, PublicOnlyRoute } from "./ProtectedRoute";
import useAuth from "../hooks/useAuth";

jest.mock("../hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/" element={<div>Login Page</div>} />
          <Route path="/login" element={<div>Login Page</div>} />
        </Route>

        <Route element={<ProtectedRoute allowedRole="driver" />}>
          <Route path="/driver" element={<div>Driver Dashboard</div>} />
          <Route path="/driver/parking" element={<div>Driver Parking</div>} />
        </Route>

        <Route element={<ProtectedRoute allowedRole="security" />}>
          <Route path="/security" element={<div>Security Dashboard</div>} />
        </Route>

        <Route element={<ProtectedRoute allowedRole="admin" />}>
          <Route path="/admin" element={<div>Admin Dashboard</div>} />
          <Route path="/admin/vehicles" element={<div>Vehicle Database</div>} />
          <Route path="/campus-map" element={<div>Campus Map</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

const setUser = (role) => {
  useAuth.mockReturnValue({
    user: role ? { role } : null,
    loading: false,
  });
};

describe("role-based route protection", () => {
  test.each([
    ["/driver", "Login Page"],
    ["/security", "Login Page"],
    ["/admin", "Login Page"],
    ["/campus-map", "Login Page"],
  ])(
    "redirects an unauthenticated user from %s to the login page",
    async (path, expectedText) => {
      setUser(null);
      renderAt(path);

      expect(await screen.findByText(expectedText)).toBeInTheDocument();
    },
  );

  test("shows a loading state instead of redirecting while auth is loading", () => {
    useAuth.mockReturnValue({ user: null, loading: true });
    renderAt("/admin");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your session...",
    );
    expect(screen.queryByText("Login Page")).not.toBeInTheDocument();
  });

  test("allows a driver to access driver pages", () => {
    setUser("driver");
    renderAt("/driver/parking");

    expect(screen.getByText("Driver Parking")).toBeInTheDocument();
  });

  test("redirects a driver away from an admin page to the driver dashboard", async () => {
    setUser("driver");
    renderAt("/admin");

    expect(await screen.findByText("Driver Dashboard")).toBeInTheDocument();
  });

  test("redirects a security user away from a driver page to the security dashboard", async () => {
    setUser("security");
    renderAt("/driver");

    expect(await screen.findByText("Security Dashboard")).toBeInTheDocument();
  });

  test("redirects an admin away from a security page to the admin dashboard", async () => {
    setUser("admin");
    renderAt("/security");

    expect(await screen.findByText("Admin Dashboard")).toBeInTheDocument();
  });

  test("allows an admin to access admin pages and the campus map", () => {
    setUser("admin");

    const { unmount } = renderAt("/admin/vehicles");
    expect(screen.getByText("Vehicle Database")).toBeInTheDocument();
    unmount();

    renderAt("/campus-map");
    expect(screen.getByText("Campus Map")).toBeInTheDocument();
  });

  test("redirects an authenticated user from the login page to their dashboard", async () => {
    setUser("driver");
    renderAt("/login");

    expect(await screen.findByText("Driver Dashboard")).toBeInTheDocument();
  });

  test("keeps a signed-in driver on a protected page after a remount", () => {
    setUser("driver");

    const view = renderAt("/driver/parking");
    expect(screen.getByText("Driver Parking")).toBeInTheDocument();
    view.unmount();

    renderAt("/driver/parking");
    expect(screen.getByText("Driver Parking")).toBeInTheDocument();
  });
});
