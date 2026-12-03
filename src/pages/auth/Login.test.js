import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Login from "./Login";
import { loginUser, logoutUser } from "../../services/authService";
import { useNavigate } from "react-router-dom";

jest.mock("react-router-dom", () => ({
  useNavigate: jest.fn(),
}));

jest.mock("../../services/authService", () => ({
  loginUser: jest.fn(),
  logoutUser: jest.fn(),
}));

const fillLoginForm = (role) => {
  fireEvent.change(screen.getByLabelText("Email Address"), {
    target: { value: "user@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "password" },
  });
  fireEvent.change(screen.getByLabelText("Account Role"), {
    target: { value: role },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
};

describe("Login role redirects", () => {
  const navigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useNavigate.mockReturnValue(navigate);
    window.alert = jest.fn();
  });

  test.each([
    ["driver", "/driver"],
    ["security", "/security"],
    ["admin", "/admin"],
  ])("navigates a %s to %s after login", async (role, destination) => {
    loginUser.mockResolvedValue({ role });

    render(<Login />);
    fillLoginForm(role);

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(destination, { replace: true });
    });
  });

  test("signs out when the selected role does not match the account", async () => {
    loginUser.mockResolvedValue({ role: "admin" });
    logoutUser.mockResolvedValue();

    render(<Login />);
    fillLoginForm("driver");

    await waitFor(() => {
      expect(logoutUser).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.getByText("The selected role does not match your registered account."),
    ).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });
});
