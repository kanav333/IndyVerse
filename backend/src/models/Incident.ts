import mongoose from "mongoose";

const locationSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    incident_id: { type: String, required: true, unique: true, index: true },
    type: { type: String, required: true },
    summary: { type: String, default: "" },
    /** ISO string from the originating detection */
    timestamp: { type: String },
    occurrence_count: { type: Number, default: 1 },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      required: true,
    },
    confidence: { type: Number, required: true },
    status: {
      type: String,
      enum: ["awaiting_review", "confirmed", "false_positive", "escalated", "closed", "monitoring"],
      default: "awaiting_review",
    },
    recommended_responders: { type: [String], default: [] },
    recommended_destination: { type: String, required: true },
    eta_minutes: { type: Number, required: true },
    voice_alert_url: { type: String, default: "" },
    clip_url: { type: String, default: "" },
    source: { type: String, default: "rules" },
    camera_id: { type: String },
    location: locationSchema,
    backup_destination: { type: String },
    destination_reason: { type: String, default: "" },
    event_type: { type: String },
    /** AI-generated plain-English reason why this detection was flagged */
    reason: { type: String, default: "" },
    /** Motion intensity 0–1 from ML fusion engine */
    motion_score: { type: Number },
    /** Multi-agency responder recommendation */
    primary_responder: { type: String, default: "" },
    secondary_responder: { type: String, default: "" },
    recommendation_reason: { type: String, default: "" },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        const o = ret as Record<string, unknown> & {
          createdAt?: Date;
          updatedAt?: Date;
          __v?: number;
          _id?: unknown;
        };
        o.created_at = o.createdAt;
        o.updated_at = o.updatedAt;
        delete o.createdAt;
        delete o.updatedAt;
        delete o.__v;
        delete o._id;
        return o;
      },
    },
  }
);

export const Incident = mongoose.model("Incident", incidentSchema);
