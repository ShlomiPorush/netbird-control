// Modified by netbird-control on 2026-12-01. See NOTICE.md.
export const GRPC_API_ORIGIN = "";

export const getNetBirdUpCommand = () => {
  let cmd = "netbird up";
  if (GRPC_API_ORIGIN) {
    cmd += " --management-url " + GRPC_API_ORIGIN;
  }
  return cmd;
};

// pkgsDownloadUrl builds a NetBird client installer download link on
// pkgs.netbird.io. `path` is the platform path without a
// leading slash, e.g. "windows/x64" or "macos/universal".
export const pkgsDownloadUrl = (path: string) =>
  `https://pkgs.netbird.io/${path}`;
