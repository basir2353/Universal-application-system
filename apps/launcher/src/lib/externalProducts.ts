/**
 * Companion products launched from Azra OS suite picker.
 * AI Camera Monitoring UI lives in this monorepo (`apps/ai-camera-web`)
 * and talks to backend-system `/aicam` (same Railway API process).
 */

export type ExternalProduct = {
  id: "ai-camera-monitoring";
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  accentClass: string;
  iconLetter: string;
  gradientClass: string;
  /** Absolute or same-origin URL of the AI Camera web app. */
  launchUrl: string;
};

/**
 * Default: same-origin path on the existing Universal Vercel site (no new Vercel project).
 * Override with absolute VITE_AI_CAMERA_APP_URL when hosting elsewhere.
 */
const DEFAULT_AI_CAMERA_PATH = "/ai-camera/";

export function getAiCameraAppUrl(): string {
  const fromEnv = (import.meta.env.VITE_AI_CAMERA_APP_URL as string | undefined)?.trim();
  if (fromEnv && fromEnv.length > 0) {
    if (fromEnv.startsWith("http://") || fromEnv.startsWith("https://")) {
      return fromEnv.replace(/\/$/, "");
    }
    return fromEnv.startsWith("/") ? fromEnv : `/${fromEnv}`;
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${DEFAULT_AI_CAMERA_PATH}`.replace(/\/$/, "");
  }
  return DEFAULT_AI_CAMERA_PATH.replace(/\/$/, "");
}

export function getExternalProducts(): ExternalProduct[] {
  return [
    {
      id: "ai-camera-monitoring",
      name: "AI Camera Monitoring",
      shortName: "AI Cam",
      tagline: "Vision control plane on your backend",
      description:
        "Multi-brand CCTV, edge devices, and ERP connectors. Super Admin unlocks per business; sign in with that business admin email/password.",
      accentClass: "text-teal-400",
      iconLetter: "AI",
      gradientClass: "from-teal-400 to-cyan-700",
      launchUrl: getAiCameraAppUrl(),
    },
  ];
}

export function launchExternalProduct(product: ExternalProduct): void {
  window.open(product.launchUrl, "_blank", "noopener,noreferrer");
}
