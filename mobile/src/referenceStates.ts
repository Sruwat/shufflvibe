export type ReferenceState = {
  id: string;
  title: string;
  flow: number;
  state: number;
};

/**
 * Stable IDs for the states currently rendered by the onboarding wizard.
 * These IDs intentionally point at the canonical reference inventory instead
 * of using React step numbers, so inserting a screen does not break audit data.
 */
export const onboardingReferenceByStep: Record<number, ReferenceState> = {
  1: { id: "01.02", title: "Name", flow: 1, state: 2 },
  2: { id: "01.03", title: "Picture", flow: 1, state: 3 },
  3: { id: "01.04", title: "Face scan", flow: 1, state: 4 },
  4: { id: "01.05", title: "Mobile number", flow: 1, state: 5 },
  5: { id: "01.06", title: "OTP code", flow: 1, state: 6 },
  6: { id: "01.07", title: "What this is for", flow: 1, state: 7 },
  7: { id: "02.01", title: "The swipe game", flow: 2, state: 1 },
  8: { id: "01.08", title: "Vibe reveal", flow: 1, state: 8 },
  9: { id: "01.09", title: "Pronouns", flow: 1, state: 9 },
  10: { id: "01.10", title: "Before the sliders", flow: 1, state: 10 },
  11: { id: "01.11", title: "Preference sliders", flow: 1, state: 11 },
  12: { id: "01.12", title: "You're ready", flow: 1, state: 12 },
};

export const onboardingUnwiredReferences = [
  "01.01", // Welcome
] as const;
