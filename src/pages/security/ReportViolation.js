import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Send } from "lucide-react";
import api from "../../services/api";
import {
  getNextViolationId,
  getOffenseClassification,
  normalizePlateNumber,
} from "../../services/violationUtils";
import "./ReportViolation.css";

function ReportViolation() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    plateNumber: "",
    violationType: "Wrong Parking Area",
    assignedSlot: "",
    detectedSlot: "",
    description: "",
  });

  const [vehicles, setVehicles] = useState([]);
  const [parkingSlots, setParkingSlots] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        setDataLoading(true);
        const [vehicleResponse, slotResponse] = await Promise.all([
          api.get("/vehicles"),
          api.get("/parkingSlots"),
        ]);

        if (
          !Array.isArray(vehicleResponse.data) ||
          !Array.isArray(slotResponse.data)
        ) {
          throw new Error("Unexpected report data response.");
        }

        setVehicles(vehicleResponse.data);
        setParkingSlots(slotResponse.data);
      } catch (error) {
        console.error("Unable to load violation form data:", error);
        setMessage("Unable to load vehicle and parking information.");
        setMessageType("error");
      } finally {
        setDataLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setMessage("");
    setMessageType("");

    if (name === "plateNumber") {
      const normalizedPlate = normalizePlateNumber(value);

      const vehicle = vehicles.find(
        (item) => normalizePlateNumber(item.plateNumber) === normalizedPlate,
      );

      const assignedSlot = vehicle
        ? parkingSlots.find((slot) => slot.vehicleId === vehicle.id)
            ?.slotNumber ||
          vehicle.assignedSlot ||
          ""
        : "";

      setFormData((prev) => ({
        ...prev,
        plateNumber: value,
        assignedSlot,
      }));

      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      setMessage("");
      setMessageType("");

      if (dataLoading) {
        setMessage("Vehicle and violation information is still loading.");
        setMessageType("error");
        return;
      }

      const normalizedPlate = normalizePlateNumber(formData.plateNumber);

      const vehicle = vehicles.find(
        (item) => normalizePlateNumber(item.plateNumber) === normalizedPlate,
      );

      if (!vehicle) {
        setMessage("Vehicle not found. Please verify the plate number.");
        setMessageType("error");
        return;
      }

      const assignedSlot =
        parkingSlots.find((slot) => slot.vehicleId === vehicle.id)
          ?.slotNumber ||
        vehicle.assignedSlot ||
        "";

      const detectedSlot = formData.detectedSlot.trim().toUpperCase();

      if (!detectedSlot) {
        setMessage("Please enter the detected parking slot.");
        setMessageType("error");
        return;
      }

      const validSlot = parkingSlots.some(
        (slot) =>
          String(slot.slotNumber || "").trim().toUpperCase() === detectedSlot ||
          String(slot.id || "").trim().toUpperCase() === detectedSlot,
      );

      if (!validSlot) {
        setMessage("Detected parking slot not found. Check the slot number.");
        setMessageType("error");
        return;
      }

      const latestViolationsResponse = await api.get("/violations");
      if (!Array.isArray(latestViolationsResponse.data)) {
        throw new Error("Unexpected violation list response.");
      }

      const currentViolations = latestViolationsResponse.data;
      const violation = {
        id: getNextViolationId(currentViolations),
        vehicleId: vehicle.id,
        plateNumber: vehicle.plateNumber,
        driverName: vehicle.driverName,
        violationType: formData.violationType,
        assignedSlot,
        detectedSlot,
        description: formData.description,
        status: "pending",
        reportedAt: new Date().toISOString(),
      };

      const response = await api.post("/violations", violation);
      // json-server v1 always assigns its own id, so the saved record is
      // authoritative even when it differs from the submitted INC-xxx id.
      if (
        !response.data ||
        typeof response.data !== "object" ||
        response.data.id === undefined ||
        response.data.id === null
      ) {
        throw new Error("Unexpected violation report response.");
      }

      const savedViolation = response.data;
      const offense = getOffenseClassification(savedViolation, [
        savedViolation,
        ...currentViolations,
      ]);
      setMessage(
        offense.isProvisional
          ? `Report submitted and awaiting Admin review. If confirmed, this would be a ${offense.label.replace(
              "Potential ",
              "",
            )}.`
          : `Report submitted and awaiting Admin review. ${offense.label}; it will not count as a separate offense.`,
      );
      setMessageType("success");

      setFormData({
        plateNumber: "",
        violationType: "Wrong Parking Area",
        assignedSlot: "",
        detectedSlot: "",
        description: "",
      });
    } catch (error) {
      console.error("Unable to submit violation:", error);
      setMessage("Unable to submit report. Please try again.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="report-page">
      <header className="report-header">
        <button
          type="button"
          className="back-button"
          onClick={() => navigate("/security")}
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <p>SECURITY PERSONNEL</p>
        <h1>Report Parking Violation</h1>
        <span>Record and submit a parking violation for review.</span>
      </header>

      <main className="report-container">
        <section className="report-card">
          <div className="report-title">
            <AlertTriangle size={25} />
            <div>
              <h2>Violation Information</h2>
              <p>Complete the details below.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="report-field">
              <label>Vehicle Plate Number</label>
              <input
                name="plateNumber"
                value={formData.plateNumber}
                onChange={handleChange}
                placeholder="Example: ABC-1234"
                required
              />
            </div>

            <div className="report-field">
              <label>Violation Type</label>
              <select
                name="violationType"
                value={formData.violationType}
                onChange={handleChange}
              >
                <option>Wrong Parking Area</option>
                <option>Unauthorized Parking</option>
                <option>Expired Parking Pass</option>
                <option>Blocking Access</option>
                <option>Improper Parking</option>
                <option>Other</option>
              </select>
            </div>

            <div className="report-row">
              <div className="report-field">
                <label>Assigned Parking Slot</label>
                <input
                  name="assignedSlot"
                  value={formData.assignedSlot}
                  placeholder="Example: P-1-01"
                  readOnly
                />
              </div>

              <div className="report-field">
                <label>Detected Parking Slot</label>
                <input
                  name="detectedSlot"
                  value={formData.detectedSlot}
                  onChange={handleChange}
                  placeholder="Example: P-1-02"
                  required
                />
              </div>
            </div>

            <div className="report-field">
              <label>Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Describe the parking violation..."
                rows="4"
                required
              />
            </div>

            {message && (
              <div
                className={`report-message report-message-${messageType}`}
                role={messageType === "error" ? "alert" : "status"}
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              className="submit-report-button"
              disabled={loading || dataLoading}
            >
              <Send size={18} />
              {dataLoading
                ? "Loading report data..."
                : loading
                  ? "Submitting..."
                  : "Submit Violation Report"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default ReportViolation;
