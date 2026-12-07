import type { FeatureMode, Screen } from "./store";

export type AuditFixture = {
  screen: Screen;
  featureMode?: FeatureMode;
  onboardingStep?: number;
  onboardingComplete?: boolean;
  postVibeProfile?: boolean;
  userName?: string;
  userPronouns?: string;
  lastVibeName?: string;
  scores?: Record<string, number>;
  chosenTop?: string;
  locked?: boolean;
  plan?: { exists: boolean; locked: boolean; style: string; title: string; durationHours: number; stops: string[] };
};

const idNumber = (id: string) => Number(id.slice(0, 2));

/**
 * Maps a reference-manifest screen to a deterministic, local fixture.
 * This is intentionally dev/audit-only: it makes screenshot capture repeatable
 * without changing the persisted user journey or production routing.
 */
export function fixtureForReference(id: string): AuditFixture | undefined {
  if (!/^\d{2}\.\d{2}$/.test(id)) return undefined;
  if (id === "01.01") return { screen: "welcome" };
  const onboardingSteps: Record<string, number> = {
    "01.02": 1,
    "01.03": 2,
    "01.04": 3,
    "01.05": 4,
    "01.06": 5,
    "01.07": 6,
  };
  if (onboardingSteps[id]) {
    return { screen: "profile", onboardingStep: onboardingSteps[id], userName: "Ishaan" };
  }
  if (id === "01.08") return { screen: "reveal", onboardingComplete: true, lastVibeName: "LOUD GIVER", userName: "Ishaan" };
  if (id === "01.09") return { screen: "profile", onboardingStep: 9, userName: "Ishaan", userPronouns: "he / him" };
  if (id === "01.10") return { screen: "preferenceIntro", onboardingStep: 10, userName: "Ishaan", userPronouns: "he / him" };
  if (id === "01.11") return { screen: "preferences", onboardingStep: 11, userName: "Ishaan", userPronouns: "he / him" };
  if (id === "01.12") return { screen: "profile", onboardingStep: 12, userName: "Ishaan", userPronouns: "he / him", lastVibeName: "LOUD GIVER" };
  if (id === "01.13") return { screen: "profile", onboardingComplete: true, postVibeProfile: true, userName: "Ishaan", userPronouns: "he / him", lastVibeName: "LOUD GIVER" };

  // The rewritten Swipe Gate is the actual 12-card assessment route. The old
  // daily-check-in reuse screen must never be used for these references.
  if (id === "02.01" || id === "02.02" || id === "02.03") return { screen: "assessment", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };
  if (id === "02.04" || id === "02.05") return { screen: "discover", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER", locked: id === "02.05" };
  if (id === "03.01") return { screen: "vibe", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LAST-MINUTE CLIMBER", chosenTop: "SPONT", scores: { ENRG: 75, AFFIL: 45, TALK: 42, CROWD: 38, MOVE: 72, ROAM: 86 } };
  if (id === "03.02") return { screen: "vibe", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOCKED-IN TABLE-TALKER", chosenTop: "TALK", scores: { ENRG: 44, AFFIL: 76, TALK: 82, CROWD: 36, MOVE: 22, ROAM: 28 } };
  if (id === "03.03") return { screen: "vibe", onboardingComplete: true, userName: "Ishaan", lastVibeName: "PEAK FLOOR-FILLER", chosenTop: "ENRG", scores: { ENRG: 92, AFFIL: 38, TALK: 30, CROWD: 88, MOVE: 94, ROAM: 70 } };
  if (id === "03.04") return { screen: "vibe", onboardingComplete: true, userName: "Ishaan", lastVibeName: "FRONT-ROW INSIDER", chosenTop: "MOVE", scores: { ENRG: 22, AFFIL: 82, TALK: 74, CROWD: 42, MOVE: 18, ROAM: 30 } };
  if (idNumber(id) === 4) return { screen: "discover", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };

  // These groups used to fall through to the generic flow-state gallery.
  // Keep each documented family on a named, interactive React Native route.
  if (id === "05.03") return { screen: "discover", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };
  if (id.startsWith("05.")) return { screen: "feature", featureMode: "nowPlaying", onboardingComplete: true, userName: "Ishaan" };
  if (id === "06.04") return { screen: "discover", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };
  if (id.startsWith("06.")) return { screen: "feature", featureMode: "outNow", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("07.")) return { screen: "feature", featureMode: "invites", onboardingComplete: true, userName: "Ishaan" };
  if (id === "08.01") return { screen: "discover", onboardingComplete: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };
  if (id === "08.02" || id === "08.03") return { screen: "feature", featureMode: "notifications", onboardingComplete: true, userName: "Ishaan" };

  if (id === "06.01" || id === "06.04" || id.startsWith("07.") || id.startsWith("08.")) {
    return { screen: "feature", featureMode: id.startsWith("07.") ? "gathering" : id === "08.01" ? "notifications" : "flowStates" };
  }
  if (id.startsWith("14.")) return { screen: id === "14.01" || id === "14.08" ? "rooms" : "peopleSearch", featureMode: "flowStates" };
  if (id.startsWith("15.")) return { screen: "feature", featureMode: "nightViewing", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("20.")) return { screen: "people", onboardingComplete: true };
  if (id.startsWith("29.")) return { screen: "profileHome", onboardingComplete: true, postVibeProfile: true, userName: "Ishaan", lastVibeName: "LOUD GIVER" };
  if (id === "30.01" || id === "30.02") return { screen: "feature", featureMode: "settings" };
  if (id === "30.03") return { screen: "feature", featureMode: "blocked" };
  if (id === "30.04") return { screen: "feature", featureMode: "muted" };
  if (id === "30.05") return { screen: "feature", featureMode: "privacy" };
  if (id === "30.06") return { screen: "feature", featureMode: "notifications" };

  if (id.startsWith("09.") || id.startsWith("10.") || id.startsWith("11.") || id.startsWith("12.") || id.startsWith("13.") || id.startsWith("15.") || id.startsWith("16.") || id.startsWith("17.")) {
    return {
      screen: "shuffl",
      onboardingComplete: true,
      locked: id === "09.01" || id === "09.12",
      userName: "Ishaan",
      plan: { exists: true, locked: id.startsWith("16.") || id.startsWith("17."), style: "Settle Then Roam", title: "Tonight, out together", durationHours: 4, stops: ["Khan Market", "The Back Room", "Supper at Nine"] },
    };
  }
  if (id.startsWith("18.") || id.startsWith("19.")) return { screen: "feature", featureMode: "pinboard", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("21.")) return { screen: "feature", featureMode: "stories", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("22.")) return { screen: "people", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("23.")) return { screen: "peopleSearch", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("24.")) return { screen: "feature", featureMode: "visitor", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("25.")) return { screen: "feature", featureMode: "gathering", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("26.")) return { screen: "feature", featureMode: id === "26.02" ? "visitor" : "inbox", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("27.")) return { screen: "feature", featureMode: "posts", onboardingComplete: true, userName: "Ishaan" };
  if (id.startsWith("28.")) return { screen: "feature", featureMode: id === "28.03" ? "blockNight" : "report", onboardingComplete: true, userName: "Ishaan" };
  if (id === "31.01") return { screen: "feature", featureMode: "nowPlaying", onboardingComplete: true, userName: "Ishaan" };
  if (id === "31.03") return { screen: "feature", featureMode: "nightsEmpty", onboardingComplete: true, userName: "Ishaan" };
  return { screen: "feature", featureMode: "flowStates", onboardingComplete: true, userName: "Ishaan" };
}

export function auditReferenceFromUrl(): string {
  // React Native exposes a partial `window` object without a browser
  // location. Audit query parameters are web-only; native builds must boot
  // normally instead of crashing while reading window.location.search.
  if (typeof window === "undefined" || !window.location) return "";
  const fromSearch = new URLSearchParams(window.location.search).get("audit");
  if (fromSearch) return fromSearch;
  // React Native Web can expose a partial Location object in static exports;
  // read href as a fallback so `?audit=02.01` cannot silently disappear.
  const match = String(window.location.href ?? "").match(/[?&]audit=([^&#]+)/i);
  return match ? decodeURIComponent(match[1]) : "";
}
