import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { CallSession } from "./services";
import { colors, spacing } from "./theme";

type Props = { session: CallSession; onLeave: () => void };

/** Voice-only room call surface. LiveKit owns the media transport; SHFFL owns
 * room membership, authorization and the session lifecycle. */
export function RoomCallSurface({ session, onLeave }: Props) {
  let LiveKitRoom: any;
  try {
    // This module exists only in the custom native build, not Expo Go.
    LiveKitRoom = require("@livekit/react-native").LiveKitRoom;
  } catch {
    return (
      <View style={styles.root} accessibilityViewIsModal>
        <Text style={styles.kicker}>ROOM CALL</Text>
        <Text style={styles.title}>Calls require the SHFFL build</Text>
        <Text style={styles.muted}>Open this feature in the development or release build, not Expo Go.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close call" onPress={onLeave} style={styles.leave}>
          <Text style={styles.leaveText}>Close</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <LiveKitRoom serverUrl={session.url} token={session.token} connect audio video={false} options={{ adaptiveStream: false }}>
      <View style={styles.root} accessibilityViewIsModal>
        <Text style={styles.kicker}>ROOM CALL</Text>
        <Text style={styles.title}>You’re in the night</Text>
        <Text style={styles.muted}>Voice only · no recording</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave room call" onPress={onLeave} style={styles.leave}>
          <Text style={styles.leaveText}>Leave call</Text>
        </Pressable>
      </View>
    </LiveKitRoom>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 260, padding: spacing.lg, justifyContent: "center", alignItems: "center", gap: 12, backgroundColor: colors.surface },
  kicker: { color: colors.pink, letterSpacing: 2, fontSize: 11, fontWeight: "700" },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  muted: { color: colors.muted },
  leave: { marginTop: 16, backgroundColor: colors.pink, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 12 },
  leaveText: { color: colors.bg, fontWeight: "800" },
});
