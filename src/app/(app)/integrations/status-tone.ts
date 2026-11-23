import type { Tone } from "@/components/app/kit";

/** Pill tone for a connection or integration status (green ready, amber/orange attention, red broken). */
export function statusTone(status: string): Tone {
  switch (status) {
    case "CONNECTED":
    case "OPERATIONAL":
      return "green";
    case "EXPIRED":
    case "REVOKED":
    case "ERROR":
      return "red";
    case "AUTHORIZATION_REQUIRED":
    case "CREDENTIALS_MISSING":
      return "amber";
    case "PERMISSION_RESTRICTED":
    case "TEMPORARILY_UNAVAILABLE":
      return "orange";
    default:
      return "slate";
  }
}
