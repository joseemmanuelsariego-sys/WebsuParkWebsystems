import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  RefreshCw,
  CreditCard,
  CheckCircle,
  Clock,
  AlertCircle,
  Send,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import api from "../../services/api";
import "./PassRenewal.css";

function PassRenewal() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [vehicle, setVehicle] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [formData, setFormData] = useState({
    plateNumber: "",
    vehicleType: "",
    color: "",
    renewalNotes: "",
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const fetchVehicle = useCallback(async () => {
    if (authLoading) return;

    setLoading(true);
    setVehicle(null);
    setVehicles([]);
    setFormData({
      plateNumber: "",
      vehicleType: "",
      color: "",
      renewalNotes: "",
    });
    setMessage("");
    setError("");

    if (
      !user ||
      user.role !== "driver" ||
      typeof user.name !== "string" ||
      !user.name.trim()
    ) {
      setError("Sign in with a driver account to view renewal information.");
      setLoading(false);
      return;
    }

    try {
      const response = await api.get("/vehicles");
      if (!Array.isArray(response.data)) {
        throw new Error("Unexpected vehicle response.");
      }

      const matches = response.data.filter(
        (record) =>
          typeof record.driverName === "string" &&
          record.driverName.trim() === user.name.trim(),
      );

      setVehicles(response.data);
      if (matches.length > 1) {
        setError(
          "Multiple vehicle records match your profile. Please contact an administrator.",
        );
        return;
      }

      const matchedVehicle = matches[0] || null;
      setVehicle(matchedVehicle);
      const requestDetails =
        matchedVehicle?.renewalStatus === "Pending"
          ? matchedVehicle.renewalRequest?.requestedDetails
          : null;
      setFormData({
        plateNumber:
          requestDetails?.plateNumber || matchedVehicle?.plateNumber || "",
        vehicleType:
          requestDetails?.vehicleType || matchedVehicle?.vehicleType || "",
        color: requestDetails?.color || matchedVehicle?.color || "",
        renewalNotes:
          typeof requestDetails?.renewalNotes === "string"
            ? requestDetails.renewalNotes
            : matchedVehicle?.renewalNotes || "",
      });
    } catch (err) {
      console.error("Unable to load vehicle:", err);
      setError("Unable to load your vehicle information.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    fetchVehicle();
  }, [fetchVehicle]);

  const actionInProgress = submitting;

  const updateFormField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setError("");
    setMessage("");
  };

  const submitRenewal = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");

    const updatedFields = {
      plateNumber: formData.plateNumber.trim().toUpperCase(),
      vehicleType: formData.vehicleType.trim(),
      color: formData.color.trim(),
      renewalNotes: formData.renewalNotes.trim(),
    };

    if (
      !updatedFields.plateNumber ||
      !updatedFields.vehicleType ||
      !updatedFields.color
    ) {
      setError("Plate number, vehicle model, and color are required.");
      return;
    }

    if (updatedFields.renewalNotes.length > 500) {
      setError("Renewal notes must be 500 characters or fewer.");
      return;
    }

    const normalizedPlate = updatedFields.plateNumber.replace(/[\s-]/g, "");
    const duplicatePlate = vehicles.some(
      (record) =>
        String(record.id) !== String(vehicle.id) &&
        typeof record.plateNumber === "string" &&
        record.plateNumber.replace(/[\s-]/g, "").toUpperCase() ===
          normalizedPlate,
    );

    if (duplicatePlate) {
      setError("That plate number is already registered.");
      return;
    }

    if (vehicle.renewalStatus === "Pending") return;
    if (
      !window.confirm(
        "Submit your renewal request for administrator review?",
      )
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.patch(
        `/vehicles/${encodeURIComponent(vehicle.id)}`,
        {
          renewalStatus: "Pending",
          renewalRequest: {
            status: "Pending",
            requestedAt: new Date().toISOString(),
            requestedDetails: updatedFields,
          },
        },
      );
      if (!response.data || String(response.data.id) !== String(vehicle.id)) {
        throw new Error("Unexpected vehicle update response.");
      }

      setVehicle(response.data);
      setFormData(updatedFields);
      setMessage("Your renewal request has been submitted for review.");
    } catch (err) {
      console.error("Unable to submit renewal:", err);
      setError("Unable to submit your renewal request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="renewal-page">
      <header className="renewal-header">
        <button onClick={() => navigate("/driver")} className="renewal-back">
          <ArrowLeft size={19} />
          Back to Dashboard
        </button>
      </header>

      <main className="renewal-content">
        <div className="renewal-title">
          <div>
            <span className="renewal-overline">DRIVER PORTAL</span>
            <h1>Pass Renewal</h1>
            <p>View your parking pass and submit a renewal request.</p>
          </div>

          <div className="renewal-title-icon">
            <CreditCard size={35} />
          </div>
        </div>

        {loading || authLoading ? (
          <div className="renewal-message">Loading vehicle information...</div>
        ) : error && !vehicle ? (
          <div className="renewal-error">
            <AlertCircle size={18} />
            {error}
          </div>
        ) : !vehicle ? (
          <div className="renewal-message">No registered vehicle found.</div>
        ) : (
          <>
            <section className="renewal-pass-card">
              <div className="renewal-pass-top">
                <div>
                  <span>WEBSUPARK</span>
                  <h2>Parking Pass</h2>
                </div>
                <CreditCard size={32} />
              </div>

              <div className="renewal-pass-number">
                <span>PASS NUMBER</span>
                <h2>{vehicle.passNumber || "Not assigned"}</h2>
              </div>

              <div className="renewal-pass-details">
                <div>
                  <span>Vehicle Plate</span>
                  <strong>{vehicle.plateNumber || "N/A"}</strong>
                </div>
                <div>
                  <span>Pass Type</span>
                  <strong>{vehicle.passType || "N/A"}</strong>
                </div>
                <div>
                  <span>Parking Slot</span>
                  <strong>{vehicle.assignedSlot || "N/A"}</strong>
                </div>
                <div>
                  <span>Current Status</span>
                  <strong>{vehicle.status || "Unknown"}</strong>
                </div>
              </div>
            </section>

            <section className="renewal-request-card">
              <div className="renewal-request-heading">
                <div className="renewal-request-icon">
                  <RefreshCw size={23} />
                </div>
                <div>
                  <h2>Renewal Request</h2>
                      <p>
                        Submit your updated vehicle details for an administrator to
                        review.
                      </p>
                </div>
              </div>

              <form className="renewal-details-form" onSubmit={submitRenewal}>
                <div className="renewal-vehicle-fields">
                  <label className="renewal-form-field">
                    Plate Number
                    <input
                      type="text"
                      value={formData.plateNumber}
                      onChange={(event) =>
                        updateFormField("plateNumber", event.target.value)
                      }
                      required
                      disabled={
                        actionInProgress || vehicle.renewalStatus === "Pending"
                      }
                    />
                  </label>

                  <label className="renewal-form-field">
                    Vehicle Model
                    <input
                      type="text"
                      value={formData.vehicleType}
                      onChange={(event) =>
                        updateFormField("vehicleType", event.target.value)
                      }
                      required
                      disabled={
                        actionInProgress || vehicle.renewalStatus === "Pending"
                      }
                    />
                  </label>

                  <label className="renewal-form-field">
                    Vehicle Color
                    <input
                      type="text"
                      value={formData.color}
                      onChange={(event) =>
                        updateFormField("color", event.target.value)
                      }
                      required
                      disabled={
                        actionInProgress || vehicle.renewalStatus === "Pending"
                      }
                    />
                  </label>
                </div>

                <label htmlFor="renewalNotes">Renewal notes (optional)</label>
                <textarea
                  id="renewalNotes"
                  value={formData.renewalNotes}
                  onChange={(event) => {
                    updateFormField("renewalNotes", event.target.value);
                  }}
                  maxLength={500}
                  rows={4}
                  placeholder="Add any details for the administrator reviewing your request."
                  disabled={
                    actionInProgress || vehicle.renewalStatus === "Pending"
                  }
                />
                <div className="renewal-notes-footer">
                  <span>{formData.renewalNotes.length}/500 characters</span>
                </div>
                <button
                  type="submit"
                  className="renewal-submit"
                  disabled={
                    actionInProgress || vehicle.renewalStatus === "Pending"
                  }
                >
                  <Send size={17} />
                  {submitting
                    ? "Submitting..."
                    : vehicle.renewalStatus === "Pending"
                      ? "Request Already Submitted"
                      : "Submit Renewal Request"}
                </button>
              </form>

              <div className="renewal-status">
                {vehicle.renewalStatus === "Pending" ? (
                  <>
                    <Clock size={20} />
                    <div>
                      <strong>Request Pending</strong>
                      <p>
                        Your renewal request is awaiting administrator review.
                      </p>
                    </div>
                  </>
                ) : vehicle.renewalStatus === "Approved" ? (
                  <>
                    <CheckCircle size={20} />
                    <div>
                      <strong>Renewal Approved</strong>
                      <p>
                        Your updated pass details are now available above.
                      </p>
                    </div>
                  </>
                ) : vehicle.renewalStatus === "Rejected" ? (
                  <>
                    <AlertCircle size={20} />
                    <div>
                      <strong>Request Rejected</strong>
                      <p>
                        Your request was not approved. You can update the
                        details and submit another request.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} />
                    <div>
                      <strong>No Pending Request</strong>
                      <p>You can submit a renewal request below.</p>
                    </div>
                  </>
                )}
              </div>

              {message && (
                <div className="renewal-success" role="status">
                  <CheckCircle size={18} />
                  {message}
                </div>
              )}

              {error && (
                <div className="renewal-error" role="alert">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}

            </section>
          </>
        )}

        <footer className="renewal-footer">
          WEBSUPARK · Vehicle Tracking and Parking Verification System
        </footer>
      </main>
    </div>
  );
}

export default PassRenewal;
