import { existsSync, watch } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import { createApp } from "json-server/lib/app.js";
import { NormalizedAdapter } from "json-server/lib/adapters/normalized-adapter.js";
import { Observer } from "json-server/lib/adapters/observer.js";

import vehicleIds from "./vehicleIds.cjs";

const { getNextVehicleId } = vehicleIds;
const defaultDbFile = fileURLToPath(new URL("./db.json", import.meta.url));
const dbFile = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : defaultDbFile;
const port = Number.parseInt(process.env.PORT ?? "5000", 10);

if (!existsSync(dbFile)) {
  console.error(`Database file not found: ${dbFile}`);
  process.exit(1);
}

const adapter = new JSONFile(dbFile);
const observer = new Observer(new NormalizedAdapter(adapter));
const db = new Low(observer, {});
await db.read();

const jsonServerApp = createApp(db, { logger: false, static: [] });

let writing = false;
let vehicleCreateQueue = Promise.resolve();

const readRequestBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on("data", (chunk) => {
      size += chunk.length;

      if (size > 1_000_000) {
        reject(new Error("Payload too large."));
        req.destroy();
        return;
      }

      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

const addCorsHeaders = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader(
    "Access-Control-Allow-Headers",
    req.headers["access-control-request-headers"] || "Content-Type",
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,HEAD,PUT,PATCH,POST,DELETE",
  );
};

const sendJson = (req, res, statusCode, payload) => {
  addCorsHeaders(req, res);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
};

const handleCreateVehicle = async (req, res) => {
  let body;

  try {
    const rawBody = await readRequestBody(req);
    body = rawBody.trim() ? JSON.parse(rawBody) : {};

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      sendJson(req, res, 400, { error: "Body must be a JSON object" });
      return;
    }
  } catch (error) {
    console.error("Unable to read vehicle request:", error);
    sendJson(req, res, 400, { error: "Invalid vehicle request body." });
    return;
  }

  const createOperation = vehicleCreateQueue.then(async () => {
    const previousVehicles = db.data.vehicles;
    const previousSequence = db.data.vehicleIdSequence;
    const vehicles = Array.isArray(previousVehicles) ? previousVehicles : [];
    const { id, sequence } = getNextVehicleId(vehicles, previousSequence);
    const vehicle = { ...body, id };

    db.data.vehicles = [...vehicles, vehicle];
    db.data.vehicleIdSequence = sequence;
    writing = true;

    try {
      await db.write();
    } catch (error) {
      db.data.vehicles = previousVehicles;
      if (previousSequence === undefined) {
        delete db.data.vehicleIdSequence;
      } else {
        db.data.vehicleIdSequence = previousSequence;
      }
      throw error;
    } finally {
      writing = false;
    }

    return vehicle;
  });
  vehicleCreateQueue = createOperation.catch(() => {});

  try {
    const vehicle = await createOperation;
    sendJson(req, res, 201, vehicle);
  } catch (error) {
    console.error("Unable to create vehicle:", error);
    sendJson(req, res, 500, { error: "Unable to create the vehicle record." });
  }
};

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "POST" && pathname === "/vehicles") {
    void handleCreateVehicle(req, res);
    return;
  }

  jsonServerApp.attach(req, res);
});

server.listen(port, () => {
  console.log(
    `JSON Server with sequential vehicle IDs running on http://localhost:${port}`,
  );
  console.log(`Watching ${dbFile}`);
});

if (process.env.NODE_ENV !== "production") {
  let reloadTimer;
  watch(dbFile, () => {
    if (writing) return;

    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      db.read().catch((error) => {
        console.error("Unable to reload the database:", error);
      });
    }, 100);
  });
}
