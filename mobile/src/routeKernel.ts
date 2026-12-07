export type RootTab = "HOME" | "SHFFL" | "NIGHTS" | "PEOPLE";
export type Presentation =
  | "PUSH"
  | "OVERLAY"
  | "SHEET"
  | "POPUP"
  | "TAB"
  | "INLINE"
  | "SYSTEM";

export type RouteDescriptor = {
  id: string;
  screenId: string;
  section: string;
  tab?: RootTab;
  presentation: Presentation;
  footerVisible: boolean;
  backTarget?: string;
};

/** The vibe is a daily credential for discovery, not a global boolean lock. */
export function localDateKey(value = new Date()): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function hasCurrentVibe(lastVibeName: string, lastVibeDate: string, now = new Date()): boolean {
  return Boolean(lastVibeName.trim()) && lastVibeDate === localDateKey(now);
}

export const ROOT_TAB_SCREENS: Record<RootTab, string> = {
  HOME: "discover",
  SHFFL: "shuffl",
  NIGHTS: "rooms",
  PEOPLE: "people",
};

export const ROUTES: Record<string, RouteDescriptor> = {
  welcome: { id: "welcome", screenId: "01.01", section: "start", presentation: "SYSTEM", footerVisible: false },
  profile: { id: "profile", screenId: "01.02", section: "start", presentation: "PUSH", footerVisible: false, backTarget: "welcome" },
  assessment: { id: "assessment", screenId: "02.01", section: "start", presentation: "PUSH", footerVisible: false, backTarget: "profile" },
  reveal: { id: "reveal", screenId: "01.08", section: "start", presentation: "PUSH", footerVisible: false, backTarget: "assessment" },
  discover: { id: "discover", screenId: "04.01", section: "home", tab: "HOME", presentation: "TAB", footerVisible: true },
  vibe: { id: "vibe", screenId: "03.01", section: "home", tab: "HOME", presentation: "PUSH", footerVisible: true, backTarget: "discover" },
  shuffl: { id: "shuffl", screenId: "09.01", section: "shuffl", tab: "SHFFL", presentation: "TAB", footerVisible: true },
  rooms: { id: "rooms", screenId: "14.01", section: "nights", tab: "NIGHTS", presentation: "TAB", footerVisible: true },
  people: { id: "people", screenId: "20.01", section: "people", tab: "PEOPLE", presentation: "TAB", footerVisible: true },
  search: { id: "search", screenId: "14.09", section: "nights", tab: "NIGHTS", presentation: "PUSH", footerVisible: true, backTarget: "rooms" },
  peopleSearch: { id: "peopleSearch", screenId: "14.10", section: "people", tab: "PEOPLE", presentation: "PUSH", footerVisible: true, backTarget: "people" },
  plans: { id: "plans", screenId: "07.01", section: "nights", tab: "NIGHTS", presentation: "PUSH", footerVisible: true, backTarget: "rooms" },
  feature: { id: "feature", screenId: "08.01", section: "feature", presentation: "PUSH", footerVisible: true, backTarget: "discover" },
  profileHome: { id: "profileHome", screenId: "29.01", section: "people", tab: "PEOPLE", presentation: "PUSH", footerVisible: true, backTarget: "people" },
};

export function routeForScreen(screen: string): RouteDescriptor {
  return ROUTES[screen] ?? {
    id: screen,
    screenId: screen,
    section: "legacy",
    presentation: "PUSH",
    footerVisible: true,
  };
}

export function tabForScreen(screen: string): RootTab | undefined {
  return routeForScreen(screen).tab;
}

export function footerVisibleForScreen(screen: string): boolean {
  return routeForScreen(screen).footerVisible;
}

export function initialTabHistories(): Record<RootTab, string[]> {
  return {
    HOME: [ROOT_TAB_SCREENS.HOME],
    SHFFL: [ROOT_TAB_SCREENS.SHFFL],
    NIGHTS: [ROOT_TAB_SCREENS.NIGHTS],
    PEOPLE: [ROOT_TAB_SCREENS.PEOPLE],
  };
}
