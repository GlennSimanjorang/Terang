// tsx's Windows IPC path uses os.userInfo() when the POSIX geteuid API is absent.
// Supply a stable process suffix for constrained Node 22 Windows sessions.
if (process.platform === "win32" && typeof process.geteuid !== "function") {
  process.geteuid = () => 0;
}
