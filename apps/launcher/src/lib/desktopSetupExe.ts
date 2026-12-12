import { PLATFORM_EDITION } from "./edition";
import { DESKTOP_FEEDS, DESKTOP_REPO, DISTRIBUTION_FEED, DISTRIBUTION_REPO } from "./autoUpdateFeeds";

export function isTauriShell(): boolean {
  const w = window as Window & {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
    isTauri?: boolean;
  };
  return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__ || w.isTauri);
}

/** Local folder hint shown in UI. */
export const LOCAL_UPDATES_DIR_HINT = "%LOCALAPPDATA%\\AzraOS\\updates";

export type SetupChannel = "suite" | "distribution" | "education" | "mobizone" | "embroidery" | "taqreeb";

export function setupExeFileName(channel: SetupChannel, version: string): string {
  if (channel === "distribution") {
    return `Azra-OS-Distribution-System_${version}_x64-setup.exe`;
  }
  if (channel === "education") {
    return `EducationFlow-Management-System_${version}_x64-setup.exe`;
  }
  if (channel === "mobizone") {
    return `Azra-OS-MobiZone-ERP_${version}_x64-setup.exe`;
  }
  if (channel === "embroidery") {
    return `Embroidery-Factory-Management-System_${version}_x64-setup.exe`;
  }
  if (channel === "taqreeb") {
    return `Taqreeb-Hall-Management_${version}_x64-setup.exe`;
  }
  return `Azra-OS-Universal-Management-System_${version}_x64-setup.exe`;
}

export function setupExeDownloadUrl(channel: SetupChannel, version: string): string {
  if (channel === "distribution") {
    return DISTRIBUTION_FEED.downloadTag(version);
  }
  if (channel === "education") {
    return DESKTOP_FEEDS.education.downloadTag(version);
  }
  if (channel === "mobizone") {
    return DESKTOP_FEEDS.mobizone.downloadTag(version);
  }
  if (channel === "embroidery") {
    return DESKTOP_FEEDS.embroidery.downloadTag(version);
  }
  if (channel === "taqreeb") {
    return DESKTOP_FEEDS.taqreeb.downloadTag(version);
  }
  return DESKTOP_FEEDS.suite.downloadTag(version);
}

/** Current app edition → which setup channel to offer on the update banner. */
export function currentSetupChannel(): SetupChannel | null {
  if (PLATFORM_EDITION === "distribution") return "distribution";
  if (PLATFORM_EDITION === "education") return "education";
  if (PLATFORM_EDITION === "mobizone") return "mobizone";
  if (PLATFORM_EDITION === "embroidery") return "embroidery";
  if (PLATFORM_EDITION === "taqreeb") return "taqreeb";
  if (PLATFORM_EDITION === "suite") return "suite";
  return null;
}

/**
 * Download setup EXE to local AzraOS\updates and open the installer.
 * Falls back to browser tab when not running inside Tauri.
 */
export async function downloadAndOpenSetupExe(opts: {
  url: string;
  fileName: string;
}): Promise<{ path: string; mode: "tauri" | "browser" }> {
  if (isTauriShell()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await invoke<string>("download_and_open_setup_exe", {
      url: opts.url,
      fileName: opts.fileName,
    });
    return { path, mode: "tauri" };
  }
  window.open(opts.url, "_blank", "noopener,noreferrer");
  return { path: opts.url, mode: "browser" };
}

/** Open `%LOCALAPPDATA%\AzraOS\updates` in Explorer (desktop EXE only). */
export async function openLocalUpdatesFolder(): Promise<string> {
  if (!isTauriShell()) {
    throw new Error("Open folder is only available in the desktop EXE.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("open_updates_folder");
}

export { DESKTOP_REPO, DISTRIBUTION_REPO };
