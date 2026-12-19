export interface FileFingerprint {
  modifiedMs: number;
  size: number;
  hash: string;
}

/** Content identity used to detect changes made outside SuperNotas. */
export function sameFingerprint(
  first: FileFingerprint | null | undefined,
  second: FileFingerprint | null | undefined,
): boolean {
  if (!first || !second) return false;
  return first.size === second.size && first.hash === second.hash;
}
