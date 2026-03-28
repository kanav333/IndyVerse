import type { Server as IoServer } from "socket.io";
import type { IncidentService } from "../services/incidentService.js";
import { log } from "../utils/logger.js";

export function registerIncidentSockets(io: IoServer, service: IncidentService) {
  io.on("connection", (socket) => {
    log.info("Socket connected", { id: socket.id });

    void service.emitList().catch((err) =>
      log.error("incident:list emit failed", { err })
    );

    socket.on("disconnect", (reason) => {
      log.info("Socket disconnected", { id: socket.id, reason });
    });
  });
}
