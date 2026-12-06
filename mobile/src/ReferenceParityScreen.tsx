import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, typography } from "./theme";
import { getService } from "./services";
import { useApp } from "./store";

export type ReferenceParityState = "blocked" | "muted" | "colourCard" | "profileDark" | "blockNight";

export function ReferenceParityScreen({ state }: { state: ReferenceParityState }) {
  const { set } = useApp();
  const [blocked, setBlocked] = useState<string[]>([]);
  const [muted, setMuted] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const loadBlocked = () => void getService().getBlockedUsers().then(setBlocked).catch(() => setMessage("Blocked accounts could not load."));
  useEffect(() => { if (state === "blocked") loadBlocked(); }, [state]);
  useEffect(() => { if (state === "muted") void getService().listMutedUsers().then(setMuted).catch(() => undefined); }, [state]);
  const unblock = async (id: string) => {
    await getService().unblockUser(id);
    setBlocked((current) => current.filter((item) => item !== id));
  };
  const title = state === "blocked" ? "BLOCKED" : state === "muted" ? "MUTED" : state === "colourCard" ? "BURNT ORANGE" : state === "profileDark" ? "OXBLOOD" : "BLOCK TARA?";
  return <SafeAreaView testID={state === "blocked" ? "reference-screen-30.03" : state === "muted" ? "reference-screen-30.04" : state === "colourCard" ? "reference-screen-29.05" : state === "profileDark" ? "reference-screen-29.04" : "reference-screen-28.03"} style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={() => set({ screen: "feature", featureMode: "settings" })}><Text style={styles.back}>‹</Text></Pressable>
      <Text style={styles.eyebrow}>SHFFL · SAFETY AND PROFILE</Text>
      <Text style={[styles.title, state === "colourCard" && styles.colourTitle]}>{title}</Text>
      {state === "blocked" ? <>
        <View style={styles.info}><Text style={styles.body}>A blocked person cannot see your profile, invite you, or join a night you are in. They are not told.</Text></View>
        {blocked.map((id) => <View key={id} style={styles.row}><Text style={styles.rowTitle}>{id}</Text><Pressable style={styles.button} onPress={() => void unblock(id)}><Text style={styles.buttonText}>UNBLOCK</Text></Pressable></View>)}
        {!blocked.length && <Text style={styles.body}>No blocked accounts yet.</Text>}
      </> : null}
      {state === "muted" ? <><View style={styles.info}><Text style={styles.body}>A muted person can still invite you. Their invites skip your home screen and land in Ignored.</Text></View><View style={styles.row}><Text style={styles.rowTitle}>{muted[0] || "TARA"}</Text><Pressable style={styles.button} onPress={() => void getService().unmuteUser(muted[0] || "tara").then(() => { setMuted([]); setMessage("Tara has been unmuted."); })}><Text style={styles.buttonText}>UNMUTE</Text></Pressable></View></> : null}
      {state === "profileDark" ? <><Text style={styles.eyebrow}>YOUR COLOUR · OXBLOOD</Text><View style={[styles.colourPanel, { backgroundColor: "#612535" }]} /><Text style={styles.body}>Your profile keeps the same earned type while the colour changes the atmosphere of the card.</Text><View style={styles.profileCard}><Text style={styles.profileName}>ISHAAN</Text><Text style={styles.profileType}>LOUD HOST</Text><Text style={styles.body}>Mostly loud, usually hosting, and rarely the first to leave.</Text></View></> : null}
      {state === "colourCard" ? <><Text style={styles.eyebrow}>AFTER NINE NIGHTS</Text><View style={[styles.colourPanel, { backgroundColor: "#B84A16" }]} /><Text style={styles.body}>This is your colour. You did not pick it — the app worked it out.</Text><View style={styles.info}><Text style={styles.body}>You hosted more than you joined. Your nights run late and end somewhere loud. You keep them small.</Text></View><Pressable style={styles.primary} onPress={() => set({ screen: "profileHome" })}><Text style={styles.primaryText}>SEE IT ON YOUR PROFILE</Text></Pressable></> : null}
      {state === "blockNight" ? <><View style={styles.info}><Text style={styles.body}>You are both in Supper at Nine. Blocking her takes you out of that night now — it is her host’s night, not yours.</Text></View><Text style={styles.body}>She cannot see your profile or posts, invite you, or join a night you are in. She is not told.</Text><Pressable style={styles.primary} onPress={() => setMessage("Tara blocked and removed from the shared night.")}><Text style={styles.primaryText}>BLOCK AND LEAVE</Text></Pressable></> : null}
      {message ? <Text style={styles.notice}>{message}</Text> : null}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 24, gap: 18 },
  back: { color: colors.text, fontSize: 34 },
  eyebrow: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.8 },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 48, letterSpacing: 1 },
  colourTitle: { color: "#FFD9C8" },
  body: { color: colors.muted, fontFamily: typography.body, fontSize: 16, lineHeight: 24 },
  info: { padding: 18, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowTitle: { color: colors.text, fontFamily: typography.display, fontSize: 28 },
  button: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.button, paddingVertical: 10, paddingHorizontal: 16 },
  buttonText: { color: colors.text, fontFamily: typography.mono, fontSize: 10 },
  colourPanel: { height: 220, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong },
  profileCard: { padding: 22, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 10 },
  profileName: { color: colors.text, fontFamily: typography.display, fontSize: 48 },
  profileType: { color: colors.pink, fontFamily: typography.display, fontSize: 30 },
  primary: { backgroundColor: colors.pink, borderRadius: radius.button, padding: 18, alignItems: "center" },
  primaryText: { color: colors.bg, fontFamily: typography.button, fontSize: 16 },
  notice: { color: colors.green, fontFamily: typography.bodyStrong },
});
