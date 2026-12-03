import { render, screen } from "@testing-library/react";
import App from "./App";
import useAuth from "./hooks/useAuth";

jest.mock("./hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

describe("App routing", () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ user: null, loading: false });
  });

  test("renders the WEBSUPARK login screen", () => {
    renderAt("/login");

    expect(
      screen.getByRole("heading", { name: /welcome back/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in/i }),
    ).toBeInTheDocument();
  });

  test("redirects an unauthenticated visitor away from a protected page", async () => {
    renderAt("/admin/vehicles");

    expect(
      await screen.findByRole("heading", { name: /welcome back/i }),
    ).toBeInTheDocument();
  });
});
