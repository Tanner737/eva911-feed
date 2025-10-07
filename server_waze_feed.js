import express from "express";
import cors from "cors";
import helmet from "helmet";

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());

// --- simple in‑memory truck store (same as your local build)
const TRUCKS = {};               // { id: {lat, lon, speedKph, headingDeg, status, updatedAtISO, description} }
const PROVIDER = process.env.PROVIDER || "EVA911";

// health for Render
app.get("/healthz", (req, res) => res.json({ ok: true }));

// receive telemetry from your tablet/script
app.post("/api/trucks/telemetry", (req, res) => {
  const { id, lat, lon, speedKph, headingDeg, status, description } = req.body || {};
  if (!id || lat == null || lon == null) return res.status(400).json({ ok:false, error:"id, lat, lon required" });

  TRUCKS[id] = {
    id,
    lat: Number(lat),
    lon: Number(lon),
    speedKph: Number(speedKph || 0),
    headingDeg: Number(headingDeg || 0),
    status: status || "ENROUTE",
    description: description || "Emergency response",
    updatedAtISO: new Date().toISOString()
  };
  res.json({ ok: true });
});

// debug view
app.get("/api/trucks", (_req, res) => res.json({ ok: true, trucks: TRUCKS }));

// Waze Partner Feed
app.get("/api/waze/partner-feed", (_req, res) => {
  const now = Date.now();
  const incidents = Object.values(TRUCKS)
    .filter(t => now - Date.parse(t.updatedAtISO) <= 90_000) // freshness window 90s
    .map(t => ({
      id: `eva-truck-${t.id}-${Date.parse(t.updatedAtISO)}`,
      type: "EMERGENCY_VEHICLE",
      subtype: "FIRE_TRUCK",
      description: t.description,
      starttime: t.updatedAtISO,
      location: {
        lat: t.lat,
        lon: t.lon
      },
      heading: t.headingDeg,
      speedKph: t.speedKph,
      reliability: 0.9,
      source: PROVIDER,
      last_update: t.updatedAtISO
    }));

  res.json({
    version: "1.0",
    provider: PROVIDER,
    generated_at: new Date().toISOString(),
    incidents,
    closures: []
  });
});

const PORT = process.env.PORT || 8080; // Render sets PORT
app.listen(PORT, () => {
  console.log(`EVA911 feed listening on http://localhost:${PORT}`);
});
