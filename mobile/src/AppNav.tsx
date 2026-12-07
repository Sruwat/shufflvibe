import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, typography } from "./theme";
import { useApp } from "./store";
import { hasCurrentVibe, RootTab, tabForScreen } from "./routeKernel";

/** Canonical four-tab navigation shared by every post-onboarding surface. */
export function AppNav({ activeTab, hideNightStatus = false }: { activeTab?: RootTab; hideNightStatus?: boolean }) {
  const { screen, featureMode, navigate, runningNight, lastVibeName, lastVibeDate } = useApp();
  const insets = useSafeAreaInsets();
  const activePeople = screen === "people" || screen === "peopleSearch" ||
    (screen === "feature" && ["visitor", "people", "vibeMatches"].includes(featureMode));
  const activeFeatureHome = screen === "feature" && !activePeople;
  const routeTab = tabForScreen(screen);
  const selectedTab = activeTab ?? routeTab;
  const homeActive = selectedTab === "HOME" || (activeTab === undefined && activeFeatureHome);
  const lockedAfterReset = runningNight && new Date().getHours() > 1 || runningNight && new Date().getHours() === 1 && new Date().getMinutes() >= 30;
  const goLocked = () => navigate("assessment");
  const currentVibeAvailable = hasCurrentVibe(lastVibeName, lastVibeDate);

  return (
    <View pointerEvents="box-none" style={styles.dock}>
      <View style={[styles.bar, { height: 78 + insets.bottom, paddingBottom: insets.bottom }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Home" onPress={() => navigate("discover")} style={styles.item}>
          <Ionicons name="home-outline" size={24} color={homeActive ? colors.pink : colors.muted} />
          <Text style={[styles.label, homeActive && styles.activeLabel]}>HOME</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Open SHFFL" onPress={lockedAfterReset ? goLocked : () => navigate("shuffl")} style={styles.item}>
          <Ionicons name="disc-outline" size={25} color={screen === "shuffl" ? colors.pink : colors.muted} />
          <Text style={[styles.label, screen === "shuffl" && styles.activeLabel]}>SHFFL</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Find nights" onPress={currentVibeAvailable ? () => navigate("rooms") : goLocked} style={styles.item}>
          <Ionicons name="git-network-outline" size={25} color={selectedTab === "NIGHTS" ? colors.pink : colors.muted} />
          <Text style={[styles.label, selectedTab === "NIGHTS" && styles.activeLabel]}>NIGHTS</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="People" onPress={lockedAfterReset ? goLocked : () => navigate("people")} style={styles.item}>
          <Ionicons name="person-outline" size={25} color={activePeople ? colors.pink : colors.muted} />
          <Text style={[styles.label, activePeople && styles.activeLabel]}>PEOPLE</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    elevation: 20,
  },
  bar: {
    flexShrink: 0,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 22,
  },
  item: { alignItems: "center", justifyContent: "center", gap: 5, minWidth: 76, minHeight: 68, paddingVertical: 5 },
  label: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.5 },
  activeLabel: { color: colors.pink },
});
