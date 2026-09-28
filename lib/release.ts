export const RELEASES = [
  { version: "1.1", name: "Fresh Start" },
  { version: "1.2", name: "Smooth Updates" },
  { version: "1.3", name: "Notification Alerts" },
  { version: "1.4", name: "Multi-Role Accounts" },
] as const;

export const CURRENT_RELEASE = RELEASES.at(-1)!;
