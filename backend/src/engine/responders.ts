import type {
  DetectionEvent,
  IncidentSeverity,
  ResponderTag,
} from "../types/index.js";

function isMedicalPersonDownLike(et: string): boolean {
  return (
    et === "possible_fall" ||
    et === "person_down" ||
    et === "medical_collapse" ||
    et === "collapse_with_bystander_distress" ||
    et === "person_down_with_bystander_attention" ||
    et === "person_down_motionless" ||
    et === "person_collapsed" ||
    et === "person_unconscious" ||
    et === "medical_emergency" ||
    et === "seizure_suspected"
  );
}

export interface ResponderRecommendation {
  primary_responder: string;
  secondary_responder: string;
  recommendation_reason: string;
  recommended_responders: ResponderTag[];
}

/**
 * Multi-agency recommendation engine.
 *
 * Returns structured { primary_responder, secondary_responder, recommendation_reason }
 * alongside the legacy flat array for backward compatibility.
 */
export function recommendResponderSet(
  d: DetectionEvent,
  severity: IncidentSeverity
): ResponderRecommendation {
  const { event_type, confidence, audio_distress } = d;
  const et = String(event_type);

  // ── Low-confidence fallback ──────────────────────────────────────
  if (confidence < 0.5) {
    return {
      primary_responder: "Monitor",
      secondary_responder: "",
      recommendation_reason: "Confidence below threshold — monitoring only.",
      recommended_responders: ["Monitor only"],
    };
  }

  // ── Collapse with bystander distress ────────────────────────────
  if (et === "collapse_with_bystander_distress") {
    return {
      primary_responder: "EMS",
      secondary_responder: "Police",
      recommendation_reason:
        "Person collapsed with distressed bystanders present — medical emergency with potential scene safety concern.",
      recommended_responders: ["EMS", "Police"],
    };
  }

  // ── Person down with bystander attention ────────────────────────
  if (et === "person_down_with_bystander_attention") {
    return {
      primary_responder: "EMS",
      secondary_responder: "",
      recommendation_reason:
        "Person down and bystanders responding — medical evaluation required.",
      recommended_responders: ["EMS"],
    };
  }

  // ── Fight / altercation with distress audio ──────────────────────
  if (et === "fight_with_distress_audio" || (audio_distress && (et === "possible_fight" || et === "altercation"))) {
    return {
      primary_responder: "Police",
      secondary_responder: "EMS",
      recommendation_reason:
        "Physical altercation with audio distress detected — law enforcement for scene control, EMS for potential injuries.",
      recommended_responders: ["Police", "EMS"],
    };
  }

  // ── Possible fight / altercation ────────────────────────────────
  if (et === "possible_fight" || et === "altercation" || et === "possible_altercation" || et === "aggressive_behavior") {
    if (confidence < 0.55) {
      return {
        primary_responder: "Monitor",
        secondary_responder: "",
        recommendation_reason: "Possible altercation — insufficient confidence for dispatch.",
        recommended_responders: ["Monitor only"],
      };
    }
    const secondary = severity === "high" || severity === "critical" ? "EMS" : "";
    return {
      primary_responder: "Police",
      secondary_responder: secondary,
      recommendation_reason:
        severity === "high" || severity === "critical"
          ? "High-severity altercation — Police for scene control, EMS on standby for injuries."
          : "Possible physical conflict — law enforcement dispatched.",
      recommended_responders: secondary ? ["Police", "EMS"] : ["Police"],
    };
  }

  // ── Crowd disturbance ───────────────────────────────────────────
  if (et === "crowd_disturbance") {
    return {
      primary_responder: "Police",
      secondary_responder: "",
      recommendation_reason:
        "Crowd disturbance — law enforcement for crowd management.",
      recommended_responders: ["Police"],
    };
  }

  // ── Verbal distress / conflict ──────────────────────────────────
  if (et === "verbal_distress_or_conflict") {
    if (confidence < 0.55) {
      return {
        primary_responder: "Monitor",
        secondary_responder: "",
        recommendation_reason: "Verbal conflict — low confidence, monitoring only.",
        recommended_responders: ["Monitor only"],
      };
    }
    return {
      primary_responder: "Police",
      secondary_responder: "",
      recommendation_reason:
        "Verbal distress or conflict — law enforcement for de-escalation.",
      recommended_responders: ["Police"],
    };
  }

  // ── Help-seeking behavior / distress signal ──────────────────────
  if (et === "help_seeking_behavior" || et === "distress_signal") {
    if (severity === "low" && confidence < 0.65) {
      return {
        primary_responder: "Monitor",
        secondary_responder: "",
        recommendation_reason: "Help-seeking signal at low confidence — monitoring.",
        recommended_responders: ["Monitor only"],
      };
    }
    return {
      primary_responder: "EMS",
      secondary_responder: "",
      recommendation_reason:
        "Distress signal detected — medical or welfare check required.",
      recommended_responders: ["EMS"],
    };
  }

  // ── Medical / person-down events ────────────────────────────────
  if (isMedicalPersonDownLike(et)) {
    if (audio_distress && confidence >= 0.7) {
      return {
        primary_responder: "EMS",
        secondary_responder: "Police",
        recommendation_reason:
          "Medical emergency with audio distress — EMS for patient care, Police for scene safety.",
        recommended_responders: ["EMS", "Police"],
      };
    }
    if (severity === "low" && confidence < 0.65) {
      return {
        primary_responder: "Monitor",
        secondary_responder: "",
        recommendation_reason: "Possible person-down — low confidence, monitoring only.",
        recommended_responders: ["Monitor only"],
      };
    }
    return {
      primary_responder: "EMS",
      secondary_responder: "",
      recommendation_reason:
        "Person-down or medical event detected — EMS dispatch required.",
      recommended_responders: ["EMS"],
    };
  }

  // ── Audio-only distress ──────────────────────────────────────────
  if (et === "distress_audio_only") {
    if (confidence >= 0.65) {
      return {
        primary_responder: "EMS",
        secondary_responder: "",
        recommendation_reason: "Audio distress signal detected — welfare check dispatched.",
        recommended_responders: ["EMS"],
      };
    }
    return {
      primary_responder: "Monitor",
      secondary_responder: "",
      recommendation_reason: "Audio signal — confidence insufficient for dispatch.",
      recommended_responders: ["Monitor only"],
    };
  }

  // ── Critical severity catch-all ──────────────────────────────────
  if (severity === "critical") {
    return {
      primary_responder: "EMS",
      secondary_responder: "Police",
      recommendation_reason: "Critical severity event — full emergency response.",
      recommended_responders: ["EMS", "Police"],
    };
  }

  // ── Default ─────────────────────────────────────────────────────
  if (severity === "low") {
    return {
      primary_responder: "Monitor",
      secondary_responder: "",
      recommendation_reason: "Low-severity event — monitoring only.",
      recommended_responders: ["Monitor only"],
    };
  }
  return {
    primary_responder: "EMS",
    secondary_responder: "",
    recommendation_reason: "Elevated-severity event — EMS dispatched.",
    recommended_responders: ["EMS"],
  };
}

/**
 * Legacy flat-array wrapper for backward compatibility.
 */
export function recommendResponders(
  d: DetectionEvent,
  severity: IncidentSeverity
): ResponderTag[] {
  return recommendResponderSet(d, severity).recommended_responders;
}
