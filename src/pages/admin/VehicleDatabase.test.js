import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import VehicleDatabase from "./VehicleDatabase";
import api from "../../services/api";
import useAuth from "../../hooks/useAuth";

const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

jest.mock("../../components/admin/AdminSidebar", () => () => null);

jest.mock("../../hooks/useAuth", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("../../services/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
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
    passCode: "S124",
    assignedArea: "P-1",
    assignedSlot: "P-1-01",
    status: "active",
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
];

const parkingSlots = [
  {
    id: "P-1-01",
    slotNumber: "P-1-01",
    status: "occupied",
    vehicleId: "V001",
  },
];

const violations = [
  { id: "INC-001", vehicleId: "V001", plateNumber: "ABC-1234" },
];

const entranceLogs = [
  { id: "LOG-001", vehicleId: "V001", plateNumber: "ABC-1234" },
];

const fillVehicleForm = ({ plateNumber = "EFG-5678", passCode = "E127" } = {}) => {
  fireEvent.change(screen.getByLabelText(/Driver Name/), {
    target: { value: "Alex Rivera" },
  });
  fireEvent.change(screen.getByLabelText(/Plate Number/), {
    target: { value: plateNumber },
  });
  fireEvent.change(screen.getByLabelText(/Vehicle Model/), {
    target: { value: "Honda City" },
  });
  fireEvent.change(screen.getByLabelText(/Color/), {
    target: { value: "Blue" },
  });
  fireEvent.change(screen.getByLabelText(/Pass Type/), {
    target: { value: "Employee" },
  });
  fireEvent.change(screen.getByLabelText(/Pass Number/), {
    target: { value: passCode },
  });
  fireEvent.change(screen.getByLabelText(/Pass Code/), {
    target: { value: passCode },
  });
};

describe("VehicleDatabase", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    useAuth.mockReturnValue({
      user: { uid: "admin-1", role: "admin", name: "Head Security" },
      loading: false,
    });
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicles });
      if (path === "/parkingSlots") return Promise.resolve({ data: parkingSlots });
      if (path === "/violations") return Promise.resolve({ data: violations });
      if (path === "/entranceLogs") return Promise.resolve({ data: entranceLogs });
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });
    api.post.mockImplementation(async (_path, data) => ({
      data: { ...data, id: "V002" },
    }));
    api.patch.mockImplementation(async (path, data) => {
      if (path.startsWith("/parkingSlots/")) {
        return { data: { ...parkingSlots[0], ...data } };
      }
      if (path.startsWith("/vehicles/")) {
        return { data: { ...vehicles[0], ...data } };
      }

      return { data: { id: path.split("/").pop(), ...data } };
    });
    api.delete.mockResolvedValue({ data: vehicles[0] });
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  test("uses the server-assigned vehicle ID and an unassigned parking slot", async () => {
    const vehicleRecords = [
      ...vehicles,
      {
        id: "V003",
        plateNumber: "XYZ-7890",
        driverName: "Taylor Green",
        vehicleType: "Honda Civic",
        color: "Silver",
        passType: "Student",
        passNumber: "S128",
        passCode: "S128",
        status: "active",
      },
    ];
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") return Promise.resolve({ data: vehicleRecords });
      if (path === "/parkingSlots") return Promise.resolve({ data: parkingSlots });
      if (path === "/violations") return Promise.resolve({ data: violations });
      if (path === "/entranceLogs") return Promise.resolve({ data: entranceLogs });
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });
    api.post.mockImplementation(async (_path, data) => ({
      data: { ...data, id: "V004" },
    }));
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Add Vehicle" }));
    fillVehicleForm();
    fireEvent.click(screen.getByRole("button", { name: "Register Vehicle" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/vehicles",
        expect.objectContaining({
          plateNumber: "EFG-5678",
          driverName: "Alex Rivera",
          passType: "Employee",
          passNumber: "E127",
          passCode: "E127",
          assignedArea: "None",
          assignedSlot: "None",
        }),
      );
    });
    expect(api.post.mock.calls[0][1]).not.toHaveProperty("id");
    expect(await screen.findByText("EFG-5678")).toBeInTheDocument();
    const vehicleRows = screen.getAllByRole("row");
    expect(within(vehicleRows[1]).getByText("V001")).toBeInTheDocument();
    expect(within(vehicleRows[2]).getByText("V003")).toBeInTheDocument();
    expect(within(vehicleRows[3]).getByText("V004")).toBeInTheDocument();
    expect(within(vehicleRows[3]).getByText("EFG-5678")).toBeInTheDocument();
  });

  test("ignores repeated submits while vehicle creation is pending", async () => {
    let finishCreate;
    api.post.mockImplementation(
      (_path, data) =>
        new Promise((resolve) => {
          finishCreate = () => resolve({ data: { ...data, id: "V002" } });
        }),
    );
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Add Vehicle" }));
    fillVehicleForm();
    const form = screen.getByRole("form", { name: "Register Vehicle" });
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    finishCreate();
    expect(await screen.findByText("V002")).toBeInTheDocument();
  });

  test("rejects duplicate plate numbers and pass codes", async () => {
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Add Vehicle" }));
    fillVehicleForm({ plateNumber: "abc 1234" });
    fireEvent.click(screen.getByRole("button", { name: "Register Vehicle" }));

    expect(
      await screen.findByText("That plate number is already registered."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Plate Number/), {
      target: { value: "HIJ-6789" },
    });
    fireEvent.change(screen.getByLabelText(/Pass Type/), {
      target: { value: "Student" },
    });
    fireEvent.change(screen.getByLabelText(/Pass Number/), {
      target: { value: "S125" },
    });
    fireEvent.change(screen.getByLabelText(/Pass Code/), {
      target: { value: "S124" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Register Vehicle" }));

    expect(
      await screen.findByText(
        "That pass number or pass code is already registered.",
      ),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  test("rechecks current records before saving to catch newly registered duplicates", async () => {
    let vehicleReadCount = 0;
    api.get.mockImplementation((path) => {
      if (path === "/vehicles") {
        vehicleReadCount += 1;
        const latestRecords =
          vehicleReadCount === 1
            ? vehicles
            : [
                ...vehicles,
                {
                  id: "V002",
                  plateNumber: "XYZ-5678",
                  passNumber: "E129",
                  passCode: "E129",
                },
              ];
        return Promise.resolve({ data: latestRecords });
      }
      if (path === "/parkingSlots") return Promise.resolve({ data: parkingSlots });
      if (path === "/violations") return Promise.resolve({ data: violations });
      if (path === "/entranceLogs") return Promise.resolve({ data: entranceLogs });
      return Promise.reject(new Error(`Unexpected API path: ${path}`));
    });

    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Add Vehicle" }));
    fillVehicleForm({ plateNumber: "XYZ-5678" });
    fireEvent.click(screen.getByRole("button", { name: "Register Vehicle" }));

    expect(
      await screen.findByText("That plate number is already registered."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  test("updates vehicle fields without changing its parking assignment", async () => {
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Edit ABC-1234" }));
    expect(screen.getByLabelText("Vehicle ID")).toHaveValue("V001");
    expect(screen.getByLabelText("Vehicle ID")).toHaveAttribute("readonly");
    fireEvent.change(screen.getByLabelText(/Color/), {
      target: { value: "Green" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/vehicles/V001",
        expect.objectContaining({ color: "Green" }),
      );
    });
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty("assignedSlot");
    expect(await screen.findByText("Green")).toBeInTheDocument();
  });

  test("filters vehicle records by status", async () => {
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "inactive" },
    });

    expect(await screen.findByText("No vehicle records found.")).toBeInTheDocument();
    expect(screen.queryByText("ABC-1234")).not.toBeInTheDocument();
  });

  test("shows the driver request and approves it with updated pass details", async () => {
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(
      screen.getByRole("button", {
        name: "Review renewal for ABC-1234",
      }),
    );

    expect(await screen.findByText("NEW-9876")).toBeInTheDocument();
    expect(screen.getByText("Honda Civic")).toBeInTheDocument();
    expect(
      screen.getByText("Please review my updated vehicle."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Pass Number *"), {
      target: { value: "S999" },
    });
    fireEvent.change(screen.getByLabelText("Pass Code *"), {
      target: { value: "S999" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Approve & Update Pass" }),
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/vehicles/V001",
        expect.objectContaining({
          plateNumber: "NEW-9876",
          vehicleType: "Honda Civic",
          color: "Blue",
          passNumber: "S999",
          passCode: "S999",
          renewalStatus: "Approved",
          renewalRequest: expect.objectContaining({
            status: "Approved",
          }),
        }),
      );
    });
    expect(
      await screen.findByText(
        "Juan Dela Cruz's renewal was approved and the updated pass details were saved.",
      ),
    ).toBeInTheDocument();
  });

  test("rejects a renewal request without applying the requested vehicle changes", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(
      screen.getByRole("button", {
        name: "Review renewal for ABC-1234",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reject Request" }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/vehicles/V001",
        expect.objectContaining({
          renewalStatus: "Rejected",
          renewalRequest: expect.objectContaining({
            status: "Rejected",
          }),
        }),
      );
    });
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty("plateNumber");
    expect(
      await screen.findByText(
        "Juan Dela Cruz's renewal request was rejected.",
      ),
    ).toBeInTheDocument();
  });

  test("releases assigned slots when deleting but keeps vehicle history", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    render(<VehicleDatabase />);

    await screen.findByText("V001");
    fireEvent.click(screen.getByRole("button", { name: "Delete ABC-1234" }));

    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith("/vehicles/V001"),
    );
    expect(api.patch).toHaveBeenCalledWith("/parkingSlots/P-1-01", {
      status: "available",
      vehicleId: null,
    });
    expect(api.patch).toHaveBeenCalledWith("/violations/INC-001", {
      vehicleId: null,
    });
    expect(api.patch).toHaveBeenCalledWith("/entranceLogs/LOG-001", {
      vehicleId: null,
    });
    expect(api.delete).not.toHaveBeenCalledWith("/violations");
    expect(api.delete).not.toHaveBeenCalledWith("/entranceLogs");
    expect(screen.queryByText("V001")).not.toBeInTheDocument();
  });

  test("redirects non-admin users without loading vehicle data", async () => {
    useAuth.mockReturnValue({
      user: { uid: "driver-1", role: "driver", name: "Driver" },
      loading: false,
    });
    render(<VehicleDatabase />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/login", { replace: true });
    });
    expect(api.get).not.toHaveBeenCalled();
  });
});
