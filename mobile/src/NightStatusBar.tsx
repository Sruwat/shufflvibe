import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./theme";
import { useApp } from "./store";

/** The one-tap state line that keeps the current night reachable everywhere. */
export function NightStatusBar() {
  const { plan, room, set } = useApp();
  const roomName = room.name || "Your room";
  let label = "Tonight · shape your night";
  let action: () => void = () => set({ screen: "shuffl" });

  if (plan.locked) {
    label = `${roomName}'s outing plan`;
    action = () => set({ screen: "feature", featureMode: "activePlan" });
  } else if (room.requests.length) {
    label = `${roomName}: awaiting host approval`;
    action = () => set({ screen: "feature", featureMode: "gathering" });
  } else if (room.public) {
    label = `${roomName}: Active`;
    action = () => set({ screen: "feature", featureMode: "gathering" });
  } else if (plan.exists) {
    label = `${plan.title || "Your night"} · ready to browse`;
    action = () => set({ screen: "shuffl" });
  } else if (room.members.length > 1) {
    label = `${roomName} · ${room.members.length} people shaping the night`;
    action = () => set({ screen: "feature", featureMode: "gathering" });
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${label}`} onPress={action} style={styles.bar}>
      <View style={styles.dot} />
      <Text numberOfLines={1} style={styles.label}>{label}</Text>
      <Text style={styles.open}>OPEN</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 42,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.pink + "66",
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.pink },
  label: { flex: 1, color: colors.text, fontSize: 12, fontWeight: "800" },
  open: { color: colors.pink, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
});
