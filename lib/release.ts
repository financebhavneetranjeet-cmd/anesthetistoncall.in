export const RELEASES = [
  { version: "1.1", name: "Fresh Start" },
  { version: "1.2", name: "Smooth Updates" },
] as const;

export const CURRENT_RELEASE = RELEASES.at(-1)!;
