import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CarFront,
  CreditCard,
  MapPin,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  User,
  Palette,
  Hash,
  ParkingCircle,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import api from "../../services/api";
import "./MyVehicle.css";

function MyVehicle() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [vehicle, setVehicle] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formData, setFormData] = useState({
    plateNumber: "",
    vehicleType: "",
    color: "",
  });

  const fetchVehicle = useCallback(async () => {
    if (authLoading) return;

    setLoading(true);
    setError("");
    setSuccess("");
    setIsEditing(false);

    if (
      !user ||
      user.role !== "driver" ||
      typeof user.name !== "string" ||
      !user.name.trim()
    ) {
      setVehicle(null);
      setVehicles([]);
      setError("Sign in with a driver account to view vehicle information.");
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
        setVehicle(null);
        setError(
          "Multiple vehicle records match your profile. Please contact an administrator.",
        );
        return;
      }

      setVehicle(matches[0] || null);
    } catch (err) {
      console.error("Unable to load vehicle:", err);
      setError(
        "Unable to load vehicle information. Please check your connection.",
      );
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    fetchVehicle();
  }, [fetchVehicle]);

  const beginEditing = () => {
    setFormData({
      plateNumber: vehicle.plateNumber || "",
      vehicleType: vehicle.vehicleType || "",
      color: vehicle.color || "",
    });
    setFormError("");
    setSuccess("");
    setIsEditing(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setFormError("");
    setSuccess("");

    const updatedFields = {
      plateNumber: formData.plateNumber.trim().toUpperCase(),
      vehicleType: formData.vehicleType.trim(),
      color: formData.color.trim(),
    };

    if (
      !updatedFields.plateNumber ||
      !updatedFields.vehicleType ||
      !updatedFields.color
    ) {
      setFormError("Plate number, vehicle model, and color are required.");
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
      setFormError("That plate number is already registered.");
      return;
    }

    if (!window.confirm("Save these vehicle information changes?")) return;

    setSaving(true);
    try {
      const response = await api.patch(
        `/vehicles/${encodeURIComponent(vehicle.id)}`,
        updatedFields,
      );
      if (!response.data || String(response.data.id) !== String(vehicle.id)) {
        throw new Error("Unexpected vehicle update response.");
      }

      setVehicle(response.data);
      setVehicles((currentVehicles) =>
        currentVehicles.map((record) =>
          String(record.id) === String(vehicle.id)
            ? response.data
            : record,
        ),
      );
      setSuccess("Vehicle information updated successfully.");
      setIsEditing(false);
    } catch (err) {
      console.error("Unable to update vehicle:", err);
      setFormError("Unable to save vehicle information. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="my-vehicle-page">
      <header className="my-vehicle-header">
        <button onClick={() => navigate("/driver")} className="vehicle-back">
          <ArrowLeft size={19} />
          Back to Dashboard
        </button>

        <button
          className="vehicle-refresh"
          onClick={fetchVehicle}
          disabled={loading || authLoading || saving}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>

      <main className="my-vehicle-content">
        <div className="my-vehicle-title">
          <div>
            <span className="vehicle-overline">DRIVER PORTAL</span>
            <h1>My Vehicle</h1>
            <p>View your registered vehicle and parking pass information.</p>
          </div>
          <div className="vehicle-title-icon">
            <CarFront size={38} />
          </div>
        </div>

        {loading || authLoading ? (
          <div className="vehicle-message">Loading vehicle information...</div>
        ) : error ? (
          <div className="vehicle-error">
            <AlertCircle size={19} />
            {error}
          </div>
        ) : !vehicle ? (
          <div className="vehicle-empty">
            <CarFront size={45} />
            <h2>No Vehicle Registered</h2>
            <p>Your account does not currently have a vehicle record.</p>
          </div>
        ) : (
          <>
            <section className="vehicle-main-card">
              <div className="vehicle-card-top">
                <div className="vehicle-card-icon">
                  <CarFront size={55} />
                </div>
                <div className="vehicle-active-status">
                  <CheckCircle size={16} />
                  {vehicle.status === "active"
                    ? "Active Registration"
                    : "Inactive Registration"}
                </div>
              </div>

              <div className="vehicle-card-info">
                <span>REGISTERED VEHICLE</span>
                <h2>{vehicle.vehicleType}</h2>
                <div className="vehicle-plate">{vehicle.plateNumber}</div>
              </div>
            </section>

            <section className="vehicle-details-section">
              <div className="vehicle-section-heading vehicle-section-heading-row">
                <div>
                  <h2>Vehicle Information</h2>
                  <p>Your registered vehicle details</p>
                </div>
                {!isEditing && (
                  <button
                    className="vehicle-edit-button"
                    type="button"
                    onClick={beginEditing}
                  >
                    <Pencil size={16} />
                    Edit details
                  </button>
                )}
              </div>

              {success && (
                <div className="vehicle-success" role="status">
                  <CheckCircle size={17} />
                  {success}
                </div>
              )}

              {isEditing ? (
                <form className="vehicle-edit-form" onSubmit={handleSave}>
                  <div className="vehicle-info-grid">
                    <label className="vehicle-edit-field">
                      Plate Number
                      <input
                        type="text"
                        value={formData.plateNumber}
                        onChange={(event) =>
                          setFormData((current) => ({
                            ...current,
                            plateNumber: event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <label className="vehicle-edit-field">
                      Vehicle Model
                      <input
                        type="text"
                        value={formData.vehicleType}
                        onChange={(event) =>
                          setFormData((current) => ({
                            ...current,
                            vehicleType: event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <label className="vehicle-edit-field">
                      Vehicle Color
                      <input
                        type="text"
                        value={formData.color}
                        onChange={(event) =>
                          setFormData((current) => ({
                            ...current,
                            color: event.target.value,
                          }))
                        }
                        required
                      />
                    </label>

                    <div className="vehicle-info-card">
                      <User size={20} />
                      <div>
                        <span>Registered Driver</span>
                        <strong>{vehicle.driverName}</strong>
                      </div>
                    </div>
                  </div>

                  {formError && (
                    <div className="vehicle-form-error" role="alert">
                      <AlertCircle size={17} />
                      {formError}
                    </div>
                  )}

                  <div className="vehicle-edit-actions">
                    <button
                      className="vehicle-cancel-button"
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setFormError("");
                      }}
                      disabled={saving}
                    >
                      <X size={16} />
                      Cancel
                    </button>
                    <button
                      className="vehicle-save-button"
                      type="submit"
                      disabled={saving}
                    >
                      <Save size={16} />
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="vehicle-info-grid">
                  <div className="vehicle-info-card">
                    <User size={20} />
                    <div>
                      <span>Registered Driver</span>
                      <strong>{vehicle.driverName}</strong>
                    </div>
                  </div>

                  <div className="vehicle-info-card">
                    <CarFront size={20} />
                    <div>
                      <span>Vehicle Model</span>
                      <strong>{vehicle.vehicleType}</strong>
                    </div>
                  </div>

                  <div className="vehicle-info-card">
                    <Palette size={20} />
                    <div>
                      <span>Vehicle Color</span>
                      <strong>{vehicle.color}</strong>
                    </div>
                  </div>

                  <div className="vehicle-info-card">
                    <Hash size={20} />
                    <div>
                      <span>Plate Number</span>
                      <strong>{vehicle.plateNumber}</strong>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="vehicle-pass-section">
              <div className="vehicle-section-heading">
                <h2>Parking Pass Information</h2>
                <p>Your current campus parking authorization</p>
              </div>

              <div className="vehicle-pass-card">
                <div className="pass-card-heading">
                  <div className="pass-card-icon">
                    <CreditCard size={27} />
                  </div>
                  <div>
                    <span>PASS TYPE</span>
                    <h3>{vehicle.passType || "Not assigned"} Pass</h3>
                  </div>
                  <span
                    className={`pass-status ${vehicle.status === "active" ? "pass-active" : "pass-inactive"}`}
                  >
                    {vehicle.status === "active" ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="pass-number-container">
                  <span>PASS NUMBER</span>
                  <strong>{vehicle.passNumber || "Not available"}</strong>
                </div>

                <div className="pass-description">
                  {vehicle.passType === "Blue"
                    ? "Blue Pass: Registered vehicle with a designated campus parking assignment."
                    : "Temporary parking authorization. Follow the applicable parking conditions."}
                </div>
              </div>
            </section>

            <section className="vehicle-assignment-section">
              <div className="vehicle-section-heading">
                <h2>Parking Assignment</h2>
                <p>Your designated parking location</p>
              </div>

              <div className="vehicle-assignment-card">
                <div className="assignment-info-icon">
                  <ParkingCircle size={27} />
                </div>
                <div className="assignment-info">
                  <span>ASSIGNED PARKING AREA</span>
                  <h3>
                    {vehicle.assignedArea
                      ? `Parking Area ${vehicle.assignedArea}`
                      : "Not assigned"}
                  </h3>
                  <p>
                    <MapPin size={15} />
                    Parking Slot: {vehicle.assignedSlot || "Not assigned"}
                  </p>
                </div>
                <button
                  className="view-assignment-button"
                  onClick={() => navigate("/driver/parking")}
                >
                  View Assignment
                </button>
              </div>
            </section>

            <div className="vehicle-notice">
              <AlertCircle size={19} />
              <p>
                You can update your plate number, vehicle model, and color.
                Driver identity, registration status, pass details, and parking
                assignments are managed by administrators.
              </p>
            </div>
          </>
        )}

        <footer className="my-vehicle-footer">
          WEBSUPARK · Vehicle Tracking and Parking Verification System
        </footer>
      </main>
    </div>
  );
}

export default MyVehicle;
