import React, { useCallback, useEffect, useState } from "react";
import {
  CarFront,
  CheckCircle,
  Clock,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import api from "../../services/api";
import AdminSidebar from "../../components/admin/AdminSidebar";

import "./AdminDashboard.css";
import "./VehicleDatabase.css";

const createEmptyForm = () => ({
  driverName: "",
  plateNumber: "",
  vehicleType: "",
  color: "",
  passType: "Student",
  passNumber: "",
  passCode: "",
  status: "active",
});

const normalizePlateNumber = (value) =>
  String(value || "")
    .replace(/[\s-]/g, "")
    .toUpperCase();

const normalizePassCode = (value) =>
  String(value || "")
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .trim();

const passCodePatterns = {
  Student: /^S\d{3}$/,
  Employee: /^E\d{3}$/,
  Parent: /^P\d{3}$/,
  "Drop-off": /^\d{3}$/,
};

const getRenewalRequestDetails = (vehicle) => {
  const requestedDetails = vehicle?.renewalRequest?.requestedDetails || {};

  return {
    plateNumber: requestedDetails.plateNumber || vehicle?.plateNumber || "",
    vehicleType: requestedDetails.vehicleType || vehicle?.vehicleType || "",
    color: requestedDetails.color || vehicle?.color || "",
    renewalNotes:
      typeof requestedDetails.renewalNotes === "string"
        ? requestedDetails.renewalNotes
        : vehicle?.renewalNotes || "",
  };
};

const getNextVehicleId = (vehicles) => {
  const highestSequence = vehicles.reduce((highest, vehicle) => {
    const match = /^V(\d+)$/i.exec(String(vehicle?.id || "").trim());
    if (!match) return highest;

    const sequence = Number(match[1]);
    return Number.isSafeInteger(sequence)
      ? Math.max(highest, sequence)
      : highest;
  }, 0);

  if (highestSequence >= Number.MAX_SAFE_INTEGER) {
    throw new Error("The vehicle ID sequence is exhausted.");
  }

  return `V${String(highestSequence + 1).padStart(3, "0")}`;
};

function VehicleDatabase() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const canManageVehicles = !authLoading && user?.role === "admin";
  const [vehicles, setVehicles] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [formData, setFormData] = useState(createEmptyForm);
  const [formError, setFormError] = useState("");
  const [reviewingVehicle, setReviewingVehicle] = useState(null);
  const [reviewFormData, setReviewFormData] = useState({
    passType: "Student",
    passNumber: "",
    passCode: "",
    status: "active",
  });
  const [reviewError, setReviewError] = useState("");

  const fetchVehicles = useCallback(async () => {
    if (authLoading || user?.role !== "admin") return;

    try {
      setLoading(true);
      setError("");

      const vehicleResponse = await api.get("/vehicles");

      if (!Array.isArray(vehicleResponse.data)) {
        throw new Error("Unexpected vehicle database response.");
      }

      setVehicles(vehicleResponse.data);
    } catch (fetchError) {
      console.error("Unable to load vehicle records:", fetchError);
      setError("Unable to load vehicle records. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading) return;

    if (user?.role !== "admin") {
      navigate("/login", { replace: true });
      return;
    }

    fetchVehicles();
  }, [authLoading, fetchVehicles, navigate, user]);

  const filteredVehicles = vehicles.filter((vehicle) => {
    const matchesSearch = [
      vehicle.id,
      vehicle.plateNumber,
      vehicle.driverName,
      vehicle.vehicleType,
      vehicle.color,
      vehicle.passType,
      vehicle.passNumber,
      vehicle.passCode,
      vehicle.assignedArea,
      vehicle.assignedSlot,
      vehicle.renewalStatus,
      vehicle.status,
    ]
      .map((value) => String(value || ""))
      .join(" ")
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());
    const matchesStatus =
      statusFilter === "all" ||
      String(vehicle.status || "").toLowerCase() === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const openCreateModal = () => {
    setEditingVehicle(null);
    setFormData(createEmptyForm());
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (vehicle) => {
    setEditingVehicle(vehicle);
    setFormData({
      driverName: vehicle.driverName || "",
      plateNumber: vehicle.plateNumber || "",
      vehicleType: vehicle.vehicleType || "",
      color: vehicle.color || "",
      passType: vehicle.passType || "Student",
      passNumber: vehicle.passNumber || vehicle.passId || "",
      passCode: vehicle.passCode || vehicle.passNumber || vehicle.passId || "",
      status: String(vehicle.status || "active").toLowerCase(),
    });
    setFormError("");
    setIsModalOpen(true);
  };

  const openRenewalReview = (vehicle) => {
    setReviewingVehicle(vehicle);
    setReviewFormData({
      passType: vehicle.passType || "Student",
      passNumber: vehicle.passNumber || vehicle.passId || "",
      passCode: vehicle.passCode || vehicle.passNumber || vehicle.passId || "",
      status: String(vehicle.status || "active").toLowerCase(),
    });
    setReviewError("");
  };

  const closeRenewalReview = () => {
    if (processing) return;
    setReviewingVehicle(null);
    setReviewError("");
  };

  const handleReviewFormChange = (event) => {
    const { name, value } = event.target;
    setReviewFormData((previous) => ({ ...previous, [name]: value }));
    setReviewError("");
  };

  const closeModal = () => {
    if (processing) return;
    setIsModalOpen(false);
    setEditingVehicle(null);
    setFormError("");
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setFormError("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (processing) return;
    setFormError("");
    setFeedback({ type: "", text: "" });

    const vehicleData = {
      driverName: formData.driverName.trim(),
      plateNumber: formData.plateNumber.trim().toUpperCase(),
      vehicleType: formData.vehicleType.trim(),
      color: formData.color.trim(),
      passType: formData.passType,
      passNumber: formData.passNumber.trim().toUpperCase(),
      passCode: normalizePassCode(formData.passCode),
      status: formData.status,
    };

    if (
      !vehicleData.driverName ||
      !vehicleData.plateNumber ||
      !vehicleData.vehicleType ||
      !vehicleData.color ||
      !vehicleData.passType ||
      !vehicleData.passNumber ||
      !vehicleData.passCode
    ) {
      setFormError("Complete all required vehicle and pass fields.");
      return;
    }

    if (!passCodePatterns[vehicleData.passType]?.test(vehicleData.passCode)) {
      setFormError(
        "Pass code must match its type: S/E/P plus three digits, or three digits for Drop-off.",
      );
      return;
    }

    setProcessing(true);
    try {
      const latestVehiclesResponse = await api.get("/vehicles");
      if (!Array.isArray(latestVehiclesResponse.data)) {
        throw new Error("Unexpected vehicle list response.");
      }

      const latestVehicles = latestVehiclesResponse.data;
      setVehicles(latestVehicles);
      const otherVehicles = latestVehicles.filter(
        (vehicle) =>
          !editingVehicle ||
          String(vehicle.id) !== String(editingVehicle.id),
      );
      const duplicatePlate = otherVehicles.some(
        (vehicle) =>
          normalizePlateNumber(vehicle.plateNumber) ===
          normalizePlateNumber(vehicleData.plateNumber),
      );

      if (duplicatePlate) {
        setFormError("That plate number is already registered.");
        return;
      }

      const submittedPassValues = new Set(
        [vehicleData.passNumber, vehicleData.passCode].map(normalizePassCode),
      );
      const duplicatePass = otherVehicles.some((vehicle) =>
        [vehicle.passNumber, vehicle.passCode || vehicle.passNumber]
          .map(normalizePassCode)
          .some((value) => submittedPassValues.has(value)),
      );

      if (duplicatePass) {
        setFormError("That pass number or pass code is already registered.");
        return;
      }

      if (editingVehicle) {
        const updateData = Object.prototype.hasOwnProperty.call(
          editingVehicle,
          "passId",
        )
          ? { ...vehicleData, passId: vehicleData.passNumber }
          : vehicleData;
        const response = await api.patch(
          `/vehicles/${encodeURIComponent(editingVehicle.id)}`,
          updateData,
        );

        if (
          !response.data ||
          String(response.data.id) !== String(editingVehicle.id)
        ) {
          throw new Error("Unexpected vehicle update response.");
        }

        setVehicles(
          latestVehicles.map((vehicle) =>
            String(vehicle.id) === String(editingVehicle.id)
              ? response.data
              : vehicle,
          ),
        );
        setFeedback({
          type: "success",
          text: `${response.data.plateNumber} was updated successfully.`,
        });
      } else {
        const newVehicle = {
          id: getNextVehicleId(latestVehicles),
          ...vehicleData,
          assignedArea: "None",
          assignedSlot: "None",
        };
        const response = await api.post("/vehicles", newVehicle);

        // json-server v1 always assigns its own id, so the saved record is
        // authoritative even when it differs from the submitted V00x id.
        if (
          !response.data ||
          typeof response.data !== "object" ||
          response.data.id === undefined ||
          response.data.id === null
        ) {
          throw new Error("Unexpected vehicle creation response.");
        }

        setVehicles([response.data, ...latestVehicles]);
        setFeedback({
          type: "success",
          text: `${response.data.plateNumber} was registered successfully.`,
        });
      }

      setIsModalOpen(false);
      setEditingVehicle(null);
    } catch (saveError) {
      console.error("Unable to save vehicle:", saveError);
      setFormError("Unable to save the vehicle record. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  const handleRenewalDecision = async (decision) => {
    if (!reviewingVehicle || processing) return;

    if (
      decision === "Rejected" &&
      !window.confirm(
        `Reject the renewal request for ${reviewingVehicle.plateNumber}?`,
      )
    ) {
      return;
    }

    const passNumber = reviewFormData.passNumber.trim().toUpperCase();
    const passCode = normalizePassCode(reviewFormData.passCode);
    if (decision === "Approved") {
      if (!passNumber || !passCode || !reviewFormData.passType) {
        setReviewError("Complete all required pass details before approval.");
        return;
      }

      if (!passCodePatterns[reviewFormData.passType]?.test(passCode)) {
        setReviewError(
          "Pass code must match its type: S/E/P plus three digits, or three digits for Drop-off.",
        );
        return;
      }
    }

    setProcessing(true);
    setReviewError("");

    try {
      const latestResponse = await api.get("/vehicles");
      if (!Array.isArray(latestResponse.data)) {
        throw new Error("Unexpected vehicle list response.");
      }

      const latestVehicles = latestResponse.data;
      const currentVehicle = latestVehicles.find(
        (vehicle) => String(vehicle.id) === String(reviewingVehicle.id),
      );
      if (!currentVehicle || currentVehicle.renewalStatus !== "Pending") {
        setVehicles(latestVehicles);
        setReviewError(
          "This renewal request is no longer pending. The vehicle list has been refreshed.",
        );
        return;
      }

      const requestedDetails = getRenewalRequestDetails(currentVehicle);
      let updateData;

      if (decision === "Approved") {
        if (
          !requestedDetails.plateNumber.trim() ||
          !requestedDetails.vehicleType.trim() ||
          !requestedDetails.color.trim()
        ) {
          setReviewError(
            "The driver's request is missing required vehicle details.",
          );
          return;
        }

        const normalizedPlate = normalizePlateNumber(
          requestedDetails.plateNumber,
        );
        const otherVehicles = latestVehicles.filter(
          (vehicle) => String(vehicle.id) !== String(currentVehicle.id),
        );
        if (
          otherVehicles.some(
            (vehicle) =>
              normalizePlateNumber(vehicle.plateNumber) === normalizedPlate,
          )
        ) {
          setReviewError(
            "The requested plate number is already registered to another vehicle.",
          );
          return;
        }

        const submittedPassValues = new Set(
          [passNumber, passCode].map(normalizePassCode),
        );
        if (
          otherVehicles.some((vehicle) =>
            [vehicle.passNumber, vehicle.passCode || vehicle.passNumber]
              .map(normalizePassCode)
              .some((value) => submittedPassValues.has(value)),
          )
        ) {
          setReviewError(
            "That pass number or pass code is already assigned to another vehicle.",
          );
          return;
        }

        updateData = {
          plateNumber: requestedDetails.plateNumber.trim().toUpperCase(),
          vehicleType: requestedDetails.vehicleType.trim(),
          color: requestedDetails.color.trim(),
          passType: reviewFormData.passType,
          passNumber,
          passCode,
          status: reviewFormData.status,
          renewalStatus: "Approved",
        };
        if (Object.prototype.hasOwnProperty.call(currentVehicle, "passId")) {
          updateData.passId = passNumber;
        }
      } else {
        updateData = { renewalStatus: "Rejected" };
      }

      const reviewedAt = new Date().toISOString();
      updateData.renewalRequest = {
        ...(currentVehicle.renewalRequest || {}),
        status: decision,
        requestedDetails:
          currentVehicle.renewalRequest?.requestedDetails || requestedDetails,
        reviewedAt,
        reviewedBy: user?.name || "Administrator",
      };

      const response = await api.patch(
        `/vehicles/${encodeURIComponent(currentVehicle.id)}`,
        updateData,
      );
      if (
        !response.data ||
        String(response.data.id) !== String(currentVehicle.id)
      ) {
        throw new Error("Unexpected renewal review response.");
      }

      setVehicles(
        latestVehicles.map((vehicle) =>
          String(vehicle.id) === String(currentVehicle.id)
            ? response.data
            : vehicle,
        ),
      );
      setFeedback({
        type: "success",
        text:
          decision === "Approved"
            ? `${response.data.driverName}'s renewal was approved and the updated pass details were saved.`
            : `${response.data.driverName}'s renewal request was rejected.`,
      });
      setReviewingVehicle(null);
    } catch (reviewFailure) {
      console.error("Unable to process renewal request:", reviewFailure);
      setReviewError("Unable to process this renewal request. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async (vehicle) => {
    if (processing) return;

    const confirmed = window.confirm(
      `Delete vehicle ${vehicle.plateNumber}? Any assigned parking slots will be made available. Violation and entrance history will be preserved.`,
    );
    if (!confirmed) return;

    setProcessing(true);
    setFeedback({ type: "", text: "" });
    const releasedSlots = [];
    const detachedHistoryRecords = [];
    let relatedSlots = [];

    try {
      const [slotResponse, violationResponse, entranceResponse] =
        await Promise.all([
          api.get("/parkingSlots"),
          api.get("/violations"),
          api.get("/entranceLogs"),
        ]);
      if (
        !Array.isArray(slotResponse.data) ||
        !Array.isArray(violationResponse.data) ||
        !Array.isArray(entranceResponse.data)
      ) {
        throw new Error("Unexpected related vehicle data response.");
      }

      relatedSlots = slotResponse.data.filter(
        (slot) => String(slot.vehicleId) === String(vehicle.id),
      );
      const relatedHistoryRecords = [
        ...violationResponse.data
          .filter(
            (record) => String(record.vehicleId) === String(vehicle.id),
          )
          .map((record) => ({ endpoint: "/violations", record })),
        ...entranceResponse.data
          .filter(
            (record) => String(record.vehicleId) === String(vehicle.id),
          )
          .map((record) => ({ endpoint: "/entranceLogs", record })),
      ];

      if (
        relatedHistoryRecords.some(
          ({ record }) => record.id === undefined || record.id === null,
        )
      ) {
        throw new Error("Related vehicle history is missing a record ID.");
      }

      for (const slot of relatedSlots) {
        const response = await api.patch(
          `/parkingSlots/${encodeURIComponent(slot.id)}`,
          { status: "available", vehicleId: null },
        );
        releasedSlots.push(slot);

        if (
          !response.data ||
          String(response.data.id) !== String(slot.id)
        ) {
          throw new Error("Unexpected parking slot update response.");
        }
      }

      for (const item of relatedHistoryRecords) {
        const response = await api.patch(
          `${item.endpoint}/${encodeURIComponent(item.record.id)}`,
          { vehicleId: null },
        );
        detachedHistoryRecords.push(item);

        if (
          !response.data ||
          String(response.data.id) !== String(item.record.id)
        ) {
          throw new Error("Unexpected vehicle history update response.");
        }
      }

      await api.delete(`/vehicles/${encodeURIComponent(vehicle.id)}`);
      setVehicles((currentVehicles) =>
        currentVehicles.filter(
          (record) => String(record.id) !== String(vehicle.id),
        ),
      );
      setFeedback({
        type: "success",
        text: `${vehicle.plateNumber} was deleted. Its parking slot was released; violation and entrance history were preserved.`,
      });
    } catch (deleteError) {
      console.error("Unable to delete vehicle:", deleteError);
      let restoreFailed = false;

      for (const item of detachedHistoryRecords) {
        try {
          const response = await api.patch(
            `${item.endpoint}/${encodeURIComponent(item.record.id)}`,
            { vehicleId: item.record.vehicleId },
          );
          if (
            !response.data ||
            String(response.data.id) !== String(item.record.id)
          ) {
            throw new Error("Unexpected vehicle history restore response.");
          }
        } catch (restoreError) {
          restoreFailed = true;
          console.error(
            `Unable to restore ${item.endpoint} record ${item.record.id}:`,
            restoreError,
          );
        }
      }

      for (const slot of releasedSlots) {
        try {
          const response = await api.patch(
            `/parkingSlots/${encodeURIComponent(slot.id)}`,
            { status: slot.status, vehicleId: slot.vehicleId },
          );
          if (!response.data || String(response.data.id) !== String(slot.id)) {
            throw new Error("Unexpected parking slot restore response.");
          }
        } catch (restoreError) {
          restoreFailed = true;
          console.error(
            `Unable to restore parking slot ${slot.id}:`,
            restoreError,
          );
        }
      }

      if (restoreFailed) {
        try {
          await Promise.all([
            api.get("/parkingSlots"),
            api.get("/violations"),
            api.get("/entranceLogs"),
          ]);
        } catch (refreshError) {
          console.error("Unable to refresh vehicle-related records:", refreshError);
        }
        setFeedback({
          type: "error",
          text: "Vehicle deletion failed and one or more related records could not be restored. Refresh and verify the assignments and history links.",
        });
      } else {
        setFeedback({
          type: "error",
          text: "Unable to delete the vehicle. The vehicle and its historical records were preserved.",
        });
      }
    } finally {
      setProcessing(false);
    }
  };

  const reviewDetails = reviewingVehicle
    ? getRenewalRequestDetails(reviewingVehicle)
    : null;

  if (authLoading) {
    return (
      <div className="vehicle-access-message" role="status">
        Checking administrator access...
      </div>
    );
  }

  if (!canManageVehicles) return null;

  return (
    <div className="admin-layout">
      <AdminSidebar menuOpen={menuOpen} setMenuOpen={setMenuOpen} />

      <main className="admin-main vehicle-main">
        <header className="vehicle-topbar">
          <button
            type="button"
            className="admin-menu-button"
            aria-label="Open navigation menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>

          <div>
            <h2>Vehicle Database</h2>
            <p>Manage and monitor registered campus vehicles.</p>
          </div>

          <div className="vehicle-admin-profile">
            <div className="vehicle-profile-icon">HS</div>
            <div>
              <strong>Head Security</strong>
              <span>Administrator</span>
            </div>
          </div>
        </header>

        <section className="vehicle-content">
          <div className="vehicle-page-heading">
            <div>
              <h1>Registered Vehicles</h1>
              <p>
                Create, update, search, and remove registered vehicle records.
              </p>
            </div>

            <div className="vehicle-page-actions">
              <button
                type="button"
                className="vehicle-refresh-button"
                onClick={fetchVehicles}
                disabled={loading || processing}
              >
                <RefreshCw size={17} />
                Refresh
              </button>
              <button
                type="button"
                className="vehicle-add-button"
                onClick={openCreateModal}
                disabled={loading || processing || Boolean(error)}
              >
                <Plus size={18} />
                Add Vehicle
              </button>
            </div>
          </div>

          {feedback.text && (
            <div
              className={`vehicle-feedback ${feedback.type}`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              {feedback.text}
            </div>
          )}

          <div className="vehicle-summary-card">
            <div className="vehicle-summary-icon">
              <CarFront size={25} />
            </div>

            <div>
              <span>Total Registered Vehicles</span>
              <h2>{vehicles.length}</h2>
            </div>
          </div>

          <div className="vehicle-table-container">
            <div className="vehicle-table-header">
              <div>
                <h3>Vehicle Records</h3>
                <p>Search registered vehicles and pass details.</p>
              </div>

              <div className="vehicle-table-tools">
                <div className="vehicle-search-box">
                  <Search size={18} />
                  <input
                    type="search"
                    placeholder="Search plate, driver, pass, or status..."
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                  />
                </div>
                <select
                  aria-label="Filter by status"
                  className="vehicle-status-filter"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="vehicle-message" role="status">
                Loading vehicle records...
              </div>
            ) : error ? (
              <div className="vehicle-message vehicle-error" role="alert">
                {error}
              </div>
            ) : (
              <div className="vehicle-table-wrapper">
                <table className="vehicle-table">
                  <thead>
                    <tr>
                      <th>Vehicle ID</th>
                      <th>Plate Number</th>
                      <th>Driver Name</th>
                      <th>Vehicle</th>
                      <th>Color</th>
                      <th>Pass Type</th>
                      <th>Pass Number</th>
                      <th>Pass Code</th>
                      <th>Assigned Area</th>
                      <th>Assigned Slot</th>
                      <th>Renewal Status</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredVehicles.length > 0 ? (
                      filteredVehicles.map((vehicle) => (
                        <tr key={vehicle.id}>
                          <td>{vehicle.id || "N/A"}</td>
                          <td>
                            <strong>{vehicle.plateNumber || "N/A"}</strong>
                          </td>
                          <td>{vehicle.driverName || "N/A"}</td>
                          <td>{vehicle.vehicleType || "N/A"}</td>
                          <td>{vehicle.color || "N/A"}</td>
                          <td>{vehicle.passType || "N/A"}</td>
                          <td>
                            {vehicle.passNumber || vehicle.passId || "N/A"}
                          </td>
                          <td>
                            {vehicle.passCode || vehicle.passNumber || "N/A"}
                          </td>
                          <td>{vehicle.assignedArea || "None"}</td>
                          <td>{vehicle.assignedSlot || "None"}</td>
                          <td>{vehicle.renewalStatus || "None"}</td>
                          <td>
                            <span
                              className={`vehicle-status ${
                                String(vehicle.status).toLowerCase() ===
                                "active"
                                  ? "status-active"
                                  : "status-inactive"
                              }`}
                            >
                              {vehicle.status || "Unknown"}
                            </span>
                          </td>
                          <td>
                            <div className="vehicle-row-actions">
                              {vehicle.renewalStatus === "Pending" && (
                                <button
                                  type="button"
                                  className="vehicle-review-button"
                                  aria-label={`Review renewal for ${vehicle.plateNumber}`}
                                  onClick={() => openRenewalReview(vehicle)}
                                  disabled={processing}
                                >
                                  <Clock size={14} />
                                  Review Request
                                </button>
                              )}
                              <button
                                type="button"
                                className="vehicle-edit-button"
                                aria-label={`Edit ${vehicle.plateNumber}`}
                                onClick={() => openEditModal(vehicle)}
                                disabled={processing}
                              >
                                <Pencil size={15} />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="vehicle-delete-button"
                                aria-label={`Delete ${vehicle.plateNumber}`}
                                onClick={() => handleDelete(vehicle)}
                                disabled={processing}
                              >
                                <Trash2 size={15} />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="13" className="vehicle-empty">
                          No vehicle records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>

      {isModalOpen && (
        <div
          className="vehicle-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="vehicle-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vehicle-form-title"
          >
            <header className="vehicle-modal-header">
              <div>
                <h2 id="vehicle-form-title">
                  {editingVehicle ? "Edit Vehicle" : "Register Vehicle"}
                </h2>
                <p>Enter the vehicle and parking pass information.</p>
              </div>
              <button
                type="button"
                className="vehicle-modal-close"
                aria-label="Close vehicle form"
                onClick={closeModal}
                disabled={processing}
              >
                <X size={20} />
              </button>
            </header>

            <form onSubmit={handleSave}>
              <div className="vehicle-form-grid">
                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-driver-name">Driver Name *</label>
                  <input
                    id="vehicle-driver-name"
                    name="driverName"
                    value={formData.driverName}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-plate-number">Plate Number *</label>
                  <input
                    id="vehicle-plate-number"
                    name="plateNumber"
                    value={formData.plateNumber}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-model">Vehicle Model *</label>
                  <input
                    id="vehicle-model"
                    name="vehicleType"
                    value={formData.vehicleType}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-color">Color *</label>
                  <input
                    id="vehicle-color"
                    name="color"
                    value={formData.color}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-pass-type">Pass Type *</label>
                  <select
                    id="vehicle-pass-type"
                    name="passType"
                    value={formData.passType}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="Student">Student</option>
                    <option value="Employee">Employee</option>
                    <option value="Parent">Parent</option>
                    <option value="Drop-off">Drop-off</option>
                  </select>
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-pass-number">Pass Number *</label>
                  <input
                    id="vehicle-pass-number"
                    name="passNumber"
                    value={formData.passNumber}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-pass-code">Pass Code *</label>
                  <input
                    id="vehicle-pass-code"
                    name="passCode"
                    value={formData.passCode}
                    onChange={handleFormChange}
                    required
                    aria-describedby="vehicle-pass-code-help"
                  />
                  <small id="vehicle-pass-code-help">
                    Use S/E/P plus three digits, or three digits for Drop-off.
                  </small>
                </div>

                <div className="vehicle-form-field">
                  <label htmlFor="vehicle-status">Vehicle Status *</label>
                  <select
                    id="vehicle-status"
                    name="status"
                    value={formData.status}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <p className="vehicle-assignment-note">
                Parking assignments are managed in Parking Monitoring.
                {editingVehicle
                  ? ` Current assignment: ${editingVehicle.assignedArea || "None"} / ${editingVehicle.assignedSlot || "None"}.`
                  : " New vehicles begin unassigned."}
              </p>

              {formError && (
                <div className="vehicle-form-error" role="alert">
                  {formError}
                </div>
              )}

              <footer className="vehicle-modal-footer">
                <button
                  type="button"
                  className="vehicle-cancel-button"
                  onClick={closeModal}
                  disabled={processing}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="vehicle-save-button"
                  disabled={processing}
                >
                  {processing
                    ? "Saving..."
                    : editingVehicle
                      ? "Save Changes"
                      : "Register Vehicle"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {reviewingVehicle && reviewDetails && (
        <div
          className="vehicle-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeRenewalReview();
          }}
        >
          <section
            className="vehicle-modal renewal-review-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="renewal-review-title"
          >
            <header className="vehicle-modal-header">
              <div>
                <h2 id="renewal-review-title">Review Pass Renewal</h2>
                <p>
                  Review the driver&apos;s requested vehicle details and update
                  the pass before approval.
                </p>
              </div>
              <button
                type="button"
                className="vehicle-modal-close"
                aria-label="Close renewal review"
                onClick={closeRenewalReview}
                disabled={processing}
              >
                <X size={20} />
              </button>
            </header>

            <div className="renewal-review-content">
              <section className="renewal-review-request">
                <h3>Driver Request</h3>
                <p className="renewal-review-driver">
                  {reviewingVehicle.driverName || "Driver"} · Current plate{" "}
                  {reviewingVehicle.plateNumber || "N/A"}
                </p>
                <div className="renewal-review-details">
                  <div>
                    <span>Requested Plate</span>
                    <strong>{reviewDetails.plateNumber || "N/A"}</strong>
                  </div>
                  <div>
                    <span>Requested Vehicle</span>
                    <strong>{reviewDetails.vehicleType || "N/A"}</strong>
                  </div>
                  <div>
                    <span>Requested Color</span>
                    <strong>{reviewDetails.color || "N/A"}</strong>
                  </div>
                </div>
                <p className="renewal-review-notes">
                  <strong>Driver notes:</strong>{" "}
                  {reviewDetails.renewalNotes || "No notes provided."}
                </p>
                <p className="renewal-review-current-pass">
                  Current pass: {reviewingVehicle.passType || "N/A"} ·{" "}
                  {reviewingVehicle.passNumber ||
                    reviewingVehicle.passId ||
                    "No pass number"}
                </p>
              </section>

              <section className="renewal-review-pass">
                <h3>Pass Details to Save</h3>
                <div className="vehicle-form-grid">
                  <div className="vehicle-form-field">
                    <label htmlFor="renewal-pass-type">Pass Type *</label>
                    <select
                      id="renewal-pass-type"
                      name="passType"
                      value={reviewFormData.passType}
                      onChange={handleReviewFormChange}
                      disabled={processing}
                    >
                      <option value="Student">Student</option>
                      <option value="Employee">Employee</option>
                      <option value="Parent">Parent</option>
                      <option value="Drop-off">Drop-off</option>
                    </select>
                  </div>
                  <div className="vehicle-form-field">
                    <label htmlFor="renewal-pass-number">Pass Number *</label>
                    <input
                      id="renewal-pass-number"
                      name="passNumber"
                      value={reviewFormData.passNumber}
                      onChange={handleReviewFormChange}
                      disabled={processing}
                    />
                  </div>
                  <div className="vehicle-form-field">
                    <label htmlFor="renewal-pass-code">Pass Code *</label>
                    <input
                      id="renewal-pass-code"
                      name="passCode"
                      value={reviewFormData.passCode}
                      onChange={handleReviewFormChange}
                      disabled={processing}
                    />
                    <small>
                      Use S/E/P plus three digits, or three digits for Drop-off.
                    </small>
                  </div>
                  <div className="vehicle-form-field">
                    <label htmlFor="renewal-vehicle-status">
                      Vehicle Status *
                    </label>
                    <select
                      id="renewal-vehicle-status"
                      name="status"
                      value={reviewFormData.status}
                      onChange={handleReviewFormChange}
                      disabled={processing}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
              </section>

              {reviewError && (
                <div className="vehicle-form-error" role="alert">
                  {reviewError}
                </div>
              )}

              <footer className="vehicle-modal-footer renewal-review-actions">
                <button
                  type="button"
                  className="vehicle-cancel-button"
                  onClick={closeRenewalReview}
                  disabled={processing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="vehicle-reject-button"
                  onClick={() => handleRenewalDecision("Rejected")}
                  disabled={processing}
                >
                  Reject Request
                </button>
                <button
                  type="button"
                  className="vehicle-save-button"
                  onClick={() => handleRenewalDecision("Approved")}
                  disabled={processing}
                >
                  <CheckCircle size={16} />
                  {processing ? "Processing..." : "Approve & Update Pass"}
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default VehicleDatabase;
