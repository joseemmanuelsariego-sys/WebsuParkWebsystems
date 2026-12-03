import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Send } from "lucide-react";
import api from "../../services/api";
import {
  getNextViolationId,
  getOffenseClassification,
  getReportId,
  normalizePlateNumber,
} from "../../services/violationUtils";
import "./ReportViolation.css";

const getSlotValue = (slot) =>
  String(slot?.slotNumber || slot?.id || "").trim();

const normalizeSlotValue = (value) => String(value || "").trim();

const getVehicleAssignedSlot = (vehicle) => {
  const value = normalizeSlotValue(vehicle?.assignedSlot);

  return /^(none|n\/a|not assigned)$/i.test(value) ? "" : value;
};

const resolveAssignedSlot = (vehicle, parkingSlots) => {
  if (!vehicle) return "";

  const vehicleSlot = getVehicleAssignedSlot(vehicle);
  const matchedSlot = parkingSlots.find((slot) => {
    const slotValue = getSlotValue(slot);
    const slotId = normalizeSlotValue(slot.id);

    return (
      slotValue.toUpperCase() === vehicleSlot.toUpperCase() ||
      slotId.toUpperCase() === vehicleSlot.toUpperCase()
    );
  });

  if (matchedSlot) return getSlotValue(matchedSlot);
  if (vehicleSlot) return vehicleSlot;

  const assignedSlot = parkingSlots.find(
    (slot) =>
      normalizeSlotValue(slot.vehicleId) === normalizeSlotValue(vehicle.id),
  );

  return assignedSlot ? getSlotValue(assignedSlot) : "";
};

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
  const [slotLoadError, setSlotLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const submittingRef = useRef(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setDataLoading(true);
        setSlotLoadError("");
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
        setSlotLoadError(
          "Unable to load parking slots. Please refresh the page and try again.",
        );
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

      const assignedSlot = resolveAssignedSlot(vehicle, parkingSlots);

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

    if (submittingRef.current) return;
    submittingRef.current = true;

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

      const parkingSlotValues = parkingSlots
        .map(getSlotValue)
        .filter(Boolean);

      if (parkingSlotValues.length === 0) {
        setMessage(
          "No parking slots are available. Please contact the administrator.",
        );
        setMessageType("error");
        return;
      }

      const assignedSlot = normalizeSlotValue(formData.assignedSlot);
      const detectedSlot = normalizeSlotValue(formData.detectedSlot);
      const matchesParkingSlot = (value) =>
        parkingSlotValues.some(
          (slotValue) => slotValue.toUpperCase() === value.toUpperCase(),
        );

      if (!assignedSlot) {
        setMessage("Please select the assigned parking slot.");
        setMessageType("error");
        return;
      }

      const assignedIsValid =
        matchesParkingSlot(assignedSlot) ||
        assignedSlot.toUpperCase() ===
          getVehicleAssignedSlot(vehicle).toUpperCase();

      if (!assignedIsValid) {
        setMessage("Please select a valid assigned parking slot.");
        setMessageType("error");
        return;
      }

      if (!detectedSlot) {
        setMessage("Please select the detected parking slot.");
        setMessageType("error");
        return;
      }

      if (!matchesParkingSlot(detectedSlot)) {
        setMessage("Please select a valid detected parking slot.");
        setMessageType("error");
        return;
      }

      const latestViolationsResponse = await api.get("/violations");
      if (!Array.isArray(latestViolationsResponse.data)) {
        throw new Error("Unexpected violation list response.");
      }

      const currentViolations = latestViolationsResponse.data;
      const reportId = getNextViolationId(currentViolations);
      const violation = {
        reportId,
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
      // json-server v1 generates the primary key, so only the reportId and
      // the saved record shape are checked here.
      if (
        !response.data ||
        typeof response.data !== "object" ||
        getReportId(response.data) !== reportId
      ) {
        throw new Error("Unexpected violation report response.");
      }

      const savedViolation = response.data;
      const offense = getOffenseClassification(savedViolation, [
        savedViolation,
        ...currentViolations,
      ]);
      const confirmation = `Report ${reportId} submitted and awaiting Admin review.`;
      setMessage(
        offense.isProvisional
          ? `${confirmation} If confirmed, this would be a ${offense.label.replace(
              "Potential ",
              "",
            )}.`
          : `${confirmation} ${offense.label}; it will not count as a separate offense.`,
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
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const parkingSlotValues = [
    ...new Set(parkingSlots.map(getSlotValue).filter(Boolean)),
  ].sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true }),
  );
  const assignedSlotOptions = [
    ...new Set(
      [...parkingSlotValues, normalizeSlotValue(formData.assignedSlot)].filter(
        Boolean,
      ),
    ),
  ];
  const detectedSlotOptions = [
    ...new Set(
      [...parkingSlotValues, normalizeSlotValue(formData.detectedSlot)].filter(
        Boolean,
      ),
    ),
  ];
  const slotsUnavailable = !dataLoading && parkingSlotValues.length === 0;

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

          <form aria-label="Report violation form" onSubmit={handleSubmit}>
            <div className="report-field">
              <label htmlFor="plateNumber">Vehicle Plate Number</label>
              <input
                id="plateNumber"
                name="plateNumber"
                value={formData.plateNumber}
                onChange={handleChange}
                placeholder="Example: ABC-1234"
                required
              />
            </div>

            <div className="report-field">
              <label htmlFor="violationType">Violation Type</label>
              <select
                id="violationType"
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
                <label htmlFor="assignedSlot">Assigned Parking Slot</label>
                <select
                  id="assignedSlot"
                  name="assignedSlot"
                  value={formData.assignedSlot}
                  onChange={handleChange}
                  disabled={dataLoading || slotsUnavailable}
                  required
                >
                  <option value="">Select Assigned Parking Slot</option>
                  {assignedSlotOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                <small>
                  Auto-filled from the vehicle assignment. You can correct it if
                  needed.
                </small>
              </div>

              <div className="report-field">
                <label htmlFor="detectedSlot">Detected Parking Slot</label>
                <select
                  id="detectedSlot"
                  name="detectedSlot"
                  value={formData.detectedSlot}
                  onChange={handleChange}
                  disabled={dataLoading || slotsUnavailable}
                  required
                >
                  <option value="">Select Detected Parking Slot</option>
                  {detectedSlotOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                <small>
                  Select where the vehicle was actually detected. It is not
                  filled from the assigned slot.
                </small>
              </div>
            </div>

            {dataLoading && (
              <div className="report-message" role="status">
                Loading parking slots...
              </div>
            )}

            {!dataLoading && slotLoadError && (
              <div className="report-message report-message-error" role="alert">
                {slotLoadError}
              </div>
            )}

            {slotsUnavailable && !slotLoadError && (
              <div className="report-message" role="status">
                No parking slots are available. Please contact the
                administrator.
              </div>
            )}

            <div className="report-field">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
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
              disabled={
                loading || dataLoading || slotsUnavailable || Boolean(slotLoadError)
              }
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
