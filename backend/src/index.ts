import { mkdir } from "node:fs/promises";
import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server as IoServer } from "socket.io";
import { env } from "./config/env.js";
import { assertMongoUriLooksValid } from "./config/mongoUri.js";
import { voicePublicDir, clipsPublicDir } from "./config/paths.js";
import { connectDb } from "./db/connect.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { demoRouter } from "./routes/demo.js";
import { cameraRouter } from "./routes/camera.js";
import { detectionsRouter } from "./routes/detections.js";
import { healthRouter } from "./routes/health.js";
import { incidentsRouter } from "./routes/incidents.js";
import { createIncidentService } from "./services/incidentService.js";
import { registerIncidentSockets } from "./sockets/registerIncidentSockets.js";
import { log } from "./utils/logger.js";

const app = express();
app.use(
  cors({
    origin: env.corsOrigin === "*" ? true : env.corsOrigin.split(","),
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
  })
);
app.use(express.json({ limit: "5mb" }));
app.use("/voice", express.static(voicePublicDir));
app.use("/clips", express.static(clipsPublicDir));

const httpServer = createServer(app);
const io = new IoServer(httpServer, {
  cors: { origin: env.corsOrigin === "*" ? true : env.corsOrigin.split(",") },
});

const incidentService = createIncidentService(io);

app.use(healthRouter);
app.use("/api", cameraRouter(io));
app.use("/api", detectionsRouter(incidentService));
app.use("/api", incidentsRouter(incidentService));
app.use("/api", demoRouter(incidentService));

app.use(errorHandler);

registerIncidentSockets(io, incidentService);

async function main() {
  const uri = env.mongodbUri;
  if (!uri) {
    log.error("MONGODB_URI is not set. Copy backend/.env.example to backend/.env.");
    process.exit(1);
  }
  assertMongoUriLooksValid(uri);
  await connectDb(uri);
  await mkdir(voicePublicDir, { recursive: true });
  await mkdir(clipsPublicDir, { recursive: true });

  httpServer.listen(env.port, () => {
    log.info(`Server listening on http://localhost:${env.port}`);
    log.info(`Socket.IO on same port (default path /socket.io/)`);
  });
}

main().catch((err) => {
  log.error("Fatal startup error", { err });
  process.exit(1);
});
