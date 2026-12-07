/**
 * Canonical Vibe Screen copy from the product reference data.
 * Keeping this in one typed module prevents individual screens from drifting
 * back to the legacy CROWD/ROAM vocabulary.
 */
export type VibePole = "LOW" | "HIGH";

export const VIBE_CLAUSES: Record<string, [string, string]> = {
  ENRG: ["you are not chasing the peak", "you are going until it is over"],
  AFFIL: ["you came to meet the room", "you came with your people and you are staying with them"],
  TALK: ["you would rather it got loud enough to stop talking", "you want somewhere you can actually hear each other"],
  FOCUS: ["you do not need anything on — you are the event", "you want something to watch, and to be near it"],
  MOVE: ["you will find a good table and keep it", "you will be on your feet before midnight"],
  SPONT: ["it was booked on Tuesday", "you will decide where you are going once you are already out"],
};

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function vibeDescription(factors: string[], scores: Record<string, number>): string {
  const ordered = factors.filter((factor) => VIBE_CLAUSES[factor]).slice(0, 2);
  if (!ordered.length) return "Your vibe is the shape you bring to the night, and it only lasts today.";
  const clauses = ordered.map((factor) => VIBE_CLAUSES[factor][(scores[factor] ?? 0) >= 50 ? 1 : 0]);
  return `${titleCase(clauses[0])}${clauses[1] ? `, and ${clauses[1]}` : ""}.`;
}

export function canonicalVibeFactor(factor: string): string {
  if (factor === "CROWD") return "FOCUS";
  if (factor === "ROAM" || factor === "GAMES") return "SPONT";
  return factor;
}
