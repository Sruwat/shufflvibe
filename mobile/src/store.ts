import { create } from "zustand";
import { Action } from "./algorithms";
import { Factor } from "./data";
import {
  AssessmentState,
  createAssessment,
  createPreferences,
  PreferenceState,
} from "./fullEngine";
import * as SecureStore from "expo-secure-store";
import { splitSecureStoreValue } from "./secureStoreChunks";
import { Platform } from "react-native";
import type { AuthUser, FullFlowReferenceData } from "./services";
import { initialTabHistories, tabForScreen, type RootTab } from "./routeKernel";
export type FeatureMode =
  | "venue"
  | "customOuting"
  | "venuePicker"
  | "activePlan"
  | "arrival"
  | "feedback"
  | "notifications"
  | "inbox"
  | "chat"
  | "visitor"
  | "editProfile"
  | "history"
  | "privacy"
  | "settings"
  | "report"
  | "support"
  | "music"
  | "stories"
  | "pinboard"
  | "gathering"
  | "blocked"
  | "muted"
  | "colourCard"
  | "profileDark"
  | "blockNight"
  | "posts"
  | "nowPlaying"
  | "outNow"
  | "invites"
  | "nightViewing"
  | "nightsEmpty"
  | "flowStates";
export type DemoRoomState = {
  id?: string;
  name: string;
  public: boolean;
  cohosts: string[];
  members: string[];
  requests: string[];
  accepted: string[];
};
export type DemoPlanState = {
  id?: string;
  exists: boolean;
  locked: boolean;
  style: string;
  title: string;
  durationHours: number;
  stops: string[];
  chemistry?: Record<string, unknown>;
};
export type NightLibraryEntry = DemoPlanState & { savedAt: string; roomId?: string };
export type DemoCapsuleState = {
  id?: string;
  roomId?: string;
  status?: "awaiting_approval" | "approved";
  members: string[];
  approvals: Record<string, boolean>;
};
export type SkeletonState = {
  stops: number;
  energy: number;
  crowd: number;
  tags: string[];
  stopDurations: number[];
  updatedAt: string;
};
export type NightFilters = { distance: string; budget: string; window: string; types: string[]; food: boolean; liveMusic: boolean; dressedUp: boolean };
export type HeldTap = { kind: "invite" | "request" | "message"; personName: string; nightName: string; info: string; targetId?: string };
export type Screen =
  | "welcome"
  | "intro"
  | "login"
  | "profile"
  | "preferenceOffer"
  | "preferenceIntro"
  | "preferences"
  | "instructions"
  | "dailyCheckin"
  | "assessment"
  | "reveal"
  | "discover"
  | "vibe"
  | "people"
  | "peopleSearch"
  | "playMenu"
  | "shuffl"
  | "search"
  | "plans"
  | "rooms"
  | "profileHome"
  | "control"
  | "feature";
type State = {
  screen: Screen;
  authMode: "signin" | "create";
  hydrated: boolean;
  authHydrating: boolean;
  isAuthenticated: boolean;
  authUser: AuthUser | null;
  onboardingComplete: boolean;
  onboardingStep: number;
  onboardingPhone: string;
  onboardingOtp: string;
  faceScanVerified: boolean;
  vibeReplay: boolean;
  lastVibeDate: string;
  lastVibeName: string;
  reuseLastVibe: boolean;
  featureMode: FeatureMode;
  auditReferenceId: string;
  /** Authoritative copy/rules loaded from the Full Flow Understanding database. */
  referenceData: FullFlowReferenceData | null;
  assessmentIndex: number;
  scores: Partial<Record<Factor, number>>;
  actions: Record<string, Action>;
  assessment: AssessmentState;
  preferences: PreferenceState;
  room: DemoRoomState;
  plan: DemoPlanState;
  nightLibrary: NightLibraryEntry[];
  skeleton: SkeletonState;
  locked: boolean;
  runningNight: boolean;
  postVibeProfile: boolean;
  userName: string;
  userPronouns: string;
  userBio: string;
  avatarUri: string;
  activeConversation: string;
  activeGatheringId: string;
  selectedVenueName: string;
  savedVenueNames: string[];
  pendingVenueShare: string;
  activeMusic: string;
  selectedPersonId: string;
  selectedPersonName: string;
  nightFilters: NightFilters;
  heldTap: HeldTap | null;
  tabHistories: Record<RootTab, string[]>;
  routeStack: Screen[];
  overlayStack: string[];
  set: (p: Partial<State>) => void;
  navigate: (screen: Screen, options?: { featureMode?: FeatureMode; replace?: boolean; sourceRoute?: Screen }) => void;
  goBack: () => void;
  pushOverlay: (route: string) => void;
  popOverlay: () => void;
  reset: () => void;
};
const initialRoom = (): DemoRoomState => ({
  name: "Aarav’s Friday Room",
  public: false,
  cohosts: [],
  members: ["Aarav"],
  requests: [],
  accepted: [],
});
const initialPlan = (): DemoPlanState => ({
  exists: false,
  locked: false,
  style: "Settle Then Roam",
  title: "Tonight, out together",
  durationHours: 4,
  stops: [],
});
const initialCapsule = (): DemoCapsuleState => ({
  members: ["Bela", "Chirag"],
  approvals: { Bela: false, Chirag: false },
});
const initialSkeleton = (): SkeletonState => ({
  stops: 1,
  energy: 50,
  crowd: 50,
  tags: [],
  stopDurations: [1],
  updatedAt: "",
});
const initialNightFilters = (): NightFilters => ({ distance: "Anywhere in NCR", budget: "Any budget", window: "21–01", types: [], food: false, liveMusic: false, dressedUp: false });
const STORAGE_KEY = "shuffl.frontend-demo.v1";
const STORAGE_MANIFEST_KEY = `${STORAGE_KEY}.manifest`;
const STORAGE_PART_PREFIX = `${STORAGE_KEY}.part`;
type SavedState = Pick<
  State,
  | "onboardingComplete"
  | "onboardingStep"
  | "onboardingPhone"
  | "onboardingOtp"
  | "faceScanVerified"
  | "lastVibeDate"
  | "lastVibeName"
  | "assessmentIndex"
  | "assessment"
  | "actions"
  | "scores"
  | "preferences"
  | "userName"
  | "userPronouns"
  | "userBio"
  | "avatarUri"
  | "plan"
  | "nightLibrary"
  | "room"
  | "skeleton"
  | "activeMusic"
  | "savedVenueNames"
  | "nightFilters"
  | "heldTap"
>;
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saveChain = Promise.resolve();
let storageRevision = 0;

// Expo SecureStore is native-only. The web preview needs a real persistence
// adapter as well, otherwise every reload logs a restore failure and starts a
// fresh session. Keep the same keys and chunking semantics on web via the
// browser's local storage; native builds continue using SecureStore.
async function storageGet(key: string) {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string) {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageDelete(key: string) {
  if (Platform.OS === "web") {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

function parseManifest(value: string | null) {
  if (!value) return undefined;
  const separator = value.lastIndexOf(":");
  if (separator < 1) return undefined;
  const generation = value.slice(0, separator);
  const count = Number(value.slice(separator + 1));
  return generation && Number.isInteger(count) && count > 0
    ? { generation, count }
    : undefined;
}

async function readSavedState() {
  const manifest = parseManifest(
    await storageGet(STORAGE_MANIFEST_KEY),
  );
  if (!manifest) return storageGet(STORAGE_KEY);
  const parts: string[] = [];
  for (let index = 0; index < manifest.count; index++) {
    const part = await storageGet(
      `${STORAGE_PART_PREFIX}.${manifest.generation}.${index}`,
    );
    if (part === null)
      throw new Error("Saved SHFFL state is incomplete.");
    parts.push(part);
  }
  return parts.join("");
}

async function saveState(snapshot: SavedState) {
  const serialized = JSON.stringify(snapshot);
  const chunks = splitSecureStoreValue(serialized);
  const previous = parseManifest(
    await storageGet(STORAGE_MANIFEST_KEY),
  );
  const generation = `${Date.now().toString(36)}-${(++storageRevision).toString(36)}`;
  for (let index = 0; index < chunks.length; index++) {
    await storageSet(
      `${STORAGE_PART_PREFIX}.${generation}.${index}`,
      chunks[index],
    );
  }
  await storageSet(
    STORAGE_MANIFEST_KEY,
    `${generation}:${chunks.length}`,
  );
  await storageDelete(STORAGE_KEY);
  if (previous) {
    for (let index = 0; index < previous.count; index++) {
      await storageDelete(
        `${STORAGE_PART_PREFIX}.${previous.generation}.${index}`,
      );
    }
  }
}

async function clearSavedState() {
  const manifest = parseManifest(
    await storageGet(STORAGE_MANIFEST_KEY),
  );
  await storageDelete(STORAGE_KEY);
  await storageDelete(STORAGE_MANIFEST_KEY);
  if (manifest) {
    for (let index = 0; index < manifest.count; index++) {
      await storageDelete(
        `${STORAGE_PART_PREFIX}.${manifest.generation}.${index}`,
      );
    }
  }
}
export const useApp = create<State>((set) => ({
  screen: "welcome",
  authMode: "signin",
  hydrated: false,
  authHydrating: true,
  isAuthenticated: false,
  authUser: null,
  onboardingComplete: false,
  onboardingStep: 1,
  onboardingPhone: "",
  onboardingOtp: "",
  faceScanVerified: false,
  vibeReplay: false,
  lastVibeDate: "",
  lastVibeName: "",
  reuseLastVibe: false,
  featureMode: "settings",
  auditReferenceId: "",
  referenceData: null,
  assessmentIndex: 0,
  scores: {},
  actions: {},
  assessment: createAssessment(),
  preferences: createPreferences(),
  room: initialRoom(),
  plan: initialPlan(),
  nightLibrary: [],
  skeleton: initialSkeleton(),
  locked: true,
  runningNight: false,
  postVibeProfile: false,
  userName: "",
  userPronouns: "",
  userBio: "",
  avatarUri: "",
  activeConversation: "Friday Room",
  activeGatheringId: "",
  selectedVenueName: "",
  savedVenueNames: [],
  pendingVenueShare: "",
  activeMusic: "",
  selectedPersonId: "",
  selectedPersonName: "",
  nightFilters: initialNightFilters(),
  heldTap: null,
  tabHistories: initialTabHistories(),
  routeStack: [],
  overlayStack: [],
  set: (p) => set((state) => {
    if (!p.screen || p.screen === state.screen) return p;
    const tab = tabForScreen(p.screen);
    if (!tab) return { ...p, routeStack: [...state.routeStack, state.screen] };
    const histories = { ...state.tabHistories };
    const current = histories[tab] ?? [];
    histories[tab] = current[current.length - 1] === p.screen
      ? current
      : [...current.filter((item) => item !== p.screen), p.screen];
    return { ...p, tabHistories: histories };
  }),
  navigate: (screen, options) => set((state) => {
    const tab = tabForScreen(screen);
    const histories = { ...state.tabHistories };
    const source = options?.sourceRoute ?? state.screen;
    const routeStack = tab || options?.replace || source === screen
      ? state.routeStack
      : [...state.routeStack, source];
    if (tab) {
      const current = histories[tab] ?? [];
      histories[tab] = options?.replace ? [...current.slice(0, -1), screen] : [...current.filter((item) => item !== screen), screen];
    }
    return {
      screen,
      ...(options?.featureMode ? { featureMode: options.featureMode } : {}),
      tabHistories: histories,
      routeStack,
    };
  }),
  goBack: () => set((state) => {
    if (state.overlayStack.length) return { overlayStack: state.overlayStack.slice(0, -1) };
    const tab = tabForScreen(state.screen);
    if (!tab) {
      const previous = state.routeStack[state.routeStack.length - 1] ?? "discover";
      return { screen: previous, routeStack: state.routeStack.slice(0, -1) };
    }
    const current = state.tabHistories[tab] ?? [];
    if (current.length <= 1) return { screen: current[0] as Screen };
    const nextHistory = current.slice(0, -1);
    return { screen: nextHistory[nextHistory.length - 1] as Screen, tabHistories: { ...state.tabHistories, [tab]: nextHistory } };
  }),
  pushOverlay: (route) => set((state) => ({ overlayStack: [...state.overlayStack, route] })),
  popOverlay: () => set((state) => ({ overlayStack: state.overlayStack.slice(0, -1) })),
  reset: () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveChain = saveChain
      .then(clearSavedState)
      .catch((error) =>
        console.warn("SHFFL state could not be cleared.", error),
      );
    set({
      screen: "welcome",
      authMode: "signin",
      hydrated: true,
      authHydrating: false,
      isAuthenticated: false,
      authUser: null,
      onboardingComplete: false,
      onboardingStep: 1,
      onboardingPhone: "",
      onboardingOtp: "",
      faceScanVerified: false,
      vibeReplay: false,
      lastVibeDate: "",
      lastVibeName: "",
      reuseLastVibe: false,
      featureMode: "settings",
      auditReferenceId: "",
      referenceData: null,
      assessmentIndex: 0,
      scores: {},
      actions: {},
      assessment: createAssessment(),
      preferences: createPreferences(),
      room: initialRoom(),
      plan: initialPlan(),
      nightLibrary: [],
      skeleton: initialSkeleton(),
      locked: true,
      runningNight: false,
      postVibeProfile: false,
      userName: "",
      userPronouns: "",
      userBio: "",
      avatarUri: "",
      activeConversation: "Friday Room",
      activeGatheringId: "",
      selectedVenueName: "",
      savedVenueNames: [],
      pendingVenueShare: "",
      activeMusic: "",
      selectedPersonId: "",
      selectedPersonName: "",
      nightFilters: initialNightFilters(),
      heldTap: null,
      tabHistories: initialTabHistories(),
      routeStack: [],
      overlayStack: [],
    });
  },
}));

export async function hydrateDemoState() {
  try {
    const raw = await readSavedState();
    if (raw) {
      const saved = JSON.parse(raw) as Partial<SavedState>;
      if (saved.onboardingComplete) {
        const completedToday = saved.lastVibeDate === today();
        useApp
          .getState()
          .set({
            ...saved,
            authHydrating: false,
            isAuthenticated: false,
            authUser: null,
            savedVenueNames: saved.savedVenueNames ?? [],
            nightFilters: saved.nightFilters ?? initialNightFilters(),
            nightLibrary: saved.nightLibrary ?? [],
            assessment: saved.assessment ?? createAssessment(),
            assessmentIndex: saved.assessmentIndex ?? 0,
            actions: saved.actions ?? {},
            skeleton: saved.skeleton ?? initialSkeleton(),
            screen: "discover",
            locked: !completedToday,
            hydrated: true,
          });
        return;
      }
      if ((saved.onboardingStep ?? 1) > 1 || saved.userName || saved.avatarUri) {
        useApp.getState().set({
          ...saved,
          screen: "profile",
          postVibeProfile: false,
          onboardingStep: saved.onboardingStep ?? 1,
          onboardingPhone: saved.onboardingPhone ?? "",
          onboardingOtp: saved.onboardingOtp ?? "",
          faceScanVerified: saved.faceScanVerified ?? false,
          preferences: saved.preferences ?? createPreferences(),
          assessment: saved.assessment ?? createAssessment(),
          hydrated: true,
          authHydrating: false,
          isAuthenticated: false,
          authUser: null,
        });
        return;
      }
    }
    // Local onboarding state is authoritative for startup. Network auth is
    // intentionally not allowed to hold the splash screen hostage.
    useApp.getState().set({ hydrated: true, authHydrating: false, isAuthenticated: false, authUser: null, screen: "welcome" });
    return;
  } catch (error) {
    console.warn("SHFFL local session could not be restored.", error);
  }
  useApp.getState().set({ hydrated: true, authHydrating: false, isAuthenticated: false, authUser: null, screen: "welcome" });
}

useApp.subscribe((state) => {
  if (!state.hydrated) return;
  if (saveTimer) clearTimeout(saveTimer);
  const snapshot: SavedState = {
    onboardingComplete: state.onboardingComplete,
    onboardingStep: state.onboardingStep,
    onboardingPhone: state.onboardingPhone,
    onboardingOtp: state.onboardingOtp,
    faceScanVerified: state.faceScanVerified,
    lastVibeDate: state.lastVibeDate,
    lastVibeName: state.lastVibeName,
    assessmentIndex: state.assessmentIndex,
    assessment: state.assessment,
    actions: state.actions,
    scores: state.scores,
    preferences: state.preferences,
    userName: state.userName,
    userPronouns: state.userPronouns,
    userBio: state.userBio,
    avatarUri: state.avatarUri,
    plan: state.plan,
    nightLibrary: state.nightLibrary,
    room: state.room,
    skeleton: state.skeleton,
    activeMusic: state.activeMusic,
    savedVenueNames: state.savedVenueNames,
    nightFilters: state.nightFilters,
    heldTap: state.heldTap,
  };
  saveTimer = setTimeout(() => {
    saveChain = saveChain
      .then(() => saveState(snapshot))
      .catch((error) =>
      console.warn("SHFFL state could not be saved.", error),
      );
  }, 350);
});
