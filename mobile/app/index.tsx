import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  Image,
  ImageBackground,
  Modal,
  PanResponder,
  Pressable,
  ScrollView as NativeScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { useFonts, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import { Archivo_800ExtraBold, Archivo_900Black } from "@expo-google-fonts/archivo";
import { InstrumentSans_400Regular, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from "@expo-google-fonts/instrument-sans";
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono";
import { colors, radius, typography } from "../src/theme";

import { factorCopy, factors, venues } from "../src/data";
import { Action, vibeName } from "../src/algorithms";
import {
  answerCard,
  answerForcedChoice,
  beginExposure,
  currentCard,
  createAssessment,
  createMildReplayAssessment,
  createPreferences,
  deferCard,
  deferPreference,
  PreferenceAction,
  answerPreference,
  backPreference,
  choosePreferenceSense,
  currentPreference,
  resolveAway,
  resumeAssessment,
  isRequiredAnswerExposure,
  backCard,
  latencyFirmness,
  chemistryV2,
  documentFactorFor,
  documentScores,
} from "../src/fullEngine";
import { hydrateDemoState, useApp } from "../src/store";
import { FeatureScreen } from "../src/featureScreens";
import { auditReferenceFromUrl, fixtureForReference } from "../src/auditHarness";
import { NightStatusBar } from "../src/NightStatusBar";
import { SpecGround } from "../src/SpecChrome";
import { getService, RoomRecord, VenueCard, PersonRecord, StoryRecord } from "../src/services";
import { assertReleaseScope } from "../src/releaseScope";
import { ShufflNightScreen } from "../src/ShufflNightScreen";
import { onboardingReferenceByStep } from "../src/referenceStates";
import { AppNav } from "../src/AppNav";
import { finalFlowService } from "../src/finalFlowService";
import { hasCurrentVibe } from "../src/routeKernel";
import { canonicalVibeFactor, vibeDescription } from "../src/vibeData";

WebBrowser.maybeCompleteAuthSession();
if (Platform.OS !== "web") {
  // LiveKit is a custom-native dependency and is not present in Expo Go.
  // Keep the app launchable in Expo Go; the call surface performs the same
  // guarded setup when running in a development/release build.
  try { require("@livekit/react-native").registerGlobals(); } catch { /* Expo Go or unavailable provider */ }
}
import {
  dressSenseArtwork,
  homeCityArtwork,
  preferenceArtwork,
  profileBadges,
  profileHeaderArtwork,
  revealArtwork,
  shfflOpeningAnimation,
  shfflWordmark,
  venueArtwork,
  vibeCardArtwork,
  welcomeHeroArtwork,
} from "../src/assets";

type CheckinStyles = { checkinChoice: object };

const ScrollView = (props: React.ComponentProps<typeof NativeScrollView>) => (
  <NativeScrollView
    {...props}
    style={props.horizontal ? props.style : [{ flex: 1 }, props.style]}
  />
);

function Button({
  children,
  onPress,
  kind = "primary",
  disabled = false,
  accessibilityLabel,
  testID,
}: {
  children: React.ReactNode;
  onPress: () => void;
  kind?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        kind === "secondary" && styles.secondary,
        kind === "ghost" && styles.ghost,
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          kind !== "primary" && { color: colors.text },
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}
function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function parseHeldTap(raw: string | null | undefined) {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const kind = lower.includes("request") ? "request" : lower.includes("message") ? "message" : lower.includes("invite") ? "invite" : null;
  if (!kind) return null;
  const read = (key: string, fallback: string) => {
    const match = raw.match(new RegExp(`[?&]${key}=([^&#]+)`, "i"));
    return match ? decodeURIComponent(match[1].replace(/\+/g, " ")) : fallback;
  };
  return { kind, personName: read("person", "Someone"), nightName: read("night", "A night is waiting"), info: read("info", "One swipe and it opens."), targetId: read("id", "") } as const;
}
async function finalizePreferenceOnboarding(nextScreen: "discover" | "people" = "discover") {
  const current = useApp.getState();
  if (current.isAuthenticated && current.authUser) {
    try {
      await getService().saveProfile({
        name: current.userName.trim(),
        city: "New Delhi",
        pronouns: current.userPronouns,
        bio: current.userBio,
        preferences: Object.fromEntries(
          Object.entries(current.preferences.readings).map(([key, value]) => [key, value?.score ?? 0]),
        ),
      });
    } catch (cause) {
      console.warn("Could not save optional preferences.", cause);
    }
  }
  useApp.getState().set({
    screen: nextScreen,
    onboardingComplete: true,
    postVibeProfile: false,
    locked: false,
    vibeReplay: false,
    lastVibeDate: localDateKey(),
  });
}
function commitAssessment(next: ReturnType<typeof createAssessment>) {
  const completed = !currentCard(next);
  const state = useApp.getState();
  const resultName = vibeName(
    next.scores,
    latencyFirmness(next),
    next.chosenTop,
  );
  const shape = chemistryV2([next.scores]);
  const skeleton = {
    stops: shape.stopCount,
    energy: Math.round(next.scores.ENRG ?? 50),
    crowd: Math.round(next.scores.CROWD ?? 50),
    tags: shape.tags,
    stopDurations: shape.stopDurations,
    updatedAt: localDateKey(),
  };
  state.set({
    assessment: next,
    scores: next.scores,
    actions: next.answers,
    assessmentIndex: next.cursor,
    skeleton,
    reuseLastVibe: false,
    ...(completed
      ? {
          locked: false,
          runningNight: false,
          lastVibeDate: localDateKey(),
          lastVibeName: resultName,
          ...(state.onboardingComplete ? { screen: "reveal" as const } : {}),
        }
      : {}),
  });
  if (completed) {
    if (!state.onboardingComplete) {
      state.set({ screen: "reveal", postVibeProfile: false, onboardingStep: 8 });
      return;
    }
    // Assessment can be explored before sign-in. Do not call protected
    // persistence endpoints until the user has an authenticated session.
    if (!state.isAuthenticated || !state.authUser) return;
    const service = getService();
    const canonicalScores = documentScores(next.scores);
    void Promise.all([
      service.completeAssessment({
        scores: canonicalScores,
        vibe_name: resultName,
        chosen_top: next.chosenTop,
        latency_firmness: latencyFirmness(next) as Record<string, number>,
        actions: next.answers,
        exposures: next.exposures.map((exposure) => ({
          card_id: exposure.card.id,
          factor: exposure.card.documentFactor ?? documentFactorFor(exposure.card.factor),
          action: next.answers[exposure.card.id],
          latency_ms: exposure.latency ?? 0,
          ended_by: exposure.endedBy,
          index: exposure.index,
        })),
      }),
      service.saveSkeleton({
        scores: canonicalScores,
        stops: skeleton.stops,
        energy: skeleton.energy,
        crowd: skeleton.crowd,
        tags: skeleton.tags,
        stop_durations: skeleton.stopDurations,
      }),
    ]).catch((error) => console.warn("Could not sync assessment shape.", error));
  }
}
function Brand() {
  return (
    <Image source={shfflWordmark} style={styles.brandWordmark} resizeMode="contain" accessibilityLabel="SHFFL" />
  );
}
function OpeningAnimation() {
  return (
    <SafeAreaView testID="reference-screen-01.01" style={styles.openingScreen}>
      <Image source={shfflOpeningAnimation} style={styles.openingAnimation} resizeMode="contain" accessibilityLabel="SHFFL opening animation" />
    </SafeAreaView>
  );
}
function resolveRevealArtwork(name: string) {
  if (revealArtwork[name]) return revealArtwork[name];
  const words = name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const key = Object.keys(revealArtwork).sort((a, b) => {
    const score = (value: string) =>
      value
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter(Boolean)
        .filter((word) => words.includes(word)).length;
    return score(b) - score(a);
  })[0];
  return revealArtwork[key];
}
function resolveVibeArtwork(
  scores: Partial<Record<(typeof factors)[number], number>>,
) {
  const factor = factors.reduce(
    (best, current) =>
      (scores[current] ?? 50) > (scores[best] ?? 50) ? current : best,
    factors[0],
  );
  const map: Record<(typeof factors)[number], keyof typeof vibeCardArtwork> = {
    ENRG: "V-ENRG-A",
    AFFIL: "V-AFFIL-A",
    CROWD: "V-CROWD-A",
    TALK: "V-TALK-A",
    ROAM: "V-ROAM-A",
    MOVE: "V-MOVE-A",
    GAMES: "V-GAMES-A",
  };
  return vibeCardArtwork[map[factor]];
}
function VibeCardArtwork({
  source,
  label,
  counter,
  blurRadius = 0,
}: {
  source: import("react-native").ImageSourcePropType;
  label: string;
  counter?: string;
  blurRadius?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <View style={[artworkStyles.swipeGesture, { overflow: "hidden", borderRadius: 14, width: "100%", height: 330, position: "relative", zIndex: 1, elevation: 1 }]}>
      <Image
        source={source}
        style={{ ...StyleSheet.absoluteFillObject, borderRadius: radius.lg, backgroundColor: colors.surface, zIndex: 0, elevation: 0 }}
        resizeMode="cover"
        blurRadius={blurRadius}
        accessibilityLabel={label}
        onLoad={() => setLoaded(true)}
        onError={() => {
          setFailed(true);
          setLoaded(true);
        }}
      />
      <View pointerEvents="none" style={{ position: "absolute", left: 18, right: 18, top: 18, bottom: 18, justifyContent: "space-between", zIndex: 2, elevation: 2 }}>
        <Text style={[styles.monoLight, { color: colors.text }]}>{counter}</Text>
        <Text style={{ color: colors.text, fontSize: 31, lineHeight: 36, fontFamily: typography.body, fontWeight: "600", maxWidth: "92%" }}>{label}</Text>
      </View>
      {!loaded && (
        <View pointerEvents="none" style={[artworkStyles.cardArtworkLoading, { zIndex: 3, elevation: 3 }]}>
          <View style={artworkStyles.loaderRing} />
          <Text style={artworkStyles.cardArtworkLoadingText}>
            Loading tonight’s scene…
          </Text>
        </View>
      )}
      {failed && (
        <View pointerEvents="none" style={[artworkStyles.cardArtworkFallback, { zIndex: 4, elevation: 4 }]}>
          <Text style={styles.kicker}>TONIGHT’S SCENE</Text>
          <Text style={styles.cardTitle}>{label}</Text>
        </View>
      )}
    </View>
  );
}
async function selectAvatar(
  onSelected: (uri: string) => void,
  onError: (message: string) => void,
) {
  try {
    const ImagePicker =
      require("expo-image-picker") as typeof import("expo-image-picker");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      onError("Allow photo access to add an avatar.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]?.uri)
      onSelected(result.assets[0].uri);
  } catch {
    onError("Avatar picker is not available in this installed build yet.");
  }
}
function Header({ label, onBack }: { label: string; onBack?: () => void }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable onPress={onBack} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
      ) : (
        <Brand />
      )}
      <Text style={styles.headerLabel}>{label}</Text>
      <Pressable
        onPress={() =>
          useApp.getState().set({ screen: "feature", featureMode: "settings" })
        }
        style={styles.iconButton}
      >
        <Ionicons name="options-outline" size={22} color={colors.muted} />
      </Pressable>
    </View>
  );
}
function Nav() {
  return <AppNav />;
}
function VibeScreen() {
  const { set, scores, assessment, lastVibeName, auditReferenceId } = useApp();
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState<PersonRecord | null>(null);
  const artOpacity = useRef(new Animated.Value(0)).current;
  const titleOffset = useRef(new Animated.Value(12)).current;
  const vibe = lastVibeName || vibeName(scores, latencyFirmness(assessment), assessment.chosenTop);
  const image = resolveVibeArtwork(scores);
  const energy = Math.round(scores.ENRG ?? 50);
  const band = energy <= 25 ? "DRIFT" : energy <= 50 ? "SWELL" : energy <= 75 ? "PULSE" : "BURST";
  const bandColor = energy <= 25 ? "#5C6BD6" : energy <= 50 ? "#7A5CFF" : energy <= 75 ? "#FF7A1A" : colors.pink;
  const canonicalFactor = canonicalVibeFactor((assessment.chosenTop || ((scores.MOVE ?? 0) >= (scores.ROAM ?? 0) ? "MOVE" : "SPONT")) as string);
  const namedPole = (scores[assessment.chosenTop as keyof typeof scores] ?? scores.ENRG ?? 50) >= 50 ? "HIGH" : "LOW";
  const descriptionFactors: Record<string, string[]> = {
    "LAST-MINUTE CLIMBER": ["SPONT", "ENRG"],
    "LOCKED-IN TABLE-TALKER": ["SPONT", "TALK"],
    "PEAK FLOOR-FILLER": ["ENRG", "MOVE"],
    "FRONT-ROW INSIDER": ["MOVE", "ENRG"],
  };
  const auditPeople: Record<string, PersonRecord[]> = {
    "03.01": ["zoya", "dev", "nitya", "kabir", "sana"].map((name, index) => ({ id: `audit-${name}`, name, vibe_name: vibe, vibe_available: true, city: "Delhi" })),
    "03.02": ["zoya", "dev", "nitya"].map((name) => ({ id: `audit-${name}`, name, vibe_name: vibe, vibe_available: true, city: "Delhi" })),
    "03.03": ["nitya", "sana", "raghav", "tara"].map((name) => ({ id: `audit-${name}`, name, vibe_name: "PEAK INSIDER", vibe_available: true, city: "Delhi" })),
    "03.04": ["zoya", "dev", "nitya", "kabir", "sana"].map((name) => ({ id: `audit-${name}`, name, vibe_name: vibe, vibe_available: true, city: "Delhi" })),
  };
  useEffect(() => {
    const auditMode = Boolean(auditReferenceId);
    artOpacity.setValue(0);
    titleOffset.setValue(12);
    Animated.parallel([
      Animated.timing(artOpacity, { toValue: 1, duration: auditMode ? 0 : 300, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(auditMode ? 0 : 100),
        Animated.timing(titleOffset, { toValue: 0, duration: auditMode ? 0 : 300, useNativeDriver: true }),
      ]),
    ]).start();
    let alive = true;
    getService().listPeople().then((next) => { if (alive) setPeople(next.filter((person) => person.vibe_available)); }).catch(() => undefined);
    return () => { alive = false; };
  }, [artOpacity, titleOffset, vibe, auditReferenceId]);
  const visiblePeople = auditPeople[auditReferenceId] ?? people;
  const sameVibe = visiblePeople.filter((person) => (person.vibe_name || "").toLowerCase() === vibe.toLowerCase());
  const sameWord = visiblePeople.filter((person) => (person.vibe_name || "").split(/\s+/)[0].toLowerCase() === vibe.split(/\s+/)[0].toLowerCase() && !sameVibe.includes(person));
  const widerRow = auditReferenceId === "03.03" ? auditPeople["03.03"] : sameWord;
  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ height: 64, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Home" onPress={() => set({ screen: "discover" })} style={styles.iconButton}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.monoLight, { flex: 1, textAlign: "center" }]}>YOUR VIBE · {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short" }).toUpperCase()}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Replay today's vibe" onPress={() => set({ screen: "assessment", assessment: createAssessment(), assessmentIndex: 0, scores: {}, actions: {}, locked: false })} style={styles.iconButton}>
          <Ionicons name="refresh" size={23} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <Animated.View style={{ height: 310, overflow: "hidden", opacity: artOpacity, position: "relative" }}>
          <Image source={image} style={{ ...StyleSheet.absoluteFillObject, opacity: 0.8 }} resizeMode="cover" />
          <View pointerEvents="none" style={{ ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(5,5,7,.28)" }} />
          <View style={{ position: "absolute", left: 22, right: 22, bottom: 24 }}>
            <View style={{ alignSelf: "flex-start", borderWidth: 1, borderColor: bandColor, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 14 }}><Text style={[styles.monoLight, { color: bandColor }]}>● {band} · ENRG {energy}</Text></View>
            <Animated.Text style={[styles.h1, { color: bandColor, fontSize: 48, marginBottom: 8, transform: [{ translateY: titleOffset }] }]}>{vibe.toUpperCase()}</Animated.Text>
          </View>
        </Animated.View>
        <View style={{ padding: 20 }}>
          <Text style={[styles.monoLight, { marginBottom: 10 }]}>NAMED BY {canonicalFactor} · {namedPole} · YOUR FIRMEST TODAY</Text>
          <Text style={{ color: colors.text, fontSize: 17, lineHeight: 25 }}>{vibeDescription(descriptionFactors[vibe] ?? [canonicalFactor], scores as Record<string, number>)}</Text>
          <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 18 }} />
          <View style={{ flexDirection: "row", alignItems: "baseline", marginBottom: 14 }}><Text style={styles.cardTitle}>FRIENDS THAT SHARE MY VIBE TODAY</Text><Text style={[styles.monoLight, { marginLeft: "auto" }]}>{sameVibe.length ? `${sameVibe.length} TOTAL` : "NONE"}</Text></View>
          {sameVibe.length ? <NativeScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{sameVibe.slice(0, showAll ? sameVibe.length : 5).map((person, index) => <Pressable key={person.id} accessibilityRole="button" onPress={() => setSelectedFriend(person)} style={{ width: 76, alignItems: "center" }}><View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: bandColor, backgroundColor: ["#D99F20", "#2DB787", "#18B9D7", "#5A43CC", "#C8195D"][index % 5], alignItems: "center", justifyContent: "center" }}><Text style={[styles.h2, { color: colors.text, marginBottom: 0, fontSize: 20 }]}>{person.name.slice(0, 1).toUpperCase()}</Text></View><Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, marginTop: 7 }}>{person.name}</Text><Text style={[styles.monoLight, { fontSize: 7, marginTop: 4 }]}>SAME TODAY</Text></Pressable>)}</NativeScrollView> : <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, padding: 18, borderRadius: 14 }}><Text style={styles.small}>Nobody you know drew this one today. With friends who have played, an exact name match is rare.</Text></View>}
          {sameVibe.length > 5 ? <Pressable onPress={() => setShowAll((value) => !value)} style={{ marginTop: 16 }}><Text style={[styles.monoLight, { color: colors.pink }]}>{showAll ? "SHOW LESS" : `SEE ALL ${sameVibe.length}`} ›</Text></Pressable> : null}
          {!sameVibe.length && widerRow.length ? <><Text style={[styles.monoLight, { color: colors.pink, marginTop: 26, marginBottom: 12 }]}>FALLING THROUGH TO THE WIDER ROW</Text><View style={{ flexDirection: "row", alignItems: "baseline", marginBottom: 14 }}><Text style={styles.cardTitle}>ALSO PEAK TODAY</Text><Text style={[styles.monoLight, { marginLeft: "auto" }]}>{widerRow.length} FRIENDS</Text></View><NativeScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{widerRow.slice(0, showAll ? widerRow.length : 5).map((person, index) => <Pressable key={person.id} onPress={() => setSelectedFriend(person)} style={{ width: 76, alignItems: "center" }}><View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: bandColor, backgroundColor: ["#18B9D7", "#5A43CC", "#C8195D", "#D99F20"][index % 4], alignItems: "center", justifyContent: "center" }}><Text style={[styles.h2, { color: colors.text, marginBottom: 0, fontSize: 20 }]}>{person.name.slice(0, 1).toUpperCase()}</Text></View><Text style={{ color: colors.text, fontSize: 12, marginTop: 7 }}>{person.name}</Text><Text style={[styles.monoLight, { fontSize: 7, marginTop: 4 }]}>PEAK TODAY</Text></Pressable>)}</NativeScrollView></> : null}
        </View>
      </ScrollView>
      <Modal visible={Boolean(selectedFriend)} transparent animationType="fade" onRequestClose={() => setSelectedFriend(null)}><Pressable onPress={() => setSelectedFriend(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,.72)", justifyContent: "flex-end" }}><View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, minHeight: 260 }}><Pressable accessibilityLabel="Close profile" onPress={() => setSelectedFriend(null)} style={{ alignSelf: "flex-end" }}><Ionicons name="close" size={26} color={colors.text} /></Pressable><Text style={styles.h2}>{selectedFriend?.name}</Text><Text style={[styles.monoLight, { color: bandColor, marginTop: 8 }]}>{selectedFriend?.vibe_name?.toUpperCase() ?? "TODAY'S VIBE"}</Text><Text style={[styles.body, { marginTop: 18 }]}>{selectedFriend?.bio || "Their profile and shared vibe are visible here."}</Text></View></Pressable></Modal>
      <Nav />
    </SafeAreaView>
  );
}
// The previous reuse-vibe chooser is retained only as migration history. It
// is no longer reachable: every daily entry now opens the twelve-card gate.
function DailyCheckin() {
  return <AssessmentStrict />;
}

function Welcome() {
  const { set } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <SpecGround tint="#C82C72" bottomTint="#5C1749">
        <View style={styles.canonicalWelcome}>
          <View style={styles.canonicalWelcomeArt} pointerEvents="none">
            <Image source={welcomeHeroArtwork} style={styles.canonicalWelcomeImage} resizeMode="cover" />
            <View style={styles.canonicalWelcomeShade} />
          </View>
          <View style={[styles.canonicalWelcomeLogo, Platform.OS !== "web" && styles.canonicalWelcomeLogoNative]}>
              <Text style={[styles.canonicalLogo, Platform.OS === "web" && styles.canonicalLogoWeb]}>SH<Text style={styles.canonicalLogoColon}>:</Text>FFL</Text>
          </View>
          <Text style={[styles.canonicalWelcomeCopy, Platform.OS !== "web" && styles.canonicalWelcomeCopyNative]}>
            The app where <Text style={styles.canonicalWelcomeStrong}>your vibe when you go out</Text> is how you find people.{"\n"}
            Build a night, find one, and meet the people who fit it.
          </Text>
          <Button accessibilityLabel="Continue to SHFFL" onPress={() => set({ screen: "profile" })}>CONTINUE</Button>
        </View>
      </SpecGround>
    </SafeAreaView>
  );
}
function Intro() {
  const { set } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label="A little context"
        onBack={() => set({ screen: "welcome" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>BEFORE THE NIGHT</Text>
        <Text style={styles.h2}>First, tell us what matters in a place</Text>
        <Text style={styles.body}>
          We use this once to make the feed feel like yours. There are no wrong
          answers and you can change these later.
        </Text>
        {["Your preferences", "Your daily vibe", "Your people"].map((x, i) => (
          <View style={styles.feature} key={x}>
            <View style={styles.featureNo}>
              <Text style={styles.featureNoText}>0{i + 1}</Text>
            </View>
            <View>
              <Text style={styles.cardTitle}>{x}</Text>
              <Text style={styles.small}>
                {
                  [
                    "Food, music, polish and the details you notice.",
                    "A quick adaptive swipe game shaped around your night.",
                    "Rooms are approximate and always consent-first.",
                  ][i]
                }
              </Text>
            </View>
          </View>
        ))}
        <Button onPress={() => set({ screen: "login", authMode: "create" })}>Continue to create account</Button>
      </ScrollView>
    </SafeAreaView>
  );
}
function Login() {
  const { set, authMode } = useApp();
  const [createAccount, setCreateAccount] = useState(authMode === "create");
  const [step, setStep] = useState<"identifier" | "password">("identifier");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const [googleRequest, googleResponse, promptGoogle] = Google.useIdTokenAuthRequest({
    webClientId: googleClientId,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim(),
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim(),
    scopes: ["openid", "profile", "email"],
  });
  useEffect(() => {
    const idToken = googleResponse?.type === "success"
      ? googleResponse.params?.id_token
      : undefined;
    if (!idToken || busy) return;
    let active = true;
    setBusy(true);
    setError("");
    getService().loginWithGoogle(idToken)
      .then((session) => { if (active) set({ screen: "profile", userName: session.user.name || "", authUser: session.user, isAuthenticated: true }); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Could not sign in with Google."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [googleResponse]);
  const continueToPassword = () => {
    if (!identifier.trim()) {
      setError("Enter your phone number or email.");
      return;
    }
    setError("");
    setStep("password");
  };
  const verify = async (createAccount = false) => {
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const service = getService();
      const session = createAccount
        ? await service.register(identifier.trim(), password)
        : await service.login(identifier.trim(), password);
      set({ screen: "profile", userName: session.user.name || "", authUser: session.user, isAuthenticated: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not sign you in.";
      if (createAccount && /409|already exists|account already/i.test(message)) {
        setCreateAccount(false);
        setError("An account already exists for this email. Choose Sign in instead.");
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label={createAccount ? "Create account" : "Sign in"}
        onBack={() =>
          step === "password" ? setStep("identifier") : set({ screen: "welcome" })
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>
          {step === "password"
            ? createAccount ? "CREATE YOUR ACCOUNT" : "SECURE SIGN IN"
            : createAccount ? "NEW TO SHFFL" : "WELCOME BACK"}
        </Text>
        <Text style={styles.h2}>
          {step === "password"
            ? createAccount ? "Choose a password to get started." : "Use your account password."
            : createAccount ? "Create your account to shape your night." : "Find your way back in."}
        </Text>
        <Text style={styles.body}>
          {step === "password"
            ? `Account: ${identifier}`
            : createAccount
              ? "Use your email to create a SHFFL account."
              : "Use your phone number or email to sign in to SHFFL."}
        </Text>
        {step === "identifier" ? (
          <>
            <TextInput
              accessibilityLabel="Phone number or email"
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="Phone number or email"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={artworkStyles.profileInput}
            />
            <Button onPress={continueToPassword}>{createAccount ? "Continue to create account" : "Continue"}</Button>
            <Button
              kind="secondary"
              disabled={!googleRequest || busy}
              onPress={() => {
                if (!googleClientId) {
                  setError("Google login is not configured for this build.");
                  return;
                }
                promptGoogle();
              }}
            >
              Continue with Google
            </Button>
          </>
        ) : (
          <>
            <TextInput
              accessibilityLabel="Account password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={artworkStyles.profileInput}
            />
            <Button accessibilityLabel={createAccount ? "Create account" : "Sign in"} onPress={() => void verify(createAccount)}>{busy ? "Please wait…" : createAccount ? "Create account" : "Sign in"}</Button>
            <Button kind="secondary" onPress={() => setCreateAccount((current) => !current)}>{createAccount ? "Sign in instead" : "Create account"}</Button>
            <Button kind="ghost" onPress={() => setStep("identifier")}>Change email</Button>
          </>
        )}
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[styles.small, { color: colors.danger, marginTop: 8 }]}
          >
            {error}
          </Text>
        ) : null}
        <Text style={styles.privacy}>
          Your exact location is never shown to another person.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
function ProfileWizard() {
  const { set, userName, userPronouns, userBio, avatarUri, preferences, onboardingStep, onboardingPhone, onboardingOtp, faceScanVerified } = useApp();
  // The canonical flow opens directly on the first setup question after
  // Welcome; the legacy four-item overview is no longer an extra user step.
  const [step, setStepState] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12>((onboardingStep || 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12);
  const setStep = (nextStep: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12) => { setStepState(nextStep); set({ onboardingStep: nextStep }); };
  const [phone, setPhone] = useState(onboardingPhone);
  const [otp, setOtp] = useState(onboardingOtp);
  const otpInputRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);
  const [faceScanSkipped, setFaceScanSkipped] = useState(false);
  const [faceScanComplete, setFaceScanComplete] = useState(faceScanVerified);
  const [faceScanBusy, setFaceScanBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [matchingCount, setMatchingCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [nameCheck, setNameCheck] = useState("");
  const currentReference = onboardingReferenceByStep[step];
  useEffect(() => {
    if (step !== 1) return;
    const value = userName.trim();
    if (!value) { setNameCheck(""); return; }
    const valid = /^[A-Za-z][A-Za-z0-9._ ]{2,39}$/.test(value);
    const reserved = new Set(["admin", "support", "shuffl", "shffl", "help", "test"]);
    const availabilityName = value.toLowerCase().replace(/\s+/g, ".");
    if (!valid || reserved.has(availabilityName)) { setNameCheck("Use 3–40 characters: letters, numbers, spaces, dot or underscore."); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      void getService().checkUsername(availabilityName).then((result) => {
        if (!cancelled && !result.available) setNameCheck(result.reason === "reserved" ? "That name is reserved." : "That name is already taken.");
        else if (!cancelled) setNameCheck("");
      }).catch(() => { if (!cancelled) setNameCheck("Could not check that name. Try again."); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [step, userName]);
  const updateWizardPreference = (factor: string, score: number) => {
    set({
      preferences: {
        ...preferences,
        readings: {
          ...preferences.readings,
          [factor]: {
            score,
            importance: score / 100,
          },
        },
      },
    });
  };
  useEffect(() => {
    if (!otpCooldown) return;
    const timer = setInterval(() => setOtpCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);
  useEffect(() => {
    if (step !== 12) return;
    let cancelled = false;
    void getService().listPeople().then((people) => {
      if (!cancelled) setMatchingCount(people.filter((person) => person.vibe_available).length);
    }).catch(() => { if (!cancelled) setMatchingCount(null); });
    return () => { cancelled = true; };
  }, [step]);
  const next = async () => {
    if (step === 1 && (!/^[A-Za-z][A-Za-z0-9._ ]{2,39}$/.test(userName.trim()) || nameCheck)) {
      setError("Please enter a valid name (3–40 characters).");
      return;
    }
    if (step === 2 && !avatarUri) {
      setError("Add a profile picture before continuing.");
      return;
    }
    if (step === 4 && phone.replace(/\D/g, "").length < 10) {
      setError("Enter a valid mobile number.");
      return;
    }
    if (step === 5 && otp.replace(/\D/g, "").length !== 6) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (step === 9 && !userPronouns) {
      setError("Choose your pronouns before continuing.");
      return;
    }
    if (step === 4) {
      if (otpCooldown > 0) return;
      try {
        await getService().requestPhoneOtp(phone);
        set({ onboardingPhone: phone });
        setOtpCooldown(30);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not send the verification code.");
        return;
      }
    }
    if (step === 5) {
      try {
        await getService().verifyPhoneOtp(phone, otp);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The verification code is incorrect.");
        return;
      }
    }
    setError("");
    if (step < 12) setStep((step + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12);
    else set({ screen: "profile", postVibeProfile: true, onboardingStep: 1 });
  };
  const pickAvatar = async () => {
    await selectAvatar((uri) => {
      set({ avatarUri: uri });
      setError("");
    }, setError);
  };
  const scanFace = async () => {
    setError("");
    setFaceScanBusy(true);
    try {
      const ImagePicker = require("expo-image-picker") as typeof import("expo-image-picker");
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError("Allow camera access to scan your face, or choose Skip for now.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        cameraType: ImagePicker.CameraType.front,
      });
      if (result.canceled || !result.assets[0]?.uri) {
        setError("Face scan cancelled. Try again or choose Skip for now.");
        return;
      }
      set({ avatarUri: result.assets[0].uri, faceScanVerified: true });
      setFaceScanSkipped(false);
      setFaceScanComplete(true);
      next();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Face scan is unavailable in this build. You can skip for now.");
    } finally {
      setFaceScanBusy(false);
    }
  };
  const initials = (userName || "You")
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <SafeAreaView
      style={styles.canonicalSetupSafe}
      testID={`reference-screen-${currentReference.id}`}
      accessibilityLabel={`Reference screen ${currentReference.id}: ${currentReference.title}`}
    >
      {step > 0 && <View pointerEvents="none" style={styles.canonicalSetupArt}><Image source={welcomeHeroArtwork} style={styles.canonicalWelcomeImage} resizeMode="cover" /><View style={styles.canonicalWelcomeShade} /></View>}
      <View style={styles.canonicalSetupTop}><View style={{ width: 24 }} /><Text style={styles.canonicalSetupCount}>{step <= 7 ? step : step} OF {step <= 7 ? 7 : 12}</Text><Text style={styles.canonicalSetupSpacer}>•</Text></View>
      <View style={styles.stepTrack}>
        <View style={[styles.stepFill, { width: `${(step / 7) * 100}%` }]} />
      </View>
      <ScrollView contentContainerStyle={styles.canonicalSetupContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {step === 1 && (
          <View style={[artworkStyles.wizardQuestion, styles.canonicalSetupQuestion]}>
            <Text style={styles.kicker}>1 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>WHAT SHOULD WE CALL YOU?</Text>
            <TextInput
              accessibilityLabel="Your name"
              value={userName}
              onChangeText={(value) => { set({ userName: value }); if (error) setError(""); }}
              returnKeyType="next"
              blurOnSubmit
              onSubmitEditing={next}
              placeholder="Your first name"
              placeholderTextColor={colors.muted}
              selectionColor={colors.pink}
              autoFocus
              style={[artworkStyles.wizardNameInput, styles.canonicalNameInput, { color: colors.text }]}
            />
            {nameCheck ? <Text style={[styles.small, { color: colors.danger, marginTop: 8 }]}>{nameCheck}</Text> : null}
          </View>
        )}
        {step === 2 && (
          <View style={artworkStyles.wizardPictureStep}>
            <Text style={styles.kicker}>2 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>ADD A PICTURE</Text>
            <Text style={styles.body}>A real photo helps people recognise you in a room. You can skip this.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Add profile picture" onPress={pickAvatar} style={artworkStyles.wizardAvatar}>
              {avatarUri ? <Image source={{ uri: avatarUri }} style={artworkStyles.wizardAvatarImage} /> : <>
                <Text style={artworkStyles.profileAvatarInitials}>{initials}</Text>
                <View style={artworkStyles.wizardAvatarAdd}><Ionicons name="camera" size={15} color={colors.bg} /></View>
              </>}
            </Pressable>
            {avatarUri ? <Text style={styles.small}>Photo added. You can change it later.</Text> : <Text style={styles.small}>No photo selected yet.</Text>}
          </View>
        )}
        {step === 3 && (
          <View style={styles.faceScanStep}>
            <Text style={styles.kicker}>3 OF 7</Text>
            <Text style={styles.faceScanHeadline}>LET’S CHECK{`\n`}IT’S REALLY YOU</Text>
            <View style={styles.faceScanRingCompact}><Text style={styles.faceScanLine}>—</Text></View>
            <Text style={styles.faceScanCopy}>A quick face scan, so everybody here is a real person. <Text style={styles.canonicalWelcomeStrong}>Nobody sees it but us.</Text></Text>
            <Button kind="secondary" onPress={() => { setFaceScanSkipped(true); setFaceScanComplete(false); next(); }}>SKIP FOR NOW</Button>
            <Button onPress={() => void scanFace()} disabled={faceScanBusy}>{faceScanBusy ? "SCANNING…" : "SCAN MY FACE"}</Button>
          </View>
        )}
        {step === 4 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>4 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>YOUR NUMBER</Text>
            <Text style={styles.body}>We use it to keep one person to one account.</Text>
            <TextInput accessibilityLabel="Mobile number" keyboardType="phone-pad" autoComplete="tel" returnKeyType="done" blurOnSubmit onSubmitEditing={next} value={phone} onChangeText={(value) => { setPhone(value); set({ onboardingPhone: value }); if (error) setError(""); }} placeholder="+91 98765 43210" placeholderTextColor={colors.muted} selectionColor={colors.pink} style={[styles.canonicalNameInput, { color: colors.text }]} />
            <Text style={styles.small}>Enter 10 digits, then tap NEXT.</Text>
          </View>
        )}
        {step === 5 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>5 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>ENTER THE CODE</Text>
            <Text style={styles.body}>Sent to <Text style={styles.canonicalWelcomeStrong}>{phone || "+91 your number"}</Text>.</Text>
            <View style={styles.otpBoxes} accessibilityLabel="One time code">
              {Array.from({ length: 6 }, (_, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => { otpInputRefs.current[index] = ref; }}
                  accessibilityLabel={`Code digit ${index + 1}`}
                  keyboardType="number-pad"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={otp[index] ?? ""}
                  onChangeText={(value) => {
                    const digit = value.replace(/\D/g, "").slice(-1);
                    const nextOtp = `${otp.slice(0, index)}${digit}${otp.slice(index + 1)}`.slice(0, 6);
                    setOtp(nextOtp);
                    set({ onboardingOtp: nextOtp });
                    if (error) setError("");
                    if (digit && index < 5) otpInputRefs.current[index + 1]?.focus();
                  }}
                  onKeyPress={({ nativeEvent }) => {
                    if (nativeEvent.key === "Backspace" && !otp[index] && index > 0) otpInputRefs.current[index - 1]?.focus();
                  }}
                  selectionColor={colors.pink}
                  style={styles.otpBox}
                />
              ))}
            </View>
            <Text style={styles.small}>Enter the 6-digit code sent to your phone.</Text>
          </View>
        )}
        {step === 6 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>6 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>WELCOME TO SH:FFL —{`\n`}THE APP WHERE YOUR VIBE WHEN YOU GO OUT IS HOW YOU FIND PEOPLE</Text>
            <Text style={styles.body}>For us to give you the best experience that suits you, let’s get your vibe first.</Text>
          </View>
        )}
        {step === 7 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>7 OF 7</Text>
            <Text style={artworkStyles.wizardHeadline}>YOUR VIBE STARTS WITH TWELVE CARDS</Text>
            <Text style={styles.body}>Answer the same short swipe game you will play each day. It cannot be skipped.</Text>
          </View>
        )}
        {step === 8 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>VIBE REVEAL</Text>
            <Text style={artworkStyles.wizardHeadline}>LOOKS LIKE YOU’RE{`\n`}{(useApp.getState().lastVibeName || "FINDING YOUR VIBE").toUpperCase()}{`\n`}TODAY</Text>
            <View style={styles.surface}><Text style={styles.cardTitle}>Your vibe is earned</Text><Text style={styles.small}>This came from the way you answered the cards.</Text></View>
          </View>
        )}
        {step === 9 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>9 OF 12</Text>
            <Text style={artworkStyles.wizardHeadline}>YOUR PRONOUNS</Text>
            <Text style={styles.body}>So the app talks about you the way you do.</Text>
            <View style={artworkStyles.pronouns}>
              {["He / him", "She / her", "They / them", "Prefer not to say"].map((value) => (
                <Pressable key={value} onPress={() => set({ userPronouns: value })} style={[artworkStyles.pronounChoice, userPronouns === value && artworkStyles.pronounSelected]}>
                  <Text style={[styles.small, userPronouns === value && { color: colors.text }]}>{value}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {step === 10 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>10 OF 12</Text>
            <Text style={artworkStyles.wizardHeadline}>WHAT DO YOU WANT{`\n`}OUT OF A NIGHT?</Text>
            <Text style={styles.body}>The next screen asks what you want out of a night. This shows on your profile, so people can see what they have in common with you.</Text>
          </View>
        )}
        {step === 11 && (
          <View style={styles.preferencesExactScreen}>
            <Text style={styles.preferencesExactTitle}>WHAT DO YOU WANT{`\n`}OUT OF A NIGHT?</Text>
            <View style={styles.preferencesExactDivider} />
            <View style={styles.preferenceSliderCard}>
              {preferences.queue.map((card) => {
                const value = preferences.readings[card.factor]?.score ?? 50;
                const visual: Record<string, { emoji: string; label: string; color: string }> = {
                  FOOD: { emoji: "🍜", label: "FOOD", color: "#FF2E7A" },
                  LIVE: { emoji: "🎵", label: "LIVE", color: "#FF7A1A" },
                  POL: { emoji: "✨", label: "POLISH", color: "#FFC247" },
                  LATE: { emoji: "🌙", label: "LATE", color: "#8C5CFF" },
                  SCEN: { emoji: "👀", label: "SCENE", color: "#42D1A4" },
                  NOV: { emoji: "🧭", label: "NOVELTY", color: "#28CDE8" },
                  GAMES: { emoji: "🎲", label: "GAMES", color: "#BD4DFF" },
                  HERIT: { emoji: "🏛️", label: "HERITAGE", color: "#6474D8" },
                };
                const item = visual[card.factor] ?? { emoji: "•", label: card.factor, color: colors.pink };
                return (
                  <View key={card.id} style={styles.preferenceSliderRow}>
                    <View style={styles.preferencesExactIcon}><PreferenceEmoji emoji={item.emoji} color={item.color} /></View>
                    <View style={{ flex: 1 }}>
                    <View style={styles.preferenceSliderTop}>
                      <Text style={styles.preferencesExactLabel}>{item.label}</Text>
                      <Text style={styles.small}>{Math.round(value)}%</Text>
                    </View>
                    <PreferenceSlider
                      value={value}
                      lowLabel="Not bothered"
                      highLabel="Must have"
                      accentColor={item.color}
                      onChange={(nextValue) => updateWizardPreference(card.factor, nextValue)}
                    />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
        {step === 12 && (
          <View style={styles.canonicalSetupQuestion}>
            <Text style={styles.kicker}>YOU’RE READY</Text>
            <Text style={artworkStyles.wizardHeadline}>YOU’RE READY</Text>
            <Text style={styles.body}>Your vibe is {(useApp.getState().lastVibeName || "being worked out").toUpperCase()} today. {matchingCount === null ? "People who fit it are waiting." : `${matchingCount} people are already on it.`} Tap GO to open People.</Text>
            {faceScanComplete ? <Text style={[styles.small, { color: colors.mint }]}>Face scan complete. Your photo is saved privately.</Text> : faceScanSkipped ? <Text style={styles.small}>Face scan skipped for now.</Text> : null}
          </View>
        )}
        {step === 7 ? <Button onPress={() => set({ screen: "assessment", assessmentIndex: 0, scores: {}, actions: {}, assessment: createAssessment(), locked: true, onboardingStep: 8 })}>START THE SWIPE</Button> : step === 2 ? <>
          <Button onPress={next} disabled={!avatarUri}>CONTINUE</Button>
        </> : step === 3 || step === 12 ? null : <Button disabled={(step === 4 && (phone.replace(/\D/g, "").length < 10 || otpCooldown > 0)) || (step === 5 && otp.replace(/\D/g, "").length !== 6) || (step === 9 && !userPronouns)} onPress={() => { if (step === 11) set({ preferences: { ...preferences, cursor: preferences.queue.length, stage: "done" } }); void next(); }}>{step === 4 ? (otpCooldown > 0 ? `RESEND IN ${otpCooldown}` : "SEND CODE") : step === 5 ? "VERIFY CODE" : "CONTINUE"}</Button>}
        {step === 12 && <Button onPress={() => void finalizePreferenceOnboarding("people")}>GO</Button>}
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[styles.small, { color: colors.danger, marginTop: 8 }]}
          >
            {error}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
function Profile() {
  const {
    set,
    preferences,
    userName,
    userPronouns,
    userBio,
    avatarUri,
    postVibeProfile,
  } = useApp();
  const [nameError, setNameError] = useState("");
  if (!postVibeProfile) return <ProfileWizard />;
  const chosen = Object.entries(preferences.readings)
    .filter(([, reading]) => (reading?.score ?? 0) >= 88)
    .flatMap(([factor]) =>
      factor === "FOOD"
        ? ["Foodie"]
        : factor === "LIVE"
          ? ["Gig-Goer"]
          : factor === "POL"
            ? preferences.sense === "classy"
              ? ["Dressed For It"]
              : preferences.sense === "current"
                ? ["Hype"]
                : []
            : factor === "SCEN"
              ? ["Good Eye"]
              : factor === "NOV"
                ? ["First Timer"]
                : factor === "HERIT"
                  ? ["Old Soul"]
                  : [],
    );
  const preferenceLabels: Record<string, string> = {
    WHOLE_POINT: "The whole point",
    NICE_TO_HAVE: "Nice to have",
    DONT_MIND: "Don’t mind",
    DONT_CARE: "Don’t care",
  };
  const preferenceRows = [
    ["FOOD", "Food"],
    ["LIVE", "Live act"],
    ["POL", "Dressed-up"],
    ["SCEN", "The look"],
    ["NOV", "Somewhere new"],
    ["HERIT", "Somewhere old"],
  ];
  const finish = async (persist = true) => {
    const current = useApp.getState();
    // Guests can complete the local onboarding flow. Persist the profile only
    // after authentication; otherwise a normal 401 would trap Save/Skip on
    // this screen instead of advancing to the discover feed.
    if (persist && current.isAuthenticated && current.authUser) {
      try {
        await getService().saveProfile({ name: current.userName.trim(), city: "New Delhi", pronouns: current.userPronouns, bio: current.userBio, preferences: Object.fromEntries(Object.entries(current.preferences.readings).map(([key, value]) => [key, value?.score ?? 0])) });
      } catch (cause) {
        setNameError(cause instanceof Error ? cause.message : "Profile could not be saved. Try again.");
      }
    }
    set({
      screen: "discover",
      locked: false,
      postVibeProfile: false,
      onboardingComplete: true,
      lastVibeDate: localDateKey(),
      lastVibeName: current.reuseLastVibe
        ? current.lastVibeName
        : vibeName(
            current.scores,
            latencyFirmness(current.assessment),
            current.assessment.chosenTop,
          ),
    });
  };
  const pickAvatar = async () => {
    await selectAvatar((uri) => {
      set({ avatarUri: uri });
      setNameError("");
    }, setNameError);
  };
  const initials = (userName || "You")
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <SafeAreaView testID={postVibeProfile ? "reference-screen-01.13" : "reference-screen-profile-wizard"} style={styles.safe}>
      <Header
        label="Your profile"
        onBack={() => set({ screen: postVibeProfile ? "reveal" : "login" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={artworkStyles.profileHero}>
          <Image
            source={profileHeaderArtwork}
            style={artworkStyles.profileHeroImage}
          />
          <View style={artworkStyles.profileHeroOverlay} />
          <View style={artworkStyles.profileHeroTop}>
            <Text style={artworkStyles.profileHeroEyebrow}>
              PROFILE DETAILS
            </Text>
            <View style={artworkStyles.profileHeroStatus}>
              <View style={styles.liveDot} />
              <Text style={artworkStyles.profileHeroStatusText}>
                PRIVATE BY DEFAULT
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add or change profile avatar"
            onPress={pickAvatar}
            style={artworkStyles.profileAvatarButton}
          >
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={artworkStyles.profileAvatarImage}
              />
            ) : (
              <View style={artworkStyles.profileAvatarFallback}>
                <Text style={artworkStyles.profileAvatarInitials}>
                  {initials}
                </Text>
              </View>
            )}
            <View style={artworkStyles.profileAvatarAdd}>
              <Ionicons name="camera" size={16} color={colors.bg} />
            </View>
          </Pressable>
          <View style={artworkStyles.profileHeroIdentity}>
            <Text style={artworkStyles.profileHeroName}>
              {userName || "Your name"}
            </Text>
            <Text style={artworkStyles.profileHeroMeta}>
              Delhi NCR
              {userPronouns ? ` · ${userPronouns}` : " · pronouns are optional"}
            </Text>
          </View>
        </View>
        <View style={artworkStyles.profileIntroRow}>
          <View>
            <Text style={styles.kicker}>YOUR PROFILE</Text>
            <Text style={styles.h2}>A little more you</Text>
          </View>
          <Text style={artworkStyles.profileCompletion}>03{`\n`}FIELDS</Text>
        </View>
        <View style={artworkStyles.profileSection}>
          <View style={artworkStyles.profileSectionHeading}>
            <Text style={styles.cardTitle}>Identity</Text>
            <Ionicons name="sparkles-outline" size={19} color={colors.pink} />
          </View>
          <TextInput
            accessibilityLabel="Your name"
            value={userName}
            onChangeText={(userName) => set({ userName })}
            placeholder="Your first name"
            placeholderTextColor={colors.muted}
            style={artworkStyles.profileInput}
            maxLength={40}
          />
          <Text style={styles.small}>This is how you’ll appear in rooms.</Text>
          <View style={artworkStyles.pronouns}>
            {["He / him", "She / her", "They / them", "Prefer not to say"].map(
              (value) => (
                <Pressable
                  key={value}
                  onPress={() => set({ userPronouns: value })}
                  style={[
                    artworkStyles.pronounChoice,
                    userPronouns === value && artworkStyles.pronounSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.small,
                      userPronouns === value && { color: colors.text },
                    ]}
                  >
                    {value}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        </View>
        <View style={artworkStyles.profileSection}>
          <View style={artworkStyles.profileSectionHeading}>
            <Text style={styles.cardTitle}>Your intro</Text>
            <Text style={artworkStyles.optional}>OPTIONAL</Text>
          </View>
          <TextInput
            accessibilityLabel="Profile bio"
            value={userBio}
            onChangeText={(userBio) => set({ userBio })}
            placeholder="One line that feels like you"
            placeholderTextColor={colors.muted}
            style={artworkStyles.profileInput}
            maxLength={120}
          />
          <Text style={styles.small}>{userBio.length}/120 characters</Text>
        </View>
        <View style={artworkStyles.profileSection}>
          <View style={artworkStyles.profileSectionHeading}>
            <Text style={styles.cardTitle}>Your signals</Text>
            <Text style={artworkStyles.optional}>FROM YOUR VIBE</Text>
          </View>
          {chosen.length > 0 ? (
            <View style={artworkStyles.badges}>
              {chosen.map(
                (tag) =>
                  profileBadges[tag] && (
                    <View key={tag} style={artworkStyles.badgeWrap}>
                      <Image
                        source={profileBadges[tag]}
                        style={artworkStyles.badgeImage}
                        accessibilityLabel={tag}
                      />
                      <Text style={artworkStyles.badgeLabel}>{tag}</Text>
                    </View>
                  ),
              )}
            </View>
          ) : (
            <Text style={styles.small}>
              Set your place preferences to unlock personal signals.
            </Text>
          )}
        </View>
        {(preferences.stage === "done" || postVibeProfile) && (
          <View style={styles.surface}>
            <Text style={styles.cardTitle}>What I care about in a place</Text>
            {preferenceRows.map(([factor, label]) => {
              const answer = preferences.answers[`P-${factor}`];
              return (
                <View key={factor} style={styles.menu}>
                  <Text style={styles.small}>{label}</Text>
                  <Text style={styles.small}>
                    {answer ? preferenceLabels[answer] : "Not set"}
                  </Text>
                </View>
              );
            })}
            {preferences.sense && (
              <Text style={styles.small}>
                Dressed-up, to me · {preferences.sense}
              </Text>
            )}
            {preferences.stage === "done" && (
              <Button
                kind="secondary"
                onPress={() =>
                  set({
                    screen: "preferences",
                    preferences: createPreferences(),
                  })
                }
              >
                Redo my preferences
              </Button>
            )}
          </View>
        )}
        {postVibeProfile ? (
          <>
            <Button onPress={() => finish(true)}>Save profile</Button>
            <Button kind="ghost" onPress={() => finish(false)}>
              Skip for now
            </Button>
          </>
        ) : (
          <>
            <Button
              onPress={() => {
                if (!userName.trim()) {
                  setNameError("Please enter your name.");
                  return;
                }
                setNameError("");
                set({ screen: "instructions" });
              }}
            >
              {preferences.stage === "done" ? "Set today’s vibe" : "Continue"}
            </Button>
            {nameError ? (
              <Text
                accessibilityRole="alert"
                style={[styles.small, { color: colors.danger, marginTop: 8 }]}
              >
                {nameError}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
function PreferenceIntro() {
  const { set } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label="Your preferences"
        onBack={() => set({ screen: "profile" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>BEFORE THE NIGHT</Text>
        <Text style={styles.h2}>
          First, the things you care about in a place
        </Text>
        <Text style={styles.body}>
          Swipe on the following things on the basis of how important they are
          to you in a place.
        </Text>
        <Button onPress={() => set({ screen: "preferences" })}>Let’s go</Button>
      </ScrollView>
    </SafeAreaView>
  );
}
function PreferenceSwipeCard({
  card,
  preferences,
  set,
}: {
  card: any;
  preferences: any;
  set: any;
}) {
  const panX = useRef(new Animated.Value(0)).current;
  const panY = useRef(new Animated.Value(0)).current;
  const [swipeFeedback, setSwipeFeedback] = useState("");
  const [artworkFailed, setArtworkFailed] = useState(false);
  const choose = (action: PreferenceAction) =>
    set({ preferences: answerPreference(preferences, action) });
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (event) =>
          (event.nativeEvent.touches?.length ?? 0) <= 1,
        onMoveShouldSetPanResponder: (event, g) =>
          (event.nativeEvent.touches?.length ?? 0) <= 1 && Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onPanResponderMove: (_, g) => {
          panX.setValue(g.dx);
          panY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          const distance = Math.max(Math.abs(g.dx), Math.abs(g.dy));
          if (distance < 90) {
            Animated.parallel([
              Animated.spring(panX, { toValue: 0, useNativeDriver: true }),
              Animated.spring(panY, { toValue: 0, useNativeDriver: true }),
            ]).start();
            setSwipeFeedback("");
            return;
          }
          const horizontal = Math.abs(g.dx) >= Math.abs(g.dy);
          const action: PreferenceAction = horizontal
            ? g.dx >= 0
              ? "NICE_TO_HAVE"
              : "DONT_MIND"
            : g.dy < 0
              ? "WHOLE_POINT"
              : "DONT_CARE";
          const label =
            action === "NICE_TO_HAVE"
              ? "NICE TO HAVE"
              : action === "DONT_MIND"
                ? "DON’T MIND"
                : action === "WHOLE_POINT"
                  ? "THE WHOLE POINT"
                  : "DON’T CARE";
          const dirX = horizontal ? (g.dx >= 0 ? 1 : -1) : 0;
          const dirY = horizontal ? 0 : g.dy < 0 ? -1 : 1;
          setSwipeFeedback(label);
          Animated.parallel([
            Animated.timing(panX, {
              toValue: dirX * 520,
              duration: 220,
              useNativeDriver: true,
            }),
            Animated.timing(panY, {
              toValue: dirY * 520,
              duration: 220,
              useNativeDriver: true,
            }),
          ]).start(() => {
            chooseRef.current(action);
            panX.setValue(0);
            panY.setValue(0);
            setSwipeFeedback("");
          });
        },
      }),
    [],
  );
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label="Your preferences"
        onBack={() => set({ screen: "profile" })}
      />
      <View style={styles.progress}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.max(8, (preferences.cursor / preferences.queue.length) * 100)}%`,
              },
            ]}
          />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>THE THINGS YOU CARE ABOUT</Text>
        <Text style={styles.h2}>How much does this matter in a place?</Text>
        <Animated.View
          {...responder.panHandlers}
          style={[
            artworkStyles.preferenceSwipeCard,
            {
              transform: [{ translateX: panX }, { translateY: panY }],
              opacity: panX.interpolate({
                inputRange: [-520, 0, 520],
                outputRange: [0.5, 1, 0.5],
              }),
            },
          ]}
        >
          {artworkFailed ? (
            <View style={artworkStyles.preferenceImageFallback}>
              <Ionicons name="images-outline" size={42} color={colors.cyan} />
              <Text style={artworkStyles.preferenceImageFallbackTitle}>{card.title}</Text>
              <Text style={artworkStyles.preferenceImageFallbackCopy}>Swipe to place this signal on your night.</Text>
            </View>
          ) : (
            <Image
              source={preferenceArtwork[card.id]}
              style={artworkStyles.preferenceImage}
              resizeMode="cover"
              onError={() => setArtworkFailed(true)}
              accessibilityLabel={card.title}
            />
          )}
          {swipeFeedback ? (
            <View
              pointerEvents="none" style={artworkStyles.preferenceSwipeFeedback}
            >
              <Text style={artworkStyles.preferenceSwipeFeedbackText}>
                {swipeFeedback}
              </Text>
            </View>
          ) : null}
        </Animated.View>
        <Text style={styles.cardTitle}>{card.title}</Text>
        <Text style={styles.body}>{card.subtitle}</Text>
        <Text style={styles.swipeHint}>Swipe left, right, up or down</Text>
        <View style={styles.swipes}>
          {(
            [
              ["WHOLE_POINT", "THE WHOLE POINT", "arrow-up", colors.pink],
              ["NICE_TO_HAVE", "NICE TO HAVE", "arrow-forward", colors.green],
              ["DONT_MIND", "DON’T MIND", "arrow-back", colors.muted],
              ["DONT_CARE", "DON’T CARE", "arrow-down", colors.danger],
            ] as const
          ).map(([action, label, icon, color]) => (
            <Pressable
              key={action}
              onPress={() => choose(action)}
              style={styles.swipe}
            >
              <View style={[styles.swipeIcon, { borderColor: color }]}>
                <Ionicons name={icon as any} size={20} color={color} />
              </View>
              <Text style={styles.swipeLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.swipeLegend}>
          <Button
            kind="secondary"
            onPress={() => set({ preferences: backPreference(preferences) })}
          >
            Back
          </Button>
          <Button
            kind="secondary"
            onPress={() => set({ preferences: deferPreference(preferences) })}
          >
            Next
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
function PreferenceSlider({ value, onChange, lowLabel, highLabel, accentColor = colors.pink, showLabels = true }: { value: number; onChange: (value: number) => void; lowLabel: string; highLabel: string; accentColor?: string; showLabels?: boolean }) {
  const [width, setWidth] = useState(1);
  const update = (locationX: number) => onChange(Math.max(0, Math.min(100, Math.round((locationX / Math.max(1, width)) * 100))));
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => update(event.nativeEvent.locationX),
    onPanResponderMove: (event) => update(event.nativeEvent.locationX),
  }), [width]);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      {...responder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Preference importance"
      accessibilityValue={{ min: 0, max: 100, now: value }}
      style={styles.preferenceSlider}
    >
      {showLabels && <View style={styles.preferenceSliderLabels}>
        <Text style={styles.preferenceSliderEnd}>{lowLabel}</Text>
        <Text style={styles.preferenceSliderEnd}>{highLabel}</Text>
      </View>}
      <View style={styles.preferenceSliderTrack} />
      <View style={[styles.preferenceSliderFill, { width: `${value}%`, backgroundColor: accentColor }]} />
      <View style={[styles.preferenceSliderThumb, { left: `${Math.max(0, Math.min(100, value))}%`, borderColor: accentColor }]} />
    </View>
  );
}

function PreferenceEmoji({ emoji, color }: { emoji: string; color: string }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: -3, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [bob]);
  return <Animated.Text style={[styles.preferencesExactIconText, { color, transform: [{ translateY: bob }] }]}>{emoji}</Animated.Text>;
}

function PreferenceOffer() {
  const { set } = useApp();
  const skip = () => { void finalizePreferenceOnboarding(); };
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.preferenceOffer}>
        <View>
          <Text style={styles.kicker}>YOUR PLACE, YOUR WAY</Text>
          <Text style={styles.h1}>What makes a place worth it?</Text>
          <Text style={styles.body}>
            Add a few preferences to make venue matches feel more like yours. It’s optional, and you can change them any time.
          </Text>
        </View>
        <View>
          <Button onPress={() => set({ screen: "preferences" })}>Set preferences</Button>
          <Button kind="secondary" onPress={skip}>Skip for now</Button>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Preferences() {
  const { set, preferences } = useApp();
  const [sense, setSense] = useState<"classy" | "current" | "both" | "">(preferences.sense ?? "");
  const [values, setValues] = useState<Record<string, number>>(() => Object.fromEntries(
    preferences.queue.map((card) => [card.factor, preferences.readings[card.factor]?.score ?? 50]),
  ));
  const polishValue = values.POL ?? 50;
  const needsPolishSense = polishValue >= 78;
  const save = () => {
    if (needsPolishSense && !sense) return;
    const answers = Object.fromEntries(preferences.queue.map((card) => {
      const value = values[card.factor] ?? 50;
      return [card.id, value >= 78 ? "WHOLE_POINT" : value >= 52 ? "NICE_TO_HAVE" : value >= 26 ? "DONT_MIND" : "DONT_CARE"];
    })) as Record<string, PreferenceAction>;
    const readings = Object.fromEntries(preferences.queue.map((card) => [card.factor, {
      score: values[card.factor] ?? 50,
      importance: (values[card.factor] ?? 50) / 100,
      ...(card.factor === "POL" && needsPolishSense ? { sense: sense || undefined } : {}),
    }]));
    set({ preferences: { ...preferences, answers, readings, sense: needsPolishSense ? sense || undefined : undefined, cursor: preferences.queue.length, stage: "done" } });
    void finalizePreferenceOnboarding();
  };
  return (
    <SafeAreaView testID="reference-screen-22.03" style={styles.preferencesExactScreen}>
      <ScrollView contentContainerStyle={styles.preferencesExactContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.preferencesExactTitle}>WHAT DO YOU WANT{`\n`}OUT OF A NIGHT?</Text>
        <View style={styles.preferencesExactDivider} />
        <View style={styles.preferencesExactRows}>
          {preferences.queue.map((card) => {
            const value = values[card.factor] ?? 50;
            const ends: Record<string, [string, string]> = {
              FOOD: ["Not bothered", "Must have"],
              LIVE: ["Quiet", "Live music"],
              POL: ["Casual", "Dressed up"],
              LATE: ["Home early", "Stay out late"],
              SCEN: ["Familiar", "The look"],
              NOV: ["Somewhere familiar", "Somewhere new"],
              HERIT: ["Somewhere new", "Somewhere old"],
              GAMES: ["No games", "Games"],
            };
            const [lowLabel, highLabel] = ends[card.factor] ?? ["Not important", "Must have"];
            const visual: Record<string, { emoji: string; label: string; color: string }> = {
              FOOD: { emoji: "🍜", label: "FOOD", color: "#FF2E7A" },
              LIVE: { emoji: "🎵", label: "LIVE", color: "#FF7A1A" },
              POL: { emoji: "✨", label: "POLISH", color: "#FFC247" },
              LATE: { emoji: "🌙", label: "LATE", color: "#8C5CFF" },
              SCEN: { emoji: "👀", label: "SCENE", color: "#42D1A4" },
              NOV: { emoji: "🧭", label: "NOVELTY", color: "#28CDE8" },
              GAMES: { emoji: "🎲", label: "GAMES", color: "#BD4DFF" },
              HERIT: { emoji: "🏛️", label: "HERITAGE", color: "#6474D8" },
            };
            const item = visual[card.factor] ?? { emoji: "•", label: card.factor, color: colors.pink };
            return (
              <View key={card.id} style={styles.preferencesExactRow}>
                <View style={styles.preferencesExactIcon}><PreferenceEmoji emoji={item.emoji} color={item.color} /></View>
                <View style={styles.preferencesExactControl}>
                  <View style={styles.preferencesExactLabelRow}>
                    <Text style={styles.preferencesExactLabel}>{item.label}</Text>
                    <Text style={styles.preferencesExactValue}>{value}</Text>
                  </View>
                  <PreferenceSlider value={value} lowLabel={lowLabel} highLabel={highLabel} showLabels={false} accentColor={item.color} onChange={(next) => setValues((current) => ({ ...current, [card.factor]: next }))} />
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Finish preferences" onPress={save} disabled={needsPolishSense && !sense} style={[styles.preferencesExactFinish, needsPolishSense && !sense && { opacity: 0.45 }]}><Text style={styles.preferencesExactFinishText}>FINISH</Text></Pressable>
    </SafeAreaView>
  );
}

function LegacyPreferences() {
  const { set, preferences } = useApp();
  const card = currentPreference(preferences);
  const [selectedSense, setSelectedSense] = useState<
    "classy" | "current" | "both" | ""
  >(preferences.sense ?? "");
  if (preferences.stage === "sense")
    return (
      <SafeAreaView style={styles.safe}>
        <Header
          label="Your preferences"
          onBack={() => set({ screen: "profile" })}
        />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.kicker}>ONE DETAIL</Text>
          <Text style={styles.h2}>Which of these is dressed-up, to you?</Text>
          <Text style={styles.body}>
            There is no right answer. Choose the room that feels like dressed-up
            to you.
          </Text>
          {[
            ["classy", "Suits and dresses"],
            ["current", "Streetwear and polish"],
          ].map(([sense, label]) => (
            <Pressable
              key={sense}
              style={[
                artworkStyles.senseOption,
                selectedSense === sense && artworkStyles.senseSelected,
              ]}
              onPress={() => setSelectedSense(sense as "classy" | "current")}
            >
              <Image
                source={
                  dressSenseArtwork[sense as keyof typeof dressSenseArtwork]
                }
                style={artworkStyles.senseImage}
              />
              <Text style={[styles.cardTitle, artworkStyles.senseLabel]}>
                {label}
              </Text>
              {selectedSense === sense ? (
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={colors.pink}
                  style={artworkStyles.senseCheck}
                />
              ) : null}
            </Pressable>
          ))}
          <Pressable
            style={[
              artworkStyles.senseBoth,
              selectedSense === "both" && artworkStyles.senseSelected,
            ]}
            onPress={() => setSelectedSense("both")}
          >
            <Text style={styles.cardTitle}>Both</Text>
            {selectedSense === "both" ? (
              <Ionicons name="checkmark-circle" size={24} color={colors.pink} />
            ) : null}
          </Pressable>
          <Button
            onPress={() =>
              selectedSense
                ? set({
                    preferences: choosePreferenceSense(
                      preferences,
                      selectedSense,
                    ),
                  })
                : undefined
            }
            kind={selectedSense ? "primary" : "secondary"}
          >
            Continue
          </Button>
        </ScrollView>
      </SafeAreaView>
    );
  if (!card)
    return (
      <SafeAreaView style={styles.safe}>
        <Header label="Preferences saved" />
        <View style={styles.content}>
          <Text style={styles.kicker}>YOUR PLACE, YOUR WAY</Text>
          <Text style={styles.h2}>That’s your baseline</Text>
          <Text style={styles.body}>
            These preferences stay with your profile until you choose to edit
            them.
          </Text>
          <Button onPress={() => set({ screen: "instructions" })}>
            Continue to tonight
          </Button>
        </View>
      </SafeAreaView>
    );
  return (
    <PreferenceSwipeCard card={card} preferences={preferences} set={set} />
  );
}
function Instructions() {
  const { set } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label="Tonight’s vibe"
        onBack={() => set({ screen: "profile" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pill}>
          <View style={styles.liveDot} />
          <Text style={styles.pillText}>YOUR DAILY VIBE</Text>
        </View>
        <Text style={styles.h2}>Swipe how you feel about tonight</Text>
        <Text style={styles.body}>
          Six cards at minimum, twelve at most. Answer a card strongly — love it
          or hard pass — and that factor is settled. Answer it mildly and you
          get one more card on that factor only. The deck gets shorter when you
          commit.
        </Text>
        <View style={styles.swipeLegend}>
          {[
            ["arrow-up", "LOVE", colors.pink],
            ["arrow-forward", "UP FOR IT", colors.green],
            ["arrow-back", "NOT FOR ME", colors.muted],
            ["arrow-down", "HARD PASS", colors.danger],
          ].map(([icon, label, color]) => (
            <View style={styles.legend} key={label as string}>
              <Ionicons name={icon as any} size={18} color={color as string} />
              <Text style={styles.small}>{label}</Text>
            </View>
          ))}
        </View>
        <Button
          onPress={() =>
            set({
              screen: "assessment",
              assessmentIndex: 0,
              scores: {},
              actions: {},
              assessment: createAssessment(),
            })
          }
        >
          Let’s go
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
function Reveal() {
  const {
    set,
    assessment,
    onboardingComplete,
    lastVibeName,
    reuseLastVibe,
    scores,
    vibeReplay,
  } = useApp();
  const name =
    reuseLastVibe && lastVibeName
      ? lastVibeName
      : vibeName(scores, latencyFirmness(assessment), assessment.chosenTop);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(18)).current;
  const scale = useRef(new Animated.Value(0.9)).current;
  const pulse = useRef(new Animated.Value(0.72)).current;
  const accent = name.toLowerCase().includes("climber") ? "#FF7A1A" : name.toLowerCase().includes("table") ? "#7A5CFF" : name.toLowerCase().includes("floor") ? "#FF2E7A" : "#24E0FF";
  const artwork = revealArtwork[name] ?? resolveVibeArtwork(scores);
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    const ring = Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(pulse, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1.08, duration: 1000, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(pulse, { toValue: 0.72, duration: 1000, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    ]));
    ring.start();
    return () => ring.stop();
  }, [name]);
  const finish = () =>
    set({
      screen: "discover",
      locked: false,
      onboardingComplete: true,
      lastVibeDate: localDateKey(),
      lastVibeName: name,
      reuseLastVibe: false,
      vibeReplay: false,
    });
  const reconsider = () => {
    const replay = createMildReplayAssessment(assessment);
    if (!replay.queue.length) return;
    set({ screen: "assessment", assessment: replay, assessmentIndex: 0, locked: true, vibeReplay: true });
  };
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: accent }]}>
      <ImageBackground source={artwork} resizeMode="cover" imageStyle={{ opacity: 0.52 }} style={styles.revealMinimal}>
        <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(6,6,9,0.72)" }} />
        <Animated.View style={[styles.revealMinimalCopy, { opacity, transform: [{ translateY }] }]}>
          <Text style={[styles.kicker, { color: accent }]}>LOOKS LIKE YOU’RE</Text>
          <Animated.Text style={[styles.revealTitle, { color: accent, transform: [{ scale }] }]}>{name.toUpperCase()}</Animated.Text>
          <Text style={styles.revealSentence}>TODAY</Text>
          <Animated.View style={[styles.revealRings, { borderColor: accent, opacity: pulse, transform: [{ scale }] }]}><View style={[styles.revealRingInner, { borderColor: accent }]}><View style={[styles.revealRingCore, { backgroundColor: accent }]} /></View></Animated.View>
          {!vibeReplay ? <Pressable accessibilityRole="button" onPress={reconsider}><Text style={[styles.revealChangeHint, { color: colors.text, textDecorationLine: "underline" }]}>I DON’T AGREE</Text></Pressable> : null}
        </Animated.View>
        <Button kind="secondary"
          onPress={() =>
            onboardingComplete
              ? finish()
              : set({ screen: "profile", postVibeProfile: false, onboardingStep: 9 })
          }
          >
            WHAT’S NEXT
        </Button>
      </ImageBackground>
    </SafeAreaView>
  );
}
function Discover() {
  const { set, locked, scores, assessment, userName, skeleton } = useApp();
  const todayName = vibeName(
    scores,
    latencyFirmness(assessment),
    assessment.chosenTop,
  );
  const shape = skeleton.updatedAt ? { tags: skeleton.tags, stopCount: skeleton.stops } : chemistryV2([scores]);
  const vibeImage = resolveVibeArtwork(scores);
  return (
    <SafeAreaView style={styles.safe}>
      <Header label="Explore" />
      <ScrollView contentContainerStyle={styles.homeContent}>
        <View style={styles.homeTop}>
          <View>
            <Text style={styles.kicker}>DELHI NCR · TONIGHT</Text>
            <Text style={styles.homeTitle}>A night that fits.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search people, places and rooms"
            onPress={() => set({ screen: "search" })}
            style={styles.iconButton}
          >
            <Ionicons name="search" size={22} color={colors.text} />
          </Pressable>
        </View>
        <Pressable
          onPress={() => set({ screen: "profileHome" })}
          style={artworkStyles.homeProfilePill}
        >
          <View style={styles.liveDot} />
          <Text style={artworkStyles.profilePillText}>
            {userName || "Your profile"}
            {locked ? " · vibe not set" : ` · ${todayName}`}
          </Text>
          <Ionicons name="chevron-forward" size={17} color={colors.muted} />
        </Pressable>
        {locked && (
          <View style={artworkStyles.homeLocked}>
            <Ionicons
              name="lock-closed-outline"
              size={27}
              color={colors.pink}
            />
            <Text style={styles.cardTitle}>
              Your night is still taking shape.
            </Text>
            <Text style={styles.small}>
              Play today’s swipe game to unlock your recommendations.
            </Text>
            <Button onPress={() => set({ screen: "instructions" })}>
              Play today’s vibe
            </Button>
          </View>
        )}
        {!locked && (
          <>
            <View style={artworkStyles.homeVibeHero}>
              <Image source={vibeImage} style={artworkStyles.homeVibeImage} />
              <View style={artworkStyles.homeVibeShade} />
              <View style={artworkStyles.homeVibeCopy}>
                <Text style={artworkStyles.homeEyebrow}>YOUR VIBE</Text>
                <Text style={artworkStyles.homeVibeName}>{todayName}</Text>
                <Text style={artworkStyles.homeVibeMeta}>
                  {shape.tags[0] ?? "In Sync"} · {shape.stopCount}{" "}
                  {shape.stopCount === 1 ? "stop" : "stops"}
                </Text>
              </View>
              <Ionicons
                name="sparkles"
                size={25}
                color={colors.pink}
                style={artworkStyles.homeVibeSpark}
              />
            </View>
            <View style={artworkStyles.homeSectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  What’s on your wavelength
                </Text>
                <Text style={artworkStyles.shelfSubhead}>
                  Places matched to your profile
                </Text>
              </View>
              <Text style={artworkStyles.homeShelfLabel}>MATCHED FOR YOU</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={artworkStyles.venueShelf}
            >
              {venues.map((venue, index) => (
                <Pressable
                  key={`${venue.name}-${index}`}
                  onPress={() =>
                    set({
                      screen: "feature",
                      featureMode: "venue",
                      selectedVenueName: venue.name,
                    })
                  }
                  style={artworkStyles.homeVenueCard}
                >
                  <Image
                    source={venueArtwork[venue.name]}
                    style={artworkStyles.homeVenueImage}
                  />
                  <View style={artworkStyles.homeVenueShade} />
                  <View style={artworkStyles.homeVenueContent}>
                    <View style={artworkStyles.homeVenueTop}>
                      <Text style={artworkStyles.homeVenueArea}>
                        {venue.area.toUpperCase()}
                      </Text>
                      <Text
                        style={[
                          artworkStyles.homeVenueMatch,
                          {
                            color: [
                              colors.mint,
                              colors.cyan,
                              colors.pink,
                              colors.cyan,
                            ][index],
                          },
                        ]}
                      >
                        {80 - index * 4}% MATCH
                      </Text>
                    </View>
                    <View>
                      <Text style={artworkStyles.homeVenueName}>
                        {venue.name.toUpperCase()}
                      </Text>
                      <Text style={artworkStyles.homeVenueMeta}>
                        {venue.type} · {venue.tag}
                      </Text>
                      <View style={artworkStyles.homeVenueAction}>
                        <Text style={artworkStyles.venueFooterText}>
                          VIEW PLACE
                        </Text>
                        <Ionicons
                          name="arrow-forward"
                          size={18}
                          color={colors.pink}
                        />
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
            <View style={artworkStyles.homeCityHeader}>
              <View>
                <Text style={styles.sectionTitle}>Around the city</Text>
                <Text style={artworkStyles.shelfSubhead}>
                  A live neighbourhood view, kept approximate
                </Text>
              </View>
              <Ionicons name="navigate-outline" size={21} color={colors.pink} />
            </View>
            <View style={artworkStyles.homeCityCard}>
              <View style={styles.mapPulse} />
              <View style={artworkStyles.cityPin}>
                <Ionicons name="location" size={22} color={colors.bg} />
              </View>
              <Text style={artworkStyles.cityTitle}>
                New Delhi is moving tonight.
              </Text>
              <Text style={styles.small}>
                Recommendations are based on your vibe, preferences and
                neighbourhood-level venue data.
              </Text>
              <Button
                kind="secondary"
                onPress={() => set({ screen: "search" })}
              >
                Explore places
              </Button>
            </View>
          </>
        )}
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
function venuePreview(venue: { type: string; area: string; tag: string; scores?: Record<string, number> }) {
  const tag = String(venue.tag ?? "").trim();
  if (tag && !/your night|room keeps building|delhi stop selected/i.test(tag)) return tag;
  const strongest = Object.entries(venue.scores ?? {}).sort(([, left], [, right]) => right - left)[0]?.[0];
  const copy: Record<string, string> = {
    FOOD: "A food-led stop for settling in properly.",
    LIVE: "A live-music room for letting the night move.",
    POL: "A dressed-up room for making an entrance.",
    SCEN: "A considered room with something to look at.",
    NOV: "A new corner for changing the shape of the night.",
    HERIT: "A place with history that rewards staying awhile.",
    GAMES: "A social stop with something to do together.",
  };
  return copy[strongest ?? ""] ?? `${venue.type} in ${venue.area}, selected for this shape.`;
}

type HomeGateState = "normal" | "waiting" | "deck" | "held" | "running";

function HomeGate({ state, vibeReady, onHold, onOpen }: { state: HomeGateState; vibeReady: boolean; onHold: () => void; onOpen: () => void }) {
  const copy = {
    normal: {
      id: "02.01",
      eyebrow: vibeReady ? "THE GATE" : "YOUR DAILY VIBE",
      title: vibeReady ? "Nothing is waiting" : "Set your vibe first",
      body: vibeReady ? "Your nights, invites and people will appear here when something moves." : "Complete today’s 12-card swipe before you build a night or find your people.",
      action: vibeReady ? "BUILD A NIGHT" : "START DAILY SWIPE",
    },
    waiting: {
      id: "02.02",
      eyebrow: "THE GATE",
      title: "Something is waiting",
      body: "Someone has opened the door to a night that might fit your vibe.",
      action: "SEE THE INVITE",
    },
    deck: {
      id: "02.03",
      eyebrow: "IN THE MIDDLE OF THE DECK",
      title: "One night is taking shape",
      body: "The invite is still being built. Hold your place while the people and stops settle.",
      action: "HOLD THIS INVITE",
    },
    held: {
      id: "02.04",
      eyebrow: "HELD FOR YOU",
      title: "Your invite is held",
      body: "Take a moment. You can accept it, pass, or leave it here until you are ready.",
      action: "OPEN INVITE",
    },
    running: {
      id: "02.05",
      eyebrow: "RUNNING NOW",
      title: "Your night is moving",
      body: "The gate stays open while the night is running. Open it to see where everyone is.",
      action: "OPEN RUNNING NIGHT",
    },
  }[state];

  return (
    <View testID={`reference-screen-${copy.id}`} style={[artworkStyles.homeGateCard, state === "running" && artworkStyles.homeGateRunning]}>
      <Text style={styles.kicker}>{copy.eyebrow}</Text>
      <Text style={styles.h2}>{copy.title}</Text>
      <Text style={styles.body}>{copy.body}</Text>
      <Button onPress={state === "waiting" || state === "deck" ? onHold : onOpen}>{copy.action}</Button>
      {state === "held" ? <Button kind="secondary" onPress={onOpen}>PASS FOR NOW</Button> : null}
    </View>
  );
}

function HomeReferenceScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  const firstDay = auditId === "04.05";
  const noNight = auditId === "04.03" || auditId === "04.06";
  const hasOneNight = auditId === "04.04";
  const imageA = vibeCardArtwork["V-ENRG-A"];
  const imageB = vibeCardArtwork["V-CROWD-A"];
  const imageC = vibeCardArtwork["V-AFFIL-B"];
  const imageD = vibeCardArtwork["V-ROAM-A"];
  const CardImage = ({ source, style }: { source: any; style?: any }) => <Image source={source} style={[homeReferenceStyles.art, style]} resizeMode="cover" />;
  return <SafeAreaView style={styles.safe}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={homeReferenceStyles.page}>
      <View style={homeReferenceStyles.status}><Text style={homeReferenceStyles.statusText}>11:42</Text><Text style={homeReferenceStyles.statusText}>SHFFL</Text><Text style={homeReferenceStyles.statusText}>86%</Text></View>
      <View style={homeReferenceStyles.header}>
        <View style={homeReferenceStyles.avatar}><View style={homeReferenceStyles.avatarGlow} /></View>
        <View style={homeReferenceStyles.vibeCopy}><Text style={homeReferenceStyles.mono}>YOUR VIBE TODAY</Text><Text style={homeReferenceStyles.vibe}>LOUD GIVER</Text></View>
        <View style={homeReferenceStyles.headerActions}><Pressable onPress={() => set({ screen: "feature", featureMode: "notifications" })} style={homeReferenceStyles.roundButton}><Ionicons name="notifications-outline" size={25} color={colors.text} />{auditId === "08.01" ? <View style={homeReferenceStyles.notificationBadge}><Text style={homeReferenceStyles.notificationBadgeText}>3</Text></View> : null}</Pressable><Pressable onPress={() => set({ screen: "feature", featureMode: "settings" })} style={homeReferenceStyles.roundButton}><Ionicons name="settings-outline" size={25} color={colors.text} /></Pressable></View>
      </View>
      {firstDay && <View style={homeReferenceStyles.firstDay}><Text style={homeReferenceStyles.mono}>YOUR FIRST NIGHT · 2 OF 3</Text><View style={homeReferenceStyles.progress}><View /><View /><View style={{ backgroundColor: colors.line }} /></View><Text style={homeReferenceStyles.check}>✓  <Text style={homeReferenceStyles.strike}>Swipe, and get today’s vibe</Text></Text><Text style={homeReferenceStyles.check}>✓  <Text style={homeReferenceStyles.strike}>Verify your profile, so you can reach people</Text></Text><Pressable onPress={() => set({ screen: "shuffl" })}><Text style={homeReferenceStyles.check}>◯  Build a night, or join one <Text style={homeReferenceStyles.link}>SHFFL ›</Text></Text></Pressable></View>}
      <View style={homeReferenceStyles.labelRow}><Text style={homeReferenceStyles.mono}>♬ NOW PLAYING:</Text>{!noNight && <Text style={homeReferenceStyles.live}>LIVE</Text>}</View>
      {noNight ? <EmptyHomeCard title="YOU ARE NOT IN ANY NIGHTS" body="Nine nights are running in Delhi tonight. Find one somebody is already building, or start your own." onFind={() => set({ screen: "shuffl" })} image={imageD} /> : hasOneNight ? <View><ReferenceNightCard source={imageA} title="SUPPER AT NINE" meta="— ishaan ft. 4" /></View> : <View style={homeReferenceStyles.twoColumn}><ReferenceNightCard source={imageA} title="SUPPER AT NINE" meta="— ishaan ft. 4" /><ReferenceNightCard source={imageB} title="TABLE AND FLOOR" meta="— nitya ft. 2" /></View>}
      {(hasOneNight || (!noNight && !firstDay)) && <Pressable onPress={() => set({ screen: "shuffl" })} style={homeReferenceStyles.viewAll}><Text style={homeReferenceStyles.mono}>VIEW ALL  ˅</Text></Pressable>}
      {!hasOneNight && <Text style={[homeReferenceStyles.mono, homeReferenceStyles.sectionLabel]}>◉ OUT NOW</Text>}
      {hasOneNight ? null : noNight ? <EmptyHomeCard title="NOBODY YOU KNOW IS OUT" body="When a friend builds a night — or somebody whose guest list you are on does — it turns up here before it starts." onFind={() => set({ screen: "people" })} image={imageC} /> : <View style={homeReferenceStyles.twoColumn}><OutNowCard source={imageA} name="ZOYA" title="TABLE AND FLOOR" color={colors.pink} /><OutNowCard source={imageB} name="ISHAAN" title="UNNAMED NIGHT" color={colors.amber} /></View>}
      {firstDay && <View style={homeReferenceStyles.inviteHero}><CardImage source={homeCityArtwork} style={homeReferenceStyles.heroImage} /><Text style={homeReferenceStyles.heroTitle}>BRING THE PEOPLE YOU ALREADY GO OUT WITH</Text><Text style={homeReferenceStyles.heroBody}>This section fills with nights your <Text style={{ fontWeight: "800" }}>friends</Text> are building. <Text style={{ fontWeight: "800" }}>Send somebody a link</Text> — anyone who joins through it can be your friend straight away.</Text><Button onPress={() => set({ screen: "feature", featureMode: "gathering" })}>INVITE SOMEBODY</Button></View>}
      <Text style={[homeReferenceStyles.mono, homeReferenceStyles.sectionLabel]}>INVITES</Text>
      {hasOneNight ? <NothingWaitingCard /> : noNight || firstDay ? <EmptyHomeCard title="NOBODY HAS INVITED YOU YET" body="Invites turn up when somebody wants you in their night. Twelve people are on your vibe today." onFind={() => set({ screen: "people" })} image={imageC} /> : <View style={homeReferenceStyles.twoColumn}><InviteCard source={imageC} title="THE LONG WAY ROUND" meta="— zoya ft. 3" /><InviteCard source={imageD} title="DESSERT RUN" meta="— kabir" /></View>}
      <Pressable onPress={() => set({ screen: "shuffl" })} style={homeReferenceStyles.bottomBuilder}><View style={homeReferenceStyles.builderIcon} /><View style={{ flex: 1 }}><Text style={homeReferenceStyles.builderTitle}>Unnamed Night: Building…</Text><Text style={homeReferenceStyles.mono}>TAP TO OPEN THE BUILDER</Text></View><Text style={homeReferenceStyles.arrow}>›</Text></Pressable>
    </ScrollView>
    <Nav />
  </SafeAreaView>;
}

function NothingWaitingCard() {
  return <View style={homeReferenceStyles.nothingWaiting}><Text style={homeReferenceStyles.nothingTitle}>NOTHING WAITING</Text><Text style={homeReferenceStyles.nothingBody}>Invites and requests land here.</Text></View>;
}

function EmptyHomeCard({ title, body, onFind, image }: { title: string; body: string; onFind: () => void; image: any }) {
  return <View style={homeReferenceStyles.emptyCard}><Image source={image} style={homeReferenceStyles.emptyImage} resizeMode="cover" /><Text style={homeReferenceStyles.emptyTitle}>{title}</Text><Text style={homeReferenceStyles.emptyBody}>{body}</Text><Button kind="secondary" onPress={onFind}>FIND NIGHTS</Button></View>;
}

function ReferenceNightCard({ source, title, meta }: { source: any; title: string; meta: string }) { return <View style={homeReferenceStyles.nightCard}><Image source={source} style={homeReferenceStyles.nightImage} /><Text style={homeReferenceStyles.nightTitle}>{title}</Text><Text style={homeReferenceStyles.nightMeta}>{meta}</Text></View>; }
function OutNowCard({ source, name, title, color }: { source: any; name: string; title: string; color: string }) { return <View style={[homeReferenceStyles.outCard, { borderColor: color }]}><Image source={source} style={homeReferenceStyles.outImage} /><Text style={homeReferenceStyles.outName}>{name}</Text><Text style={homeReferenceStyles.outRole}>LOUD GIVER</Text><Text style={homeReferenceStyles.outTitle}>{title}</Text><Text style={homeReferenceStyles.outMeta}>At Piano Man now · one stop left</Text><View style={[homeReferenceStyles.join, { backgroundColor: color }]}><Text style={homeReferenceStyles.joinText}>ASK TO JOIN</Text></View></View>; }
function InviteCard({ source, title, meta }: { source: any; title: string; meta: string }) { return <View style={homeReferenceStyles.inviteCard}><Image source={source} style={homeReferenceStyles.inviteImage} /><Text style={homeReferenceStyles.inviteTitle}>{title}</Text><Text style={homeReferenceStyles.inviteMeta}>{meta}</Text><Text style={homeReferenceStyles.inviteLive}>● LIVE · 1H 15 IN</Text><Button kind="secondary" onPress={() => undefined}>ACCEPT</Button></View>; }

function HomeDashboard() {
  const { set, userName, userPronouns, avatarUri, plan, nightLibrary, lastVibeName, lastVibeDate, auditReferenceId, heldTap, runningNight } = useApp();
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const resetWarning = clock.getHours() === 1 && clock.getMinutes() === 29;
  const isAuditHome = auditReferenceId.startsWith("04.") || auditReferenceId === "05.03" || auditReferenceId === "06.04" || auditReferenceId === "08.01";
  const [friends, setFriends] = useState<Array<{ id: string; name: string; status: string }>>([]);
  const [friendNights, setFriendNights] = useState<RoomRecord[]>([]);
  useEffect(() => {
    let active = true;
    getService().listFriends().then((items) => { if (active) setFriends(items); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!friends.length) return;
    const friendIds = new Set(friends.filter((friend) => friend.status === "accepted").map((friend) => friend.id));
    void finalFlowService.discoverNights({ section: "your_mix", limit: 50 }).then((result) => {
      setFriendNights(result.items.filter((room) => (room.members || []).some((member) => friendIds.has(member))));
    }).catch(() => undefined);
  }, [friends]);
  const pendingInvites = friends.filter((friend) => friend.status === "pending");
  const acceptedFriends = friends.filter((friend) => friend.status === "accepted");
  const initialGate = auditReferenceId.startsWith("02.")
    ? ({ "02.01": "normal", "02.02": "waiting", "02.03": "deck", "02.04": "held", "02.05": "running" } as Record<string, HomeGateState>)[auditReferenceId]
    : null;
  const [gateOverride, setGateOverride] = useState<HomeGateState | null>(initialGate);
  const gateState: HomeGateState = plan.locked ? "running" : gateOverride || (pendingInvites.length ? "waiting" : "normal");
  const vibeReady = hasCurrentVibe(lastVibeName, lastVibeDate) || Boolean(initialGate);
  const startDailySwipe = () => set({ screen: "assessment", assessment: createAssessment(), assessmentIndex: 0, scores: {}, actions: {}, locked: false });
  const initials = (userName || 'You').trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  if (isAuditHome) return <HomeReferenceScreen auditId={auditReferenceId} />;
  const afterResetLock = useApp.getState().runningNight && (clock.getHours() > 1 || (clock.getHours() === 1 && clock.getMinutes() >= 30));
  if (afterResetLock) return <SafeAreaView style={styles.safe}>
    <View style={artworkStyles.dashboardHeader}><Text style={styles.headerLabel}>SH:FFL</Text><View style={styles.dashboardActions}><Pressable accessibilityRole="button" accessibilityLabel="Open settings" onPress={() => set({ screen: "feature", featureMode: "settings" })} style={styles.iconButton}><Ionicons name="settings-outline" size={21} color={colors.text} /></Pressable></View></View>
    <ScrollView contentContainerStyle={styles.homeContent}>
      <View style={[styles.surface, { borderColor: colors.green, backgroundColor: "#0C211E" }]}><Text style={[styles.kicker, { color: colors.green }]}>● LIVE · YOUR NIGHT</Text><Text style={styles.h2}>{plan.title || "YOUR NIGHT"}</Text><Text style={styles.body}>Your night is still running.</Text><Button onPress={() => set({ screen: "shuffl" })}>GO TO NIGHT</Button></View>
      <View style={[styles.surface, { borderStyle: "dashed", borderColor: colors.borderStrong }]}><Text style={styles.cardTitle}>EVERYTHING ELSE LOCKS AT 01:30</Text><Text style={styles.body}>Finding, building and messaging come back after tomorrow’s swipe. A night that is running does not stop.</Text></View>
    </ScrollView><Nav />
  </SafeAreaView>;
  return <SafeAreaView testID="reference-screen-04.01" style={styles.safe}>
      <View style={artworkStyles.dashboardHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => set({ screen: 'profileHome' })} style={artworkStyles.dashboardAvatar}>{avatarUri ? <Image source={{ uri: avatarUri }} style={artworkStyles.dashboardAvatarImage} /> : <Text style={artworkStyles.dashboardAvatarText}>{initials}</Text>}</Pressable>
      <Pressable testID={!lastVibeName ? "reference-screen-04.05" : undefined} accessibilityRole="button" accessibilityLabel="Open today's vibe" onPress={() => lastVibeName && vibeReady ? set({ screen: "vibe" }) : startDailySwipe()} style={styles.dashboardVibe}><Text style={styles.monoLight}>YOUR VIBE TODAY</Text><Text style={styles.dashboardVibeName}>{(lastVibeName || "SET YOUR VIBE").toUpperCase()}</Text></Pressable>
      <View style={styles.dashboardActions}><Pressable testID="reference-screen-08.01" accessibilityRole="button" accessibilityLabel="Open notifications" onPress={() => set({ screen: 'feature', featureMode: 'notifications' })} style={styles.iconButton}><Ionicons name="notifications-outline" size={21} color={colors.text} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Open settings" onPress={() => set({ screen: 'feature', featureMode: 'settings' })} style={styles.iconButton}><Ionicons name="settings-outline" size={21} color={colors.text} /></Pressable></View>
    </View>
    <ScrollView contentContainerStyle={styles.homeContent}>
      {resetWarning ? <View style={{ borderWidth: 1, borderColor: colors.gold, borderRadius: 22, padding: 18, marginBottom: 18, backgroundColor: "#241D10" }}><Text style={[styles.body, { color: colors.gold, fontWeight: "800" }]}>◷  01:29. Your vibe resets in a minute.{runningNight ? " The night you are in stays open." : ""}</Text></View> : null}
      <Pressable testID="reference-screen-04.02" accessibilityRole="search" onPress={() => set({ screen: 'peopleSearch' })} style={styles.input}><Ionicons name="search" size={20} color={colors.muted} /><Text style={[styles.small, { flex: 1 }]}>Search for people</Text><Ionicons name="arrow-forward" size={18} color={colors.pink} /></Pressable>
      <HomeGate
        state={gateState}
        onHold={() => setGateOverride(gateState === "waiting" ? "deck" : "held")}
        vibeReady={vibeReady}
        onOpen={() => !vibeReady && gateState === "normal" ? startDailySwipe() : set({ screen: pendingInvites.length ? 'feature' : 'shuffl', featureMode: pendingInvites.length ? 'gathering' : undefined })}
      />
      {heldTap?.kind === "invite" ? <View style={[styles.surface, { borderColor: colors.pink, marginBottom: 18 }]}><Text style={styles.kicker}>IN YOUR GATE · WAITED FOR YOU</Text><Text style={styles.cardTitle}>{heldTap.nightName}</Text><Text style={styles.small}>{heldTap.info}</Text><Text style={[styles.small, { marginTop: 6 }]}>{heldTap.personName} invited you.</Text><View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}><Button onPress={() => set({ heldTap: null, screen: "feature", featureMode: "gathering" })}>ACCEPT</Button><Button kind="secondary" onPress={() => set({ heldTap: null })}>IGNORE</Button></View></View> : null}
      <View style={artworkStyles.dashboardSectionHeader}><Text style={styles.sectionTitle}>NOW PLAYING:</Text><Text style={styles.monoLight}>{plan.exists || nightLibrary.length ? `${Math.max(1, nightLibrary.length + (plan.exists ? 1 : 0))} NIGHT${nightLibrary.length + (plan.exists ? 1 : 0) === 1 ? '' : 'S'}` : 'NONE'}</Text></View>
      {plan.exists || nightLibrary.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} accessibilityLabel="Now playing nights">
      {[...(plan.exists ? [plan] : []), ...nightLibrary].slice(0, 5).map((night, index) => <Pressable key={`${night.id || 'local'}-${index}`} testID={!pendingInvites.length ? "reference-screen-04.04" : undefined} accessibilityRole="button" accessibilityLabel={`Open ${night.title}`} onPress={() => set({ screen: 'shuffl', plan: night })} style={[artworkStyles.nowPlayingCard, { width: 250 }]}><Text style={styles.kicker}>{night.locked ? 'RUNNING NIGHT' : 'YOUR NIGHT'}</Text><Text style={styles.cardTitle} numberOfLines={2}>{night.title}</Text><Text style={styles.small}>{night.stops.length} stops · {night.locked ? 'locked and moving' : 'still taking shape'}</Text><Text style={[styles.small, { color: colors.pink, marginTop: 12 }]}>Open night →</Text></Pressable>)}
      </ScrollView> : <Pressable testID="reference-screen-04.03" accessibilityRole="button" onPress={() => set({ screen: 'shuffl' })} style={artworkStyles.nowPlayingCard}><Text style={artworkStyles.nowPlayingEmpty}>You’re not part of any nights so far..</Text><Ionicons name="disc-outline" size={54} color={colors.pink} /><Text style={[styles.small, { color: colors.pink, marginTop: 10 }]}>Click here to start building</Text></Pressable>}
      <View style={artworkStyles.dashboardSectionHeader}><View><Text style={styles.sectionTitle}>OUT NOW</Text><Text style={artworkStyles.shelfSubhead}>Friends and guest-list nights building or running</Text></View><Ionicons name="people-outline" size={20} color={colors.pink} /></View>
      {friendNights.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 2 }} accessibilityLabel="Friends activity">
        {friendNights.map((night) => <Pressable key={night.id} accessibilityRole="button" accessibilityLabel={`Open ${night.title}`} onPress={() => set({ screen: "shuffl" })} style={[styles.surface, { width: 240, minHeight: 126, justifyContent: "space-between" }]}><Text style={styles.kicker}>{night.activity_level ? night.activity_level.toUpperCase() : "FRIENDS ARE OUT"}</Text><Text style={styles.cardTitle} numberOfLines={2}>{night.title}</Text><Text style={styles.small}>{night.members?.length || 0} people · {night.stop_count || 0} stops</Text><Text style={[styles.small, { color: colors.pink }]}>Open night →</Text></Pressable>)}
      </ScrollView> : acceptedFriends.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 2 }} accessibilityLabel="Friends activity">
        {acceptedFriends.map((friend) => <Pressable key={friend.id} accessibilityRole="button" accessibilityLabel={`Open ${friend.name}'s profile`} onPress={() => set({ selectedPersonId: friend.id, selectedPersonName: friend.name, screen: 'feature', featureMode: 'visitor' })} style={[styles.surface, { width: 220, minHeight: 126, justifyContent: 'space-between' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={[styles.iconButton, { backgroundColor: colors.pinkBorder }]}><Ionicons name="person-outline" size={20} color={colors.pink} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle} numberOfLines={1}>{friend.name}</Text><Text style={styles.small}>In your circle</Text></View></View>
          <Text style={styles.small}>Open profile and shared moments →</Text>
        </Pressable>)}
      </ScrollView> : <Pressable testID="reference-screen-04.06" accessibilityRole="button" onPress={() => set({ screen: 'peopleSearch' })} style={styles.surface}><Text style={styles.cardTitle}>Find your people</Text><Text style={styles.small}>Add friends to see their nights, stories and invites here.</Text><Text style={[styles.small, { color: colors.pink, marginTop: 10 }]}>Search people →</Text></Pressable>}
      <Pressable accessibilityRole="button" onPress={() => set({ screen: 'feature', featureMode: 'stories' })} style={styles.surface}><Text style={styles.cardTitle}>Stories from your people</Text><Text style={styles.small}>{acceptedFriends.length ? `${acceptedFriends.length} friend${acceptedFriends.length === 1 ? '' : 's'} in your circle · shared moments appear here` : 'No shared moments yet.'}</Text><Text style={[styles.small, { color: colors.pink, marginTop: 10 }]}>Open stories →</Text></Pressable>
      <Pressable testID={pendingInvites.length ? "reference-screen-12.03" : undefined} accessibilityRole="button" onPress={() => set({ screen: 'feature', featureMode: 'gathering' })} style={styles.surface}><Text style={styles.kicker}>INVITES</Text><Text style={styles.cardTitle}>{pendingInvites.length ? `${pendingInvites.length} invite${pendingInvites.length === 1 ? '' : 's'} waiting for you` : 'No invites waiting'}</Text><Text style={styles.small}>{pendingInvites.length ? pendingInvites.map((friend) => friend.name).slice(0, 3).join(' · ') : 'When someone asks you into a night, it will appear here.'}</Text><Text style={[styles.small, { color: colors.pink, marginTop: 10 }]}>View invites →</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => set({ screen: 'feature', featureMode: 'inbox' })} style={styles.surface}><Text style={styles.kicker}>MESSAGES</Text><Text style={styles.cardTitle}>Your conversations</Text><Text style={styles.small}>Room updates, shared places and messages with your people.</Text><Text style={[styles.small, { color: colors.pink, marginTop: 10 }]}>Open messages →</Text></Pressable>
      {(plan.exists || heldTap || pendingInvites.length > 0 || runningNight) ? <View accessibilityLabel="Active night action bar" style={[styles.surface, { borderColor: colors.cyan, backgroundColor: "#0A1A20", marginBottom: 12 }]}><Text style={[styles.kicker, { color: colors.cyan }]}>ACTION BAR</Text><Text style={styles.cardTitle}>{runningNight ? "Your night is running" : pendingInvites.length ? "A night is waiting for you" : "Your night is building"}</Text><Text style={styles.small}>{runningNight ? "Open the locked Vinyl and see the next stop." : "Pick up where you left off."}</Text><Button onPress={() => set({ screen: "shuffl" })}>{runningNight ? "GO TO VINYL" : "OPEN VINYL"}</Button></View> : null}
    </ScrollView>
    <Nav />
  </SafeAreaView>;
}

function LegacyShufflScreen() {
  const { set, locked, plan, skeleton, nightFilters } = useApp();
  const hasNightFilters = nightFilters.distance !== "Anywhere in NCR" || nightFilters.budget !== "Any budget" || nightFilters.window !== "21–01" || nightFilters.types.length > 0;
  const filterChipLabel = hasNightFilters ? `${nightFilters.distance} · ${nightFilters.budget} · ${nightFilters.window}` : "SET FILTERS";
  const [friends, setFriends] = useState<Array<{ id: string; name: string; status: string }>>([]);
  const needsNightShape = !locked && !skeleton.updatedAt && !plan.exists;
  const hasDrawnShape = Boolean(skeleton.updatedAt);
  useEffect(() => {
    if (locked || needsNightShape) return;
    let active = true;
    getService().listFriends().then((items) => { if (active) setFriends(items.filter((item) => item.status === "accepted")); }).catch(() => undefined);
    return () => { active = false; };
  }, [locked, needsNightShape]);
  const openPicker = useCallback(() => {
    if (locked) {
      set({ screen: "dailyCheckin" });
      return;
    }
    set({ screen: "feature", featureMode: "customOuting" });
  }, [locked, set]);
  return (
    <SafeAreaView style={styles.safe}>
      <Header label="PLAY" onBack={() => set({ screen: "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        {(locked || needsNightShape) && (
          <View style={[styles.surface, { minHeight: 340, justifyContent: "center", alignItems: "center", borderColor: colors.pink + "66", backgroundColor: colors.surface + "dd" }]}>
            <View pointerEvents="none" style={{ position: "absolute", top: 18, left: 18, right: 18, bottom: 18, opacity: 0.18 }}>
              <View style={{ height: 92, borderRadius: 24, backgroundColor: colors.cyan, marginBottom: 14 }} />
              <View style={{ height: 92, borderRadius: 24, backgroundColor: colors.pink, marginLeft: 34, marginBottom: 14 }} />
              <View style={{ height: 92, borderRadius: 24, backgroundColor: colors.mutedDeep, marginRight: 34 }} />
            </View>
            <Text style={[styles.kicker, { color: colors.pink }]}>LOCKED</Text>
            <Text style={[styles.h1, { textAlign: "center", marginTop: 8 }]}>{locked ? "Draw tonight first" : "Shape tonight first"}</Text>
            <Text style={[styles.body, { textAlign: "center", maxWidth: 300 }]}>{locked ? "Play today’s vibe draw, then your SHFFL opens." : "Three choices and a line. Then all of this is yours."}</Text>
            <Button onPress={() => set({ screen: locked ? "dailyCheckin" : "feature", featureMode: locked ? undefined : "customOuting" })}>{locked ? "Start tonight’s draw" : "Start shaping tonight"}</Button>
          </View>
        )}
        {!locked && !needsNightShape && <>
        <View style={styles.playHeaderRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add friends to your night"
            onPress={() => set({ screen: "feature", featureMode: "gathering" })}
            style={styles.playAddFriendsPill}
          >
            <Ionicons name="people-outline" size={14} color={colors.text} />
            <Text style={styles.playHeaderPillText}>ADD FRIENDS</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Open night filters" onPress={() => set({ screen: "search" })} style={styles.playFilterPill}>
            <Ionicons name="options-outline" size={14} color={colors.pink} />
            <Text style={styles.playFilterText}>{filterChipLabel}</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search through venues and rooms"
          onPress={() => set({ screen: "search" })}
          style={styles.input}
        >
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={[styles.small, { flex: 1 }]}>Search through venues and rooms here</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.pink} />
        </Pressable>
        <Text style={styles.sectionTitle}>Friends that want your kind of night today</Text>
        <View style={styles.surface}>
          <Text style={styles.cardTitle}>{friends.length ? `${friends.length} friend${friends.length === 1 ? "" : "s"} match today` : "No matching friends yet"}</Text>
          <Text style={styles.small}>{friends.length ? friends.slice(0, 3).map((friend) => friend.name).join(" · ") : "Invite friends or start with your own shape."}</Text>
          <Button kind="secondary" onPress={() => set({ screen: "feature", featureMode: "gathering" })}>Add friends</Button>
        </View>
        <Text style={styles.sectionTitle}>Ranked rooms</Text>
        <Pressable onPress={() => set({ screen: "rooms" })} style={styles.surface}>
          <Text style={styles.cardTitle}>Rooms that match your vibe</Text>
          <Text style={styles.small}>Browse public rooms and see the night they are shaping.</Text>
          <Text style={[styles.small, { color: colors.pink }]}>See all rooms →</Text>
        </Pressable>
        <Text style={styles.sectionTitle}>The night everyone drew</Text>
        <View style={styles.surface}>
          <Text style={styles.cardTitle}>{plan.locked ? "Start a new night" : plan.exists ? plan.title : "No night selected yet"}</Text>
          <Text style={styles.small}>
            {plan.locked ? "Your locked plan is one tap away in the status bar." : plan.exists ? `${plan.stops.length} stop${plan.stops.length === 1 ? "" : "s"} · choose one venue per stop` : hasDrawnShape ? `${skeleton.stops} stop${skeleton.stops === 1 ? "" : "s"} · choose one venue per stop` : `${skeleton.stops} stop${skeleton.stops === 1 ? "" : "s"} · draw your shape first`}
          </Text>
          {plan.locked ? (
            <Button onPress={openPicker}>Build a new night</Button>
          ) : plan.exists ? (
            <Button onPress={() => set({ screen: "feature", featureMode: plan.locked ? "activePlan" : "customOuting" })}>Choose venues</Button>
          ) : hasDrawnShape ? (
            <Button onPress={() => set({ screen: "feature", featureMode: "venuePicker" })}>Choose venues</Button>
          ) : (
          <Button onPress={openPicker}>Build my night</Button>
          )}
        </View>
        <Button kind="secondary" onPress={openPicker}>Redraw shape</Button>
        <Text style={styles.sectionTitle}>Presets</Text>
        <View style={styles.surface}><Text style={styles.cardTitle}>Start with a shape</Text><Text style={styles.small}>Choose a starting point, then make it yours.</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>{["Pub crawl", "Clubbing", "Brunch + cocktails"].map((preset) => <Pressable key={preset} accessibilityRole="button" onPress={openPicker} style={[styles.pill, { borderColor: colors.line }]}><Text style={styles.pillText}>{preset}</Text></Pressable>)}</View></View>
        <Pressable accessibilityRole="button" onPress={() => set({ screen: "plans" })} style={styles.surface}>
          <View style={{ flex: 1 }}><Text style={styles.cardTitle}>Past plans</Text><Text style={styles.small}>Keep the nights that felt like you.</Text></View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
        </>}
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}

function ShufflScreen() {
  return <ShufflNightScreen />;
}

function PeopleScreen() {
  const { set, userName, lastVibeName } = useApp();
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [showAlternateVibe, setShowAlternateVibe] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all([getService().listPeople(), getService().listStories()]).then(([nextPeople, nextStories]) => {
      if (!alive) return;
      setPeople(nextPeople);
      setStories(nextStories);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const vibePeople = people.filter((person) => person.vibe_available && (person.vibe_match_score ?? 0) >= 70).slice(0, 20);
  const openPerson = (person: PersonRecord) => set({ selectedPersonId: person.id, selectedPersonName: person.name, screen: "feature", featureMode: "visitor" });
  return (
    <SafeAreaView testID={people.length ? "reference-screen-20.01" : "reference-screen-20.05"} style={styles.safe}>
      <Header label="PEOPLE" />
      <ScrollView testID="reference-screen-20.02" contentContainerStyle={styles.peopleContent}>
        <View style={styles.peopleTopActions}>
          <Button testID="reference-screen-20.04" kind="secondary" onPress={() => set({ screen: "feature", featureMode: "gathering" })}>REQUESTS</Button>
          <Pressable accessibilityLabel="Open messages" onPress={() => set({ screen: "feature", featureMode: "inbox" })} style={styles.peopleIcon}><Ionicons name="mail-outline" size={22} color={colors.text} /></Pressable>
        </View>
        <ScrollView testID="reference-screen-21.01" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRow}>
          <Pressable style={styles.storyItem} onPress={() => set({ screen: "feature", featureMode: "stories" })}><View style={[styles.storyCircle, styles.storyEmpty]}><Text style={styles.storyPlus}>+</Text></View><Text style={styles.storyLabel}>YOUR STORY</Text></Pressable>
          {stories.slice(0, 8).map((story) => <Pressable key={story.id} style={styles.storyItem} onPress={() => set({ screen: "feature", featureMode: "stories" })}><View style={[styles.storyCircle, { borderColor: colors.pink }]}><Text style={styles.storyInitial}>{(story.author_name ?? "S").slice(0, 1).toUpperCase()}</Text></View><Text style={styles.storyLabel}>{(story.author_name ?? "FRIEND").toUpperCase()}</Text></Pressable>)}
        </ScrollView>
        <Pressable accessibilityRole="search" onPress={() => set({ screen: "peopleSearch" })} style={styles.peopleSearchBox}><Ionicons name="search" size={19} color={colors.muted} /><Text style={styles.peopleSearchText}>Search a profile, or a vibe — try “talkative”</Text></Pressable>
        <Pressable
          testID={showAlternateVibe ? "reference-screen-03.02" : vibePeople.length === 0 ? "reference-screen-03.03" : vibePeople.length === 5 ? "reference-screen-03.04" : "reference-screen-22.01"}
          style={styles.vibeMatchesCard}
          onPress={() => setShowAlternateVibe((current) => !current)}
        >
          <Text style={styles.vibeMatchesTitle}>{(showAlternateVibe ? "A DIFFERENT" : (lastVibeName || "YOUR")).toUpperCase()}'S VIBE{`\n`}MATCHES</Text>
          <Text testID="reference-screen-03.01" style={styles.vibeToggleHint}>TODAY'S VIBE MATCHES</Text>
          <Text style={styles.monoLight}>{showAlternateVibe ? "THREE FRIENDS ON THIS VIBE" : `${vibePeople.length} PEOPLE ON YOUR VIBE TODAY`}</Text>
          {showAlternateVibe ? <View style={styles.vibeFriendStrip}>{vibePeople.slice(0, 3).map((person) => <View key={person.id} style={styles.vibeFriendDot}><Text style={styles.vibeFriendInitial}>{person.name.slice(0, 1).toUpperCase()}</Text></View>)}</View> : null}
          <Text style={styles.vibeToggleHint}>TAP TO {showAlternateVibe ? "SEE YOUR VIBE" : "SEE A FRIEND MIX"}</Text>
          <Ionicons name="chevron-forward" size={28} color={colors.text} style={styles.vibeChevron} />
        </Pressable>
        <View testID="reference-screen-20.03" style={styles.peopleSectionHeader}><Text style={styles.h2}>EXPLORE PROFILES</Text><Text style={styles.monoLight}>{people.length} ON SHFFL</Text><Pressable onPress={() => set({ screen: "peopleSearch" })}><Text style={styles.peopleSeeAll}>SEE ALL ›</Text></Pressable></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.exploreRow}>{people.slice(0, 8).map((person, index) => <Pressable key={person.id} testID={index === 0 ? "reference-screen-22.02" : undefined} onPress={() => openPerson(person)} style={styles.exploreCard}><View style={[styles.exploreArt, { backgroundColor: ["#9D225E", "#1D5B8A", "#9C7224", "#7A2B9D"][index % 4] }]}><Text style={styles.exploreVibe}>{(person.vibe_name || "NO VIBE YET").toUpperCase()}</Text></View><Text style={styles.exploreName}>{person.name.toUpperCase()}</Text><Text style={styles.small}>{person.vibe_match_score ? `${Math.round(person.vibe_match_score)}% chemistry` : "NO VIBE YET TODAY"}</Text></Pressable>)}</ScrollView>
        <View testID="reference-screen-27.10" style={styles.postsHeader}><Text style={styles.h2}>POSTS</Text><Text style={styles.monoLight}>LAST 24 HOURS</Text><Pressable testID="reference-screen-27.01" accessibilityLabel="Create a post" onPress={() => set({ screen: "feature", featureMode: "stories" })} style={styles.postAdd}><Text style={styles.postAddText}>+</Text></Pressable></View>
        <View testID="reference-screen-27.11" style={styles.postEmpty}><Text style={styles.cardTitle}>Your people’s nights will show here.</Text><Text style={styles.small}>Posts are shared from a night gallery and are visible to friends only.</Text></View>
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}

function PeopleSearch() {
  const { set } = useApp();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Array<{ id: string; name: string; city?: string; bio?: string; status?: string; vibe_name?: string; vibe_match_score?: number | null; vibe_match_label?: string; vibe_available?: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    getService().listPeople(query)
      .then((items) => { if (active) setPeople(items); })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);
  const visible = people;
  return (
    <SafeAreaView testID={loading ? "reference-screen-14.01" : !query.trim() ? "reference-screen-14.08" : !visible.length ? "reference-screen-23.04" : query.toLowerCase().includes("vibe") ? "reference-screen-23.02" : query.length < 3 ? "reference-screen-23.03" : "reference-screen-23.01"} style={styles.safe}>
      <Header label="PEOPLE" onBack={() => set({ screen: "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>YOUR PEOPLE</Text>
        <Text style={styles.h1}>Find someone</Text>
        <View style={styles.input}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput testID="reference-screen-23.03" accessibilityLabel="Search people" placeholder="Search people" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={{ flex: 1, color: colors.text, padding: 0 }} />
        </View>
        {loading && <Text style={styles.small}>Finding people…</Text>}
        {!loading && visible.map((person) => (
          <Pressable key={person.id} accessibilityRole="button" onPress={() => set({ selectedPersonId: person.id, selectedPersonName: person.name, screen: "feature", featureMode: "visitor" })} style={styles.surface}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={styles.iconButton}><Ionicons name="person-outline" size={21} color={colors.text} /></View>
            <View testID="reference-screen-14.10" style={{ flex: 1 }}><Text style={styles.cardTitle}>{person.name}</Text><Text style={styles.small}>{person.city ?? "Delhi NCR"}{person.bio ? ` · ${person.bio}` : ""}</Text><Text style={[styles.small, { color: person.vibe_match_score != null ? colors.pink : colors.muted }]}>{person.vibe_match_score != null ? `${person.vibe_match_score}% · ${person.vibe_match_label}` : (person.vibe_match_label ?? "Vibe not available")}</Text></View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
          </Pressable>
        ))}
        {!loading && !visible.length && <Text testID="reference-screen-14.11" style={styles.small}>No people match that search.</Text>}
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}

type SearchVenue = {
  name: string;
  type: string;
  area: string;
  tag: string;
  color: string;
  scores: Record<string, number>;
};
function Search() {
  const { set, nightFilters } = useApp();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>(nightFilters.types);
  const [distance, setDistance] = useState(nightFilters.distance);
  const [budget, setBudget] = useState(nightFilters.budget);
  const [window, setWindow] = useState(nightFilters.window);
  const [items, setItems] = useState<SearchVenue[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    getService()
      .getDiscovery()
      .then((result) => {
        if (!alive) return;
        const known = new Map(venues.map((venue) => [venue.name, venue]));
        setItems(
          result.map(
            (item) =>
              known.get(item.name) ?? {
                ...item,
                tag: "A place to make the night yours",
                color: colors.mint,
                scores: {},
              },
          ),
        );
        setLoadError(false);
      })
      .catch(() => {
        if (alive) {
          setItems([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const filters = ["Pub", "Live music", "Food", "Dressed-up"];
  const toggle = (filter: string) =>
    setSelected((current) =>
      current.includes(filter)
        ? current.filter((value) => value !== filter)
        : [...current, filter],
    );
  const results = useMemo(
    () =>
      items.filter((venue) => {
        const text =
          `${venue.name} ${venue.type} ${venue.area} ${venue.tag}`.toLowerCase();
        if (query.trim() && !text.includes(query.trim().toLowerCase()))
          return false;
        if (selected.includes("Pub") && venue.type !== "pub") return false;
        if (selected.includes("Live music") && venue.type !== "live room") return false;
        if (selected.includes("Food") && (venue.scores.FOOD ?? 0) < 60) return false;
        if (selected.includes("Dressed-up") && (venue.scores.POL ?? 0) < 60) return false;
        return true;
      }),
    [items, query, selected],
  );
  return (
    <SafeAreaView style={styles.safe}>
      <Header label="Search" onBack={() => set({ screen: "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.input}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput
            accessibilityLabel="Search places"
            placeholder="Search places and areas"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            style={{ flex: 1, color: colors.text, padding: 0 }}
            returnKeyType="search"
          />
        </View>
        <Text style={styles.sectionTitle}>Filters</Text>
        <Text style={styles.small}>Choose the boundaries for this night, then apply them to admitted SHFFL venues.</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          {["Near me", "Up to 8 km", "Anywhere in NCR"].map((value) => <Pressable key={value} onPress={() => setDistance(value)} style={[styles.filter, { flexGrow: 1 }, distance === value && { borderColor: colors.pink }]}><Text style={styles.cardTitle}>{value}</Text></Pressable>)}
        </View>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
          {["Any budget", "₹", "₹₹", "₹₹₹"].map((value) => <Pressable key={value} onPress={() => setBudget(value)} style={[styles.pill, budget === value && { borderColor: colors.pink, backgroundColor: colors.pink + "18" }]}><Text style={styles.pillText}>{value}</Text></Pressable>)}
        </View>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
          {["19–23", "21–01", "23–02"].map((value) => <Pressable key={value} onPress={() => setWindow(value)} style={[styles.pill, window === value && { borderColor: colors.pink, backgroundColor: colors.pink + "18" }]}><Text style={styles.pillText}>{value}</Text></Pressable>)}
        </View>
        {filters.map((filter) => (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected.includes(filter) }}
            onPress={() => toggle(filter)}
            key={filter}
            style={styles.filter}
          >
            <Text style={styles.cardTitle}>{filter}</Text>
            <Ionicons
              name={
                selected.includes(filter)
                  ? "checkmark-circle"
                  : "add-circle-outline"
              }
              size={22}
              color={selected.includes(filter) ? colors.mint : colors.muted}
            />
          </Pressable>
        ))}
        <View style={{ flexDirection: "row", gap: 10, marginVertical: 12 }}>
          <Button onPress={() => set({ nightFilters: { distance, budget, window, types: selected, food: selected.includes("Food"), liveMusic: selected.includes("Live music"), dressedUp: selected.includes("Dressed-up") }, screen: "discover" })}>Apply filters</Button>
          <Button kind="secondary" onPress={() => { setSelected([]); setDistance("Anywhere in NCR"); setBudget("Any budget"); setWindow("21–01"); set({ nightFilters: { distance: "Anywhere in NCR", budget: "Any budget", window: "21–01", types: [], food: false, liveMusic: false, dressedUp: false } }); }}>Clear</Button>
        </View>
        <Text style={[styles.small, { color: colors.pink }]}>Current: {distance} · {budget} · {window}{selected.length ? ` · ${selected.join(" · ")}` : ""}</Text>
        <Text style={styles.small}>
          Opening hours are checked live when a venue is opened. Distance stays approximate unless you enable location access.
        </Text>
        <Text style={styles.sectionTitle}>
          {loading ? "Finding places…" : `${results.length} places`}
        </Text>
        {loadError && (
          <Text accessibilityRole="alert" style={styles.small}>
            We could not refresh venues right now. Check your connection and try again.
          </Text>
        )}
        {results.map((venue, index) => (
          <Pressable
            key={`${venue.name}-${index}`}
            onPress={() =>
              set({
                screen: "feature",
                featureMode: "venue",
                selectedVenueName: venue.name,
              })
            }
            style={styles.venue}
          >
            <View
              style={[styles.venueArt, { backgroundColor: venue.color + "28" }]}
            >
              <Ionicons name="location-outline" size={27} color={venue.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{venue.name}</Text>
              <Text style={styles.small}>
                {venue.type} · {venue.area}
              </Text>
              <Text style={[styles.small, { color: venue.color }]}>
                {venuePreview(venue)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Pressable>
        ))}
        {!results.length && (
          <Text style={styles.body}>
            No places match those choices. Try a nearby area or remove a filter.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
function Plans() {
  const { set, plan } = useApp();
  return (
    <SafeAreaView testID="reference-screen-29.07" style={styles.safe}>
      <Header label="Plans" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>YOUR NIGHT</Text>
        <Text style={styles.h2}>
            {plan.exists ? plan.style : "A plan with a little movement"}
        </Text>
        {plan.exists ? (
          <View style={styles.planCard}>
            <View style={styles.planTop}>
              <Text style={styles.cardTitle}>
                {plan.locked ? "Plan locked" : "Plan draft"}
              </Text>
              <Text style={styles.tag}>{plan.locked ? "LOCKED" : "DRAFT"}</Text>
            </View>
            {plan.stops.map((stop, i) => (
              <View style={styles.stop} key={`${i}-${stop}`}>
                <View style={styles.stopDot}>
                  <Text style={styles.stopNo}>{i + 1}</Text>
                </View>
                <Text style={styles.cardTitle}>{stop}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.surface}>
            <Text style={styles.cardTitle}>No plan yet</Text>
            <Text style={styles.small}>
              Build a plan from your current vibe and place preferences. You can
              review it before locking.
            </Text>
          </View>
        )}
        <Button
          onPress={() => set({ screen: "feature", featureMode: "activePlan" })}
        >
          {plan.exists ? "Manage plan" : "Build a plan"}
        </Button>
        <Text style={styles.sectionTitle}>Past plans</Text>
        <View style={styles.surface}>
          <Text style={styles.small}>
            No completed plans have been saved yet.
          </Text>
        </View>
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
function Rooms() {
  const { set, authUser } = useApp();
  const [section, setSection] = useState<"your_mix" | "vibe_nights">("your_mix");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ your_mix: RoomRecord[]; vibe_nights: RoomRecord[] }>({ your_mix: [], vibe_nights: [] });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [timeWindow, setTimeWindow] = useState("ANY TIME");
  const [distance, setDistance] = useState("ANYWHERE");
  const [chemistryMin, setChemistryMin] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    getService().getRoomDiscovery({ section, q: query || undefined, time_window: timeWindow === "ANY TIME" ? undefined : timeWindow, distance: distance === "ANYWHERE" ? undefined : distance, chemistry_min: chemistryMin || undefined, limit: 20 }).then((next) => {
      if (alive) setResult({ your_mix: next.your_mix ?? [], vibe_nights: next.vibe_nights ?? [] });
    }).catch(() => { if (alive) setResult({ your_mix: [], vibe_nights: [] }); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [section, query, timeWindow, distance, chemistryMin]);
  useEffect(() => { setSelectedIndex(0); }, [section, query]);
  const rooms = (section === "your_mix" ? result.your_mix : result.vibe_nights).filter((room) => {
    if (!query.trim()) return true;
    const text = `${room.title} ${(room.selected_stops ?? []).map((stop) => stop.name).join(" ")}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });
  const askToJoin = async (room: RoomRecord) => {
    try {
      await getService().requestToJoin(room.id, authUser?.id ?? "demo-user");
      setNotice("ASKED · WAITING — the host will see your request.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not ask to join this night.");
    }
  };
  return (
    <SafeAreaView testID={loading || rooms.length === 0 ? "reference-screen-13.01" : rooms.length === 1 ? "reference-screen-13.03" : selectedIndex === 0 ? "reference-screen-13.04" : "reference-screen-13.05"} style={styles.safe}>
      <Header label="NIGHTS" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>FIND NIGHTS</Text>
        <Text style={styles.h1}>NIGHTS</Text>
        <View style={styles.nightSectionTabs}>
          {([["your_mix", "FOR YOU"], ["vibe_nights", "TUNE"] ] as const).map(([key, label]) => <Pressable key={key} onPress={() => setSection(key)} style={[styles.nightSectionTab, section === key && styles.nightSectionTabActive]}><Text style={[styles.navText, section === key && { color: colors.pink }]}>{label}</Text></Pressable>)}
        </View>
        <Pressable accessibilityRole="button" onPress={() => set({ screen: "search" })} style={styles.tuneNightsButton}><Ionicons name="options-outline" size={17} color={colors.cyan} /><Text style={styles.tuneNightsText}>TUNE THE NIGHTS</Text></Pressable>
        <View style={styles.input}><Ionicons name="search" size={18} color={colors.muted} /><TextInput value={query} onChangeText={setQuery} placeholder="A venue, a vibe, a name…" placeholderTextColor={colors.muted} style={styles.nightSearchInput} /></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRail}>
          {["ANY TIME", "TONIGHT", "LATE NIGHT"].map((value) => <Pressable key={value} onPress={() => setTimeWindow(value)} style={[styles.filterChip, timeWindow === value && styles.filterChipActive]}><Text style={[styles.filterChipText, timeWindow === value && styles.filterChipTextActive]}>{value}</Text></Pressable>)}
          {["ANYWHERE", "NEARBY"].map((value) => <Pressable key={value} onPress={() => setDistance(value)} style={[styles.filterChip, distance === value && styles.filterChipActive]}><Text style={[styles.filterChipText, distance === value && styles.filterChipTextActive]}>{value}</Text></Pressable>)}
          {[0, 70, 85].map((value) => <Pressable key={value} onPress={() => setChemistryMin(value)} style={[styles.filterChip, chemistryMin === value && styles.filterChipActive]}><Text style={[styles.filterChipText, chemistryMin === value && styles.filterChipTextActive]}>{value ? `${value}%+ CHEMISTRY` : "ANY CHEMISTRY"}</Text></Pressable>)}
        </ScrollView>
        {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
        {loading ? <View style={styles.roomCard}><Text style={styles.small}>Finding nights that fit your vibe…</Text></View> : rooms.length ? <>
          <View style={styles.coverflowHeader}><Text style={styles.monoLight}>{selectedIndex + 1} / {rooms.length}</Text><Text style={styles.small}>CHEMISTRY RANKED</Text></View>
          <View style={styles.nightDiscoveryCard} key={rooms[selectedIndex].id}>
            <View style={[styles.nightCover, { backgroundColor: rooms[selectedIndex].vibe_compatibility && rooms[selectedIndex].vibe_compatibility >= 80 ? "#9D225E" : "#1C4D72" }]}><Text style={styles.nightCoverText}>{rooms[selectedIndex].title.toUpperCase()}</Text></View>
            <Text style={styles.cardTitle}>{rooms[selectedIndex].title}</Text>
            <Text style={styles.small}>{rooms[selectedIndex].members?.length ?? 0} people · {rooms[selectedIndex].stop_count ?? rooms[selectedIndex].selected_stops?.length ?? 0} stops{rooms[selectedIndex].vibe_compatibility != null ? ` · ${Math.round(rooms[selectedIndex].vibe_compatibility)}% chemistry` : ""}</Text>
            <Text style={styles.small}>{(rooms[selectedIndex].selected_stops ?? []).slice(0, 3).map((stop) => stop.name).join("  ›  ") || "Stops will appear here"}</Text>
            <View style={styles.nightPager}><Pressable accessibilityLabel="Previous night" disabled={selectedIndex === 0} onPress={() => setSelectedIndex((index) => Math.max(0, index - 1))} style={styles.pagerButton}><Ionicons name="chevron-back" size={20} color={colors.text} /></Pressable><Button onPress={() => void askToJoin(rooms[selectedIndex])}>ASK TO JOIN</Button><Pressable accessibilityLabel="Next night" disabled={selectedIndex === rooms.length - 1} onPress={() => setSelectedIndex((index) => Math.min(rooms.length - 1, index + 1))} style={styles.pagerButton}><Ionicons name="chevron-forward" size={20} color={colors.text} /></Pressable></View>
          </View>
        </> : <View testID="reference-screen-31.03" style={styles.empty}><Text style={styles.cardTitle}>Nothing matches yet</Text><Text style={styles.small}>Try another search or come back after more nights are locked.</Text><Button kind="secondary" onPress={() => set({ screen: "shuffl" })}>BUILD ONE</Button></View>}
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
function ProfileHome() {
  const {
    set,
    scores,
    assessment,
    userName,
    userPronouns,
    userBio,
    avatarUri,
    preferences,
    activeMusic,
  } = useApp();
  const todayName = vibeName(
    scores,
    latencyFirmness(assessment),
    assessment.chosenTop,
  );
  const chosen = Object.entries(preferences.readings)
    .filter(([, reading]) => (reading?.score ?? 0) >= 80)
    .slice(0, 3)
    .map(([factor]) => factor);
  const initials = (userName || "You")
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const openEdit = () => set({ screen: "profile", postVibeProfile: true });
  useEffect(() => {
    let active = true;
    getService().getProfile().then((profile) => {
      if (!active) return;
      set({ userName: profile.name, userPronouns: profile.pronouns ?? "", userBio: profile.bio ?? "" });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [set]);
  return (
    <SafeAreaView testID="reference-screen-29.01" style={styles.safe}>
      <Header label="You" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={artworkStyles.profileHomeHero}>
          <Image
            source={profileHeaderArtwork}
            style={artworkStyles.profileHomeImage}
          />
          <View style={artworkStyles.profileHomeShade} />
          <View style={artworkStyles.profileHomeTop}>
            <Text style={artworkStyles.profileHeroEyebrow}>YOUR SHFFL</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              onPress={openEdit}
              style={artworkStyles.profileEdit}
            >
              <Ionicons name="create-outline" size={17} color={colors.text} />
              <Text style={artworkStyles.profileEditText}>EDIT</Text>
            </Pressable>
          </View>
          <View style={artworkStyles.profileHomeAvatar}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={artworkStyles.profileHomeAvatarImage}
              />
            ) : (
              <Text style={artworkStyles.profileAvatarInitials}>
                {initials}
              </Text>
            )}
          </View>
          <Text style={artworkStyles.profileHomeName}>
            {userName || "Your profile"}
          </Text>
          <Text style={artworkStyles.profileHomeMeta}>
            Delhi NCR{userPronouns ? ` · ${userPronouns}` : ""}
          </Text>
          {userBio ? (
            <Text style={artworkStyles.profileHomeBio}>{userBio}</Text>
          ) : null}
        </View>
        <View style={artworkStyles.profileStats}>
          <View>
            <Text style={artworkStyles.profileStatValue}>{chosen.length}</Text>
            <Text style={artworkStyles.profileStatLabel}>SIGNALS</Text>
          </View>
          <View>
            <Text style={artworkStyles.profileStatValue}>1</Text>
            <Text style={artworkStyles.profileStatLabel}>NIGHT SHAPED</Text>
          </View>
          <View>
            <Text style={artworkStyles.profileStatValue}>ON</Text>
            <Text style={artworkStyles.profileStatLabel}>DISCOVERABLE</Text>
          </View>
        </View>
        <View testID={chosen.length ? "reference-screen-29.03" : "reference-screen-29.02"} style={artworkStyles.profileSignalCard}>
          <View style={artworkStyles.profileSectionHeading}>
            <View>
              <Text style={styles.kicker}>YOUR VIBE</Text>
              <Text style={styles.cardTitle}>{todayName}</Text>
            </View>
            <Ionicons name="sparkles" size={23} color={colors.pink} />
          </View>
          <Text style={styles.small}>
            A room that meets your energy without making you explain it.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open music picker"
          onPress={() => set({ screen: "feature", featureMode: "music" })}
          style={styles.menu}
        >
          <View style={artworkStyles.profileMenuIcon}>
            <Ionicons name="musical-notes-outline" size={18} color={colors.pink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{activeMusic || "Add your room soundtrack"}</Text>
            <Text style={styles.small}>These tunes are catered to your vibe today.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
        <View style={artworkStyles.profileHomeSection}>
          <Text style={styles.kicker}>YOUR SPACE</Text>
          {[
            "Vibe history",
            "Past plans",
            "Friends",
            "Stories",
            "Pinboard",
            "Privacy & safety",
            "Settings",
            "Support",
          ].map((x, i) => (
            <Pressable
              testID={i === 1 ? "reference-screen-29.06" : i === 0 ? "reference-screen-29.07" : undefined}
              style={styles.menu}
              key={x}
              onPress={() => {
                if (i === 0) set({ screen: "feature", featureMode: "history" });
                else if (i === 1) set({ screen: "plans" });
                else if (i === 2) set({ screen: "rooms" });
                else if (i === 3) set({ screen: "feature", featureMode: "stories" });
                else if (i === 4) set({ screen: "feature", featureMode: "pinboard" });
                else if (i === 5)
                  set({ screen: "feature", featureMode: "privacy" });
                else if (i === 6)
                  set({ screen: "feature", featureMode: "settings" });
                else set({ screen: "feature", featureMode: "support" });
              }}
            >
              <View style={artworkStyles.profileMenuIcon}>
                <Ionicons
                  name={
                    (
                      [
                        "time-outline",
                        "map-outline",
                        "people-outline",
                        "play-circle-outline",
                        "bookmark-outline",
                        "shield-checkmark-outline",
                        "settings-outline",
                        "help-circle-outline",
                      ] as const
                    )[i]
                  }
                  size={18}
                  color={colors.pink}
                />
              </View>
              <Text style={styles.cardTitle}>{x}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          ))}
        </View>
        <Button kind="ghost" onPress={() => { void getService().logout().finally(() => useApp.getState().reset()); }}>Sign out</Button>
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
function Control() {
  const { set, reset } = useApp();
  return (
    <SafeAreaView style={styles.safe}>
      <Header
        label="Demo Control Centre"
        onBack={() => set({ screen: "discover" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle}>Feed state</Text>
        <Button onPress={() => set({ locked: false, screen: "discover" })}>
          Switch to unlocked feed
        </Button>
        <Button
          kind="secondary"
          onPress={() => set({ locked: true, screen: "discover" })}
        >
          Switch to locked feed
        </Button>
        <Text style={styles.sectionTitle}>Journey shortcuts</Text>
        <Button
          kind="secondary"
          onPress={() =>
            set({
              screen: "assessment",
              assessmentIndex: 0,
              scores: {},
              actions: {},
              assessment: createAssessment(),
            })
          }
        >
          Simulate assessment
        </Button>
        <Button kind="secondary" onPress={() => set({ screen: "rooms" })}>
          Simulate room state
        </Button>
        <Button kind="secondary" onPress={() => set({ screen: "plans" })}>
          Simulate active plan
        </Button>
        <Text style={styles.sectionTitle}>Danger zone</Text>
        <Button kind="ghost" onPress={reset}>
          Reset all demo data
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
function AssessmentStrict() {
  const { set, assessment, heldTap } = useApp();
  const card = currentCard(assessment);
  const cardX = useRef(new Animated.Value(0)).current;
  const cardY = useRef(new Animated.Value(0)).current;
  const transitionBusy = useRef(false);
  const [swipeLabel, setSwipeLabel] = useState("");
  const progressFloor = useRef(8);
  const calculatedProgress = Math.min(
    100,
    Math.max(
      8,
      (assessment.cursor / Math.max(1, assessment.queue.length)) * 100,
    ),
  );
  progressFloor.current = Math.max(progressFloor.current, calculatedProgress);
  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (event, gesture) =>
        (event.nativeEvent.touches?.length ?? 0) <= 1 && Math.max(Math.abs(gesture.dx), Math.abs(gesture.dy)) > 14,
      onPanResponderMove: (_event, gesture) => {
        if (!transitionBusy.current) {
          cardX.setValue(gesture.dx);
          cardY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_event, gesture) => {
        const passedThreshold = Math.abs(gesture.dx) > 450 * 0.28 || Math.abs(gesture.dy) > 1194 * 0.22 || Math.max(Math.abs(gesture.vx), Math.abs(gesture.vy)) > 0.8;
        if (!passedThreshold) {
          Animated.parallel([
            Animated.spring(cardX, { toValue: 0, useNativeDriver: true }),
            Animated.spring(cardY, { toValue: 0, useNativeDriver: true }),
          ]).start();
          return;
        }
        if (transitionBusy.current) return;
        transitionBusy.current = true;
        const action: Action =
          Math.abs(gesture.dy) > Math.abs(gesture.dx)
            ? gesture.dy < 0
              ? "LOVE"
              : "HARD_PASS"
            : gesture.dx > 0
              ? "UP"
              : "DOWN";
        const label =
          action === "UP"
            ? "SOUNDS RIGHT"
            : action === "DOWN"
              ? "NOT ME"
              : action === "LOVE"
                ? "THAT'S ME"
                : "NO WAY";
        setSwipeLabel(label);
        const targetX =
          Math.abs(gesture.dx) > Math.abs(gesture.dy)
            ? gesture.dx > 0
              ? 500
              : -500
            : 0;
        const targetY = targetX === 0 ? (gesture.dy > 0 ? 500 : -500) : 0;
        Animated.parallel([
          Animated.timing(cardX, {
            toValue: targetX,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(cardY, {
            toValue: targetY,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished) {
            commitAssessment(answerCard(useApp.getState().assessment, action));
          }
          // Always release the gesture lock. The render effect may not run when
          // the assessment engine returns an equivalent state (for example at
          // a required-answer boundary), so relying on a changed card id can
          // leave the whole assessment screen permanently unresponsive.
          transitionBusy.current = false;
          cardX.setValue(0);
          cardY.setValue(0);
          setSwipeLabel("");
        });
      },
      onPanResponderTerminate: () => {
        transitionBusy.current = false;
        cardX.setValue(0);
        cardY.setValue(0);
        setSwipeLabel("");
      },
    }),
  ).current;
  useEffect(() => {
    if (!card || assessment.paused) return;
    const currentSource = vibeCardArtwork[card.id];
    const nextCard = assessment.queue[assessment.cursor + 1];
    const nextSource = nextCard ? vibeCardArtwork[nextCard.id] : undefined;
    [currentSource, nextSource].forEach((source) => {
      if (!source) return;
      // Expo web does not expose React Native's resolveAssetSource helper.
      // Prefetch is an optimization only, so skip it when the platform
      // adapter cannot resolve a bundled asset instead of crashing the game.
      const resolver = (Image as typeof Image & {
        resolveAssetSource?: (asset: unknown) => { uri?: string } | null;
      }).resolveAssetSource;
      const uri = typeof resolver === "function" ? resolver(source)?.uri : null;
      if (uri && typeof Image.prefetch === "function") void Image.prefetch(uri).catch(() => undefined);
    });
    const current = useApp.getState().assessment;
    const started = beginExposure(current);
    if (started !== current) useApp.getState().set({ assessment: started });
  }, [card, assessment.paused]);
  useEffect(() => {
    if (!assessment.awayPrompt) return;
    const timer = setTimeout(() => {
      const latest = useApp.getState().assessment;
      if (latest.awayPrompt)
        useApp
          .getState()
          .set({ assessment: resolveAway(latest, "unanswered") });
    }, 5000);
    return () => clearTimeout(timer);
  }, [assessment.awayPrompt]);
  useEffect(() => {
    transitionBusy.current = false;
  }, [
    card?.id,
    assessment.awayPrompt,
    assessment.paused,
    assessment.forcedChoice,
  ]);
  if (assessment.awayPrompt)
    return (
      <SafeAreaView style={styles.safe}>
        <Header label="Daily vibe" />
        <View style={styles.content}>
          <Text style={styles.kicker}>CHECKING IN</Text>
          <Text style={styles.h2}>Are you there?</Text>
          <Text style={styles.body}>
            The deck is paused until you choose what to do.
          </Text>
          <Button
            onPress={() =>
              set({ assessment: resolveAway(assessment, "present") })
            }
          >
            Yes
          </Button>
          <Button
            kind="secondary"
            onPress={() => set({ assessment: resolveAway(assessment, "away") })}
          >
            No, I was away
          </Button>
        </View>
      </SafeAreaView>
    );
  if (assessment.paused)
    return (
      <SafeAreaView
        style={styles.safe}
        onTouchEnd={() =>
          set({ assessment: resumeAssessment(useApp.getState().assessment) })
        }
      >
        <Header label="Daily vibe" />
        <View style={styles.content}>
          <Text style={styles.kicker}>QUIZ PAUSED</Text>
          <Text style={styles.h2}>Ready when you are</Text>
          <Text style={styles.body}>
            Your place in the deck is saved. Tap anywhere to continue.
          </Text>
          <Button
            onPress={() => set({ assessment: resumeAssessment(assessment) })}
          >
            Resume
          </Button>
        </View>
      </SafeAreaView>
    );
  if (assessment.forcedChoice)
    return (
      <SafeAreaView style={styles.safe}>
        <Header label="One last choice" />
        <View style={styles.content}>
          <Text style={styles.kicker}>LAST ONE</Text>
          <Text style={styles.h2}>
            If you could only keep one for tonight, which is the night?
          </Text>
          {assessment.forcedChoice.map((factor) => (
            <Pressable
              key={factor}
              style={styles.menu}
              onPress={() =>
                set({ assessment: answerForcedChoice(assessment, factor) })
              }
            >
              <Text style={styles.cardTitle}>{factor}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.mint} />
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    );
  if (!card) return <Reveal />;
  const copy = factorCopy[card.factor];
  const answer = (action: Action) => {
    if (transitionBusy.current) return;
    const current = useApp.getState().assessment;
    const nextAssessment = answerCard(current, action);
    transitionBusy.current = true;
    commitAssessment(nextAssessment);
    transitionBusy.current = false;
  };
  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ alignItems: "center", paddingTop: 40, paddingBottom: 12 }}>
        <Text style={styles.canonicalLogo}>SH<Text style={styles.canonicalLogoColon}>:</Text>FFL</Text>
        <Text style={[styles.monoLight, { marginTop: 10 }]}>A NEW DAY · YOUR VIBE RESET AT 01:30</Text>
      </View>
      {heldTap ? <View style={{ marginHorizontal: 22, marginBottom: 18, padding: 18, borderWidth: 1, borderColor: colors.pink, borderRadius: 22, backgroundColor: "#32122A" }}><Text style={styles.body}><Text style={{ color: colors.pink, fontWeight: "800" }}>{heldTap.personName} invited you to a night.</Text> One swipe and it opens.</Text></View> : null}
      <ScrollView contentContainerStyle={styles.assessment}>
        <View style={styles.swipeDeck}>
          {[1, 2].map((offset) => {
            const stackCard = assessment.queue[assessment.cursor + offset];
            return stackCard ? <View key={stackCard.id} pointerEvents="none" style={[styles.swipeStackCard, offset === 1 ? styles.swipeStackNear : styles.swipeStackFar, { transform: [{ rotate: offset === 1 ? "2deg" : "-3deg" }] }]}><Image source={vibeCardArtwork[stackCard.id]} style={styles.swipeStackImage} /></View> : null;
          })}
          <Animated.View
            {...swipeResponder.panHandlers}
            style={[
              artworkStyles.swipeGesture,
              styles.swipeTopCard,
              {
                transform: [
                  { translateX: cardX },
                  { translateY: cardY },
                  { rotate: cardX.interpolate({ inputRange: [-450, 0, 450], outputRange: ["-8deg", "0deg", "8deg"] }) },
                  { scale: cardX.interpolate({ inputRange: [-500, 0, 500], outputRange: [0.85, 1, 0.85] }) },
                ],
                opacity: cardX.interpolate({ inputRange: [-500, 0, 500], outputRange: [0.45, 1, 0.45] }),
              },
            ]}
          >
            <VibeCardArtwork source={vibeCardArtwork[card.id]} label={copy.title} counter={`${assessment.cursor + 1} OF 12`} blurRadius={swipeLabel ? 6 : 0} />
            {swipeLabel ? <View pointerEvents="none" style={artworkStyles.swipeFeedback}><Text style={artworkStyles.swipeFeedbackText}>{swipeLabel}</Text></View> : null}
          </Animated.View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: -8, marginBottom: 10 }}>
          <Text style={[styles.monoLight, { color: colors.muted }]}>← NOT ME</Text>
          <Text style={[styles.monoLight, { color: colors.gold }]}>↑ THAT'S ME</Text>
          <Text style={[styles.monoLight, { color: colors.green }]}>SOUNDS RIGHT →</Text>
        </View>
        <Text style={[styles.monoLight, { textAlign: "center", marginTop: 14, color: colors.muted }]}>↓ NO WAY</Text>
        <Text style={[styles.body, { textAlign: "center", color: colors.muted, marginTop: 72 }]}>{assessment.cursor ? "Twelve cards. About twenty seconds." : "Your vibe is how the app finds people for you, and it only lasts a day. Twelve cards, about twenty seconds."}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
function AppContent() {
  assertReleaseScope();
const [fontsLoaded, fontError] = useFonts({
  BebasNeue: BebasNeue_400Regular,
  Archivo800: Archivo_800ExtraBold,
  Archivo900: Archivo_900Black,
  InstrumentSans: InstrumentSans_400Regular,
  InstrumentSans600: InstrumentSans_600SemiBold,
  InstrumentSans700: InstrumentSans_700Bold,
  PlexMono: IBMPlexMono_400Regular,
  PlexMono500: IBMPlexMono_500Medium,
});
  const [opening, setOpening] = useState(process.env.EXPO_PUBLIC_AUDIT_MODE !== "1");
  const screen = useApp((s) => s.screen);
  const lastVibeName = useApp((s) => s.lastVibeName);
  const lastVibeDate = useApp((s) => s.lastVibeDate);
  const featureMode = useApp((s) => s.featureMode);
  const hydrated = useApp((s) => s.hydrated);
  const authHydrating = useApp((s) => s.authHydrating);
  const isAuthenticated = useApp((s) => s.isAuthenticated);
  const auditReferenceId = auditReferenceFromUrl();
  const auditFixture = auditReferenceId ? fixtureForReference(auditReferenceId) : undefined;
  useEffect(() => {
    const timer = setTimeout(() => setOpening(false), 1650);
    void hydrateDemoState();
    void getService().getLatestSkeleton().then((latest) => {
      if (!latest) return;
      useApp.getState().set({
        skeleton: {
          stops: latest.stops,
          energy: latest.energy,
          crowd: latest.crowd,
          tags: latest.tags,
          stopDurations: latest.stop_durations,
          updatedAt: latest.created_at,
        },
      });
    }).catch(() => undefined);
    void getService().getReferenceData().then((referenceData) => {
      // The API is the source of truth for copy and thresholds. Demo mode may
      // intentionally return an empty payload, so do not replace a populated
      // payload with that fallback during a later refresh.
      if (referenceData.sources.length > 0) {
        useApp.getState().set({ referenceData });
      }
    }).catch(() => undefined);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    let mounted = true;
    const openHeldTap = (raw: string | null | undefined) => {
      const heldTap = parseHeldTap(raw);
      if (!heldTap || !mounted) return;
      const current = useApp.getState();
      current.set({ heldTap });
      if (current.onboardingComplete && current.lastVibeDate !== localDateKey()) {
        current.set({ screen: "assessment", locked: true, assessmentIndex: 0, assessment: createAssessment(), scores: {}, actions: {} });
      }
    };
    void Linking.getInitialURL().then(openHeldTap).catch(() => undefined);
    const subscription = Linking.addEventListener("url", ({ url }) => openHeldTap(url));
    void getService().getAssessmentStatus().then((status) => {
      const current = useApp.getState();
      current.set({ runningNight: status.running_night });
      if (!mounted || !current.onboardingComplete || status.vibe_available || status.running_night) return;
      if (current.lastVibeDate !== localDateKey()) {
        current.set({ locked: true, heldTap: null, screen: "assessment", assessmentIndex: 0, assessment: createAssessment(), scores: {}, actions: {} });
      }
    }).catch(() => undefined);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!hydrated || !isAuthenticated) return;
    let mounted = true;
    const syncDailyWindow = async () => {
      try {
        const status = await getService().getAssessmentStatus();
        if (!mounted) return;
        const current = useApp.getState();
        current.set({ runningNight: status.running_night });
        // The server owns the reset decision. A client clock is only used for
        // the visual 01:29 warning; it must never keep yesterday's vibe open.
        if (!status.vibe_available && !status.running_night && current.screen !== "assessment" && current.screen !== "welcome" && current.screen !== "login") {
          current.set({ locked: true, screen: "assessment", assessmentIndex: 0, assessment: createAssessment(), scores: {}, actions: {} });
        }
      } catch {
        // Keep the current surface usable during a transient network outage.
      }
    };
    void syncDailyWindow();
    const timer = setInterval(() => void syncDailyWindow(), 30_000);
    return () => { mounted = false; clearInterval(timer); };
  }, [hydrated, isAuthenticated]);
  useEffect(() => {
    // A known audit query is itself the explicit opt-in. Do not rely on a
    // build-time env flag here: static web exports can inline that flag as
    // undefined, which leaves persisted state on the wrong reference screen.
    if (!auditReferenceId || !hydrated) return;
    const fixture = auditFixture;
    if (!fixture) return;
    useApp.getState().set({
      ...fixture,
      ...(fixture.screen === "assessment" ? { assessment: createAssessment(), assessmentIndex: 0, scores: {}, actions: {}, locked: false } : {}),
      auditReferenceId,
      hydrated: true,
      authHydrating: false,
      isAuthenticated: true,
    });
  }, [auditReferenceId, hydrated]);
  // Never gate the whole app forever on an optional font asset. Release builds
  // and offline installs can delay or fail font hydration; after the branded
  // opening window, React Native's system fallback keeps the product usable.
  if (!fontsLoaded && !fontError && opening) return <OpeningAnimation />;
  if (opening) return <OpeningAnimation />;
  if (!hydrated || authHydrating)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.hero, { alignItems: "center" }]}>
          <Brand />
          <Text style={styles.kicker}>YOUR NIGHT, YOUR WAY</Text>
        </View>
      </SafeAreaView>
    );
  if (/^(14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30|31)\./.test(auditReferenceId)) return <FeatureScreen mode="flowStates" />;
  const routedScreen = auditFixture?.screen ?? screen;
  if (routedScreen === "welcome") return <Welcome />;
  if (routedScreen === "intro") return <Intro />;
  if (routedScreen === "login") return <Login />;
  if (routedScreen === "profile") return <Profile />;
  if (routedScreen === "preferenceOffer") return <PreferenceOffer />;
  if (routedScreen === "preferenceIntro") return <PreferenceOffer />;
  if (routedScreen === "preferences") return <Preferences />;
  if (routedScreen === "instructions") return <Instructions />;
  if (routedScreen === "dailyCheckin") return <DailyCheckin />;
  if (routedScreen === "assessment") return <AssessmentStrict />;
  if (screen === "reveal") return <Reveal />;
  if (screen === "discover") return <HomeDashboard />;
  if (screen === "vibe") return <VibeScreen />;
  if (screen === "people") return <PeopleScreen />;
  if (screen === "peopleSearch") return <PeopleSearch />;
  // The retired play menu is kept as a persisted-state migration target only;
  // any old state now lands in the canonical SHFFL flow.
  if (screen === "playMenu") return <ShufflScreen />;
  if (screen === "shuffl") return <ShufflScreen />;
  if (screen === "search")
    return (
      <View style={styles.safe}>
        <Search />
        <Nav />
      </View>
    );
  if (screen === "plans") return <Plans />;
  if (screen === "rooms") return hasCurrentVibe(lastVibeName, lastVibeDate) ? <Rooms /> : <AssessmentStrict />;
  if (screen === "profileHome") return <ProfileHome />;
  if (screen === "feature") return <FeatureScreen mode={featureMode} />;
  return <Control />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    height: 76,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLabel: {
    color: colors.muted,
    fontSize: 13,
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  brandWordmark: { width: 122, height: 30 },
  openingScreen: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#050507" },
  openingAnimation: { width: "100%", maxWidth: 760, height: 340 },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: { flex: 1, padding: 24, justifyContent: "center" },
  preferenceOffer: { flex: 1, padding: 24, justifyContent: "space-between" },
  preferenceHeaderRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  preferenceSliderCard: {
    backgroundColor: "transparent",
    marginBottom: 18,
  },
  preferenceSliderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  preferenceSliderTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  preferenceSliderSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3, marginBottom: 12 },
  preferenceSlider: { height: 42, justifyContent: "center", position: "relative" },
  preferenceSliderLabels: { position: "absolute", left: 0, right: 0, bottom: -14, flexDirection: "row", justifyContent: "space-between" },
  preferenceSliderEnd: { color: colors.muted, fontSize: 9, lineHeight: 12, fontWeight: "800", letterSpacing: 0.6 },
  preferenceSliderTrack: { position: "absolute", left: 0, right: 0, height: 4, borderRadius: 4, backgroundColor: colors.line },
  preferenceSliderFill: { position: "absolute", left: 0, height: 4, borderRadius: 4, backgroundColor: colors.pink },
  preferenceSliderThumb: { position: "absolute", top: 5, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.text, borderWidth: 2, borderColor: colors.pink },
  preferenceSliderNote: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 14 },
  otpBoxes: { width: "100%", flexDirection: "row", justifyContent: "space-between", marginTop: 28, marginBottom: 10 },
  otpBox: { width: 48, height: 62, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.surface, color: colors.text, fontFamily: typography.display, fontSize: 30, textAlign: "center" },
  preferencesExactScreen: { flex: 1, backgroundColor: "#130A1B" },
  preferencesExactContent: { paddingHorizontal: 58, paddingTop: 132, paddingBottom: 170 },
  preferencesExactTitle: { color: colors.text, fontFamily: typography.display, fontSize: 46, lineHeight: 48, letterSpacing: 0.4 },
  preferencesExactDivider: { height: 1, backgroundColor: "rgba(255,255,255,0.16)", marginTop: 42, marginBottom: 24 },
  preferencesExactRows: { gap: 0 },
  preferencesExactRow: { minHeight: 168, flexDirection: "row", alignItems: "center", gap: 28, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.12)" },
  preferencesExactIcon: { width: 112, height: 112, borderRadius: 25, borderWidth: 2, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.035)", alignItems: "center", justifyContent: "center" },
  preferencesExactIconText: { fontSize: 46, lineHeight: 54, fontWeight: "800", textAlign: "center" },
  preferencesExactControl: { flex: 1, minWidth: 0 },
  preferencesExactLabelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  preferencesExactLabel: { color: colors.text, fontFamily: typography.monoMedium, fontSize: 11, letterSpacing: 1.2 },
  preferencesExactValue: { color: colors.muted, fontFamily: typography.mono, fontSize: 11, letterSpacing: 1.2 },
  preferencesExactFinish: { position: "absolute", left: 58, right: 58, bottom: 34, height: 86, borderRadius: 44, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  preferencesExactFinishText: { color: colors.bg, fontFamily: typography.display, fontSize: 31, letterSpacing: 0.8 },
  preferenceSenseBlock: { marginTop: 24, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line },
  preferenceSenseTitle: { color: colors.text, fontSize: 16, lineHeight: 20, fontWeight: "900", marginBottom: 4 },
  preferenceSenseRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  preferenceSenseOption: { flex: 1, minHeight: 42, paddingHorizontal: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  preferenceSenseSelected: { borderColor: colors.pink, backgroundColor: "#25121C" },
  preferenceSenseText: { color: colors.text, fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  revealMinimal: { flex: 1, padding: 20, justifyContent: "space-between" },
  revealMinimalCopy: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  revealTitle: { color: colors.text, fontFamily: "BebasNeue", fontSize: 62, lineHeight: 56, letterSpacing: 1.5, textTransform: "uppercase", textAlign: "center", marginVertical: 20 },
  revealSentence: { color: colors.text, fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 320 },
  revealRings: { width: 190, height: 190, borderRadius: 95, borderWidth: 2, alignItems: "center", justifyContent: "center", marginVertical: 28 },
  revealRingInner: { width: 132, height: 132, borderRadius: 66, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  revealRingCore: { width: 46, height: 46, borderRadius: 23, opacity: 0.7 },
  revealChangeHint: { color: colors.muted, fontSize: 11, textAlign: "center", marginTop: 120 },
  welcomeScreen: { flex: 1, padding: 20 },
  welcomeTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  welcomeStamp: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  welcomeHeroWrap: {
    height: 390,
    marginTop: 12,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  welcomeCopy: { flex: 1, justifyContent: "flex-end", paddingTop: 20 },
  canonicalWelcome: { flex: 1, paddingHorizontal: 24, paddingTop: 10, paddingBottom: 24, justifyContent: "flex-end" },
  canonicalWelcomeArt: { position: "absolute", top: 0, left: 0, right: 0, height: "30%", opacity: 1 },
  canonicalWelcomeImage: { width: "100%", height: "100%" },
  canonicalWelcomeShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#180717", opacity: 0 },
  canonicalWelcomeLogo: { position: "absolute", top: "43%", left: 0, right: 0, alignItems: "center" },
  canonicalWelcomeLogoNative: { top: "40%" },
  canonicalLogo: { color: colors.text, fontSize: 52, letterSpacing: 4, fontWeight: "300" },
  canonicalLogoWeb: { fontSize: 62, letterSpacing: 4.5 },
  canonicalLogoColon: { color: colors.pink },
  canonicalWelcomeCopy: { position: "absolute", left: 24, right: 24, top: "49%", color: colors.muted, fontSize: 16, lineHeight: 25, textAlign: "center", marginBottom: 0 },
  canonicalWelcomeCopyNative: { top: "55%" },
  canonicalWelcomeStrong: { color: colors.text, fontWeight: "700" },
  canonicalSetupSafe: { flex: 1, backgroundColor: colors.bg },
  canonicalSetupArt: { position: "absolute", top: 0, left: 0, right: 0, height: "30%", opacity: 0.28 },
  canonicalSetupTop: { height: 176, paddingHorizontal: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", zIndex: 1 },
  canonicalSetupBack: { display: "none", color: colors.text, fontSize: 44, lineHeight: 44, fontFamily: typography.body },
  canonicalSetupCount: { color: colors.textMuted, fontFamily: typography.mono, fontSize: 11, letterSpacing: 1.6 },
  canonicalSetupSpacer: { color: colors.textMuted, fontSize: 24, opacity: 0 },
  canonicalSetupContent: { flexGrow: 1, paddingHorizontal: 54, paddingTop: 269, paddingBottom: 26, justifyContent: "space-between" },
  canonicalSetupQuestion: { alignItems: "flex-start", width: "100%" },
  canonicalNameInput: { width: "100%", minHeight: 42, borderWidth: 0, borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderColor: "transparent", borderBottomWidth: 2, borderBottomColor: colors.pink, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 0, backgroundColor: "transparent", outlineStyle: "none", fontFamily: typography.body, fontSize: 26 },
  faceScanStep: { alignItems: "center", width: "100%", paddingTop: 8 },
  faceScanHeadline: { color: colors.text, fontFamily: typography.display, fontSize: 34, lineHeight: 38, textAlign: "center", marginTop: 12 },
  faceScanCopy: { color: colors.muted, fontFamily: typography.body, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 12, marginBottom: 14 },
  faceScanRing: { width: 220, height: 220, borderRadius: 110, borderWidth: 2, borderColor: colors.cyan, alignSelf: "center", alignItems: "center", justifyContent: "center", marginVertical: 24, backgroundColor: "rgba(24,28,48,0.42)" },
  faceScanRingCompact: { width: 150, height: 150, borderRadius: 75, borderWidth: 2, borderColor: colors.cyan, alignItems: "center", justifyContent: "center", marginVertical: 14, backgroundColor: "rgba(24,28,48,0.42)" },
  faceScanLine: { color: colors.cyan, fontSize: 42, lineHeight: 42 },
  heroArt: {
    height: 250,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 10,
  },
  orbit: {
    position: "absolute",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 200,
    transform: [{ rotate: "28deg" }],
  },
  one: { width: 170, height: 170 },
  two: { width: 240, height: 120, borderColor: "#30352A" },
  three: { width: 300, height: 210, borderColor: "#37332B" },
  heroCore: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
  },
  coreText: {
    color: colors.text,
    fontSize: 19,
    textAlign: "center",
    lineHeight: 26,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  kicker: {
    color: colors.mint,
    fontSize: 11,
    letterSpacing: 1.8,
    fontWeight: "700",
    marginBottom: 12,
  },
  h1: {
    color: colors.text,
    fontSize: 42,
    lineHeight: 40,
    fontWeight: "700",
    fontFamily: "BebasNeue",
    textTransform: "uppercase",
    textAlign: "left",
    letterSpacing: 1.2,
    marginBottom: 14,
  },
  h2: {
    color: colors.text,
    fontSize: 29,
    lineHeight: 28,
    fontFamily: "BebasNeue",
    textTransform: "uppercase",
    textAlign: "left",
    letterSpacing: 0.9,
    marginBottom: 12,
  },
  body: { color: colors.muted, fontSize: 16, lineHeight: 25, marginBottom: 22 },
  button: {
    minHeight: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    marginTop: 10,
  },
  buttonText: {
    color: colors.bg,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  secondary: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  ghost: { backgroundColor: "transparent" },
  content: { padding: 20, paddingBottom: 110 },
  nightSectionTabs: { flexDirection: "row", gap: 8, marginVertical: 8 },
  nightSectionTab: { flex: 1, minHeight: 42, paddingHorizontal: 10, paddingVertical: 10, borderRadius: radius.button, borderWidth: 1, borderColor: colors.border, justifyContent: "center" },
  nightSectionTabActive: { borderColor: colors.pink, backgroundColor: "#24101A" },
  nightSearchInput: { flex: 1, color: colors.text, paddingVertical: 0, marginLeft: 8, fontSize: 15 },
  nightDiscoveryCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 14, gap: 9, marginBottom: 14 },
  nightCover: { height: 170, borderRadius: 12, justifyContent: "flex-end", padding: 16, overflow: "hidden" },
  nightCoverText: { color: colors.text, fontFamily: typography.display, fontSize: 30, letterSpacing: 1 },
  tuneNightsButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.cyan, borderRadius: radius.button, paddingHorizontal: 12, paddingVertical: 9 },
  tuneNightsText: { color: colors.cyan, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.2 },
  coverflowHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4 },
  nightPager: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 },
  pagerButton: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  filterRail: { gap: 8, paddingVertical: 2 },
  filterChip: { borderWidth: 1, borderColor: colors.border, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.surface },
  filterChipActive: { borderColor: colors.cyan, backgroundColor: "rgba(36,224,255,.12)" },
  filterChipText: { color: colors.muted, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1 },
  filterChipTextActive: { color: colors.cyan },
  notice: { color: colors.amber, fontSize: 13, lineHeight: 19 },
  empty: { alignItems: "center", gap: 12, paddingVertical: 56, paddingHorizontal: 18 },
  homeContent: { padding: 20, paddingBottom: 125 },
  peopleContent: { padding: 20, paddingBottom: 125, gap: 18 },
  dashboardVibe: { flex: 1, marginHorizontal: 14, justifyContent: "center" },
  dashboardVibeName: { color: colors.pink, fontFamily: typography.display, fontSize: 26, letterSpacing: 0.8 },
  dashboardActions: { flexDirection: "row", alignItems: "center" },
  peopleTopActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  peopleIcon: { width: 50, height: 50, borderRadius: 25, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  storyRow: { gap: 16, paddingVertical: 4 },
  storyItem: { alignItems: "center", width: 72, gap: 6 },
  storyCircle: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  storyEmpty: { borderColor: colors.border, borderWidth: 1 },
  storyPlus: { color: colors.pink, fontSize: 28 },
  storyInitial: { color: colors.text, fontFamily: typography.display, fontSize: 28 },
  storyLabel: { color: colors.muted, fontFamily: typography.mono, fontSize: 8, letterSpacing: 0.8, textAlign: "center" },
  peopleSearchBox: { minHeight: 58, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 10 },
  peopleSearchText: { color: colors.muted, fontSize: 15, flex: 1 },
  vibeMatchesCard: { minHeight: 190, borderRadius: radius.card, borderWidth: 1, borderColor: colors.pinkBorder, backgroundColor: "#65173D", padding: 24, justifyContent: "flex-end", overflow: "hidden" },
  vibeMatchesTitle: { color: colors.text, fontFamily: typography.display, fontSize: 35, lineHeight: 34, letterSpacing: 0.8 },
  vibeChevron: { position: "absolute", right: 22, top: "42%" },
  vibeFriendStrip: { flexDirection: "row", gap: 8, marginTop: 16 },
  vibeFriendDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.cyan, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.text + "55" },
  vibeFriendInitial: { color: colors.bg, fontFamily: typography.mono, fontSize: 12 },
  vibeToggleHint: { color: colors.text + "aa", fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.1, marginTop: 14 },
  monoLight: { color: colors.muted, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.4 },
  peopleSectionHeader: { flexDirection: "row", alignItems: "baseline", gap: 10 },
  peopleSeeAll: { marginLeft: "auto", color: colors.cyan, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.2 },
  exploreRow: { gap: 14 },
  exploreCard: { width: 135, gap: 6 },
  exploreArt: { height: 135, borderRadius: radius.card, justifyContent: "flex-end", padding: 10 },
  exploreVibe: { color: colors.text, fontFamily: typography.mono, fontSize: 8, letterSpacing: 1 },
  exploreName: { color: colors.text, fontFamily: typography.display, fontSize: 23, letterSpacing: 0.5 },
  postsHeader: { minHeight: 78, flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 12 },
  postAdd: { marginLeft: "auto", width: 54, height: 54, borderRadius: 27, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  postAddText: { color: "#12000A", fontSize: 34, lineHeight: 34 },
  postEmpty: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 22, gap: 8 },
  homeTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  homeTitle: {
    color: colors.text,
    fontSize: 35,
    lineHeight: 40,
    fontWeight: "900",
    letterSpacing: -1,
  },
  feature: {
    flexDirection: "row",
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  featureNo: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#303526",
    alignItems: "center",
    justifyContent: "center",
  },
  featureNoText: { color: colors.mint, fontWeight: "800" },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 5,
  },
  small: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  input: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 12,
  },
  inputText: { color: colors.text, fontSize: 15 },
  privacy: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 12,
    marginTop: 18,
  },
  avatar: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: colors.raised,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  avatarSmall: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  tags: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginVertical: 16 },
  tag: {
    color: colors.mint,
    backgroundColor: "#303526",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    fontSize: 12,
    fontWeight: "700",
  },
  surface: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: 18,
    marginVertical: 10,
  },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#303526",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    marginBottom: 18,
  },
  pillText: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  playHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 },
  playAddFriendsPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  playHeaderPillText: { color: colors.text, fontSize: 9, fontWeight: "900", letterSpacing: 0.7 },
  playFilterPill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.pink + "88", backgroundColor: colors.pink + "12" },
  playFilterText: { color: colors.pink, fontSize: 9, fontWeight: "900", letterSpacing: 0.6, textAlign: "right" },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.mint,
  },
  swipeLegend: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 14,
  },
  legend: { alignItems: "center", gap: 6 },
  progress: { paddingHorizontal: 20 },
  progressTrack: {
    height: 5,
    backgroundColor: colors.raised,
    borderRadius: 3,
    marginBottom: 8,
  },
  progressFill: { height: 5, backgroundColor: colors.mint, borderRadius: 3 },
  stepTrack: {
    display: "none",
    height: 5,
    backgroundColor: colors.raised,
    marginHorizontal: 20,
  },
  stepFill: { height: 5, backgroundColor: colors.pink, borderRadius: 3 },
  assessment: { padding: 20, flex: 1 },
  art: {
    height: 250,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
    overflow: "hidden",
  },
  artHalo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    borderColor: "#FFFFFF25",
    position: "absolute",
  },
  artLabel: {
    position: "absolute",
    top: 16,
    left: 18,
    color: "#FFFFFF70",
    fontSize: 11,
    letterSpacing: 1,
  },
  swipes: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  swipe: {
    alignItems: "center",
    gap: 6,
    minWidth: 68,
    minHeight: 58,
    justifyContent: "center",
  },
  swipeIcon: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  swipeLabel: {
    fontSize: 9,
    color: colors.muted,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  swipeHint: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 12,
    marginTop: 6,
  },
  revealCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginVertical: 22,
  },
  revealEyebrow: {
    color: colors.muted,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 18,
  },
  scoreRow: { flexDirection: "row", justifyContent: "space-between" },
  score: { alignItems: "center" },
  scoreValue: { color: colors.text, fontSize: 20, fontWeight: "800" },
  scoreName: { color: colors.muted, fontSize: 10, marginTop: 4 },
  feedTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  locked: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 24,
    alignItems: "center",
    marginVertical: 20,
  },
  lockedIcon: { marginBottom: 12 },
  vibeBanner: {
    backgroundColor: "#302D25",
    borderRadius: radius.md,
    padding: 18,
    marginVertical: 18,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
    marginTop: 22,
    marginBottom: 12,
  },
  venue: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
  },
  venueArt: {
    width: 62,
    height: 62,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  map: {
    height: 150,
    borderRadius: radius.md,
    backgroundColor: "#242720",
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "flex-end",
    padding: 16,
    overflow: "hidden",
  },
  mapPulse: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 18,
    borderColor: "#C7E36F22",
    top: -50,
    left: 80,
  },
  filter: {
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  planCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginTop: 10,
  },
  planTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 11,
  },
  stopDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#303526",
    alignItems: "center",
    justifyContent: "center",
  },
  stopNo: { color: colors.mint, fontWeight: "800" },
  roomCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginVertical: 7,
  },
  roomIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#303526",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  profileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 10,
  },
  menu: {
    height: 60,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  nav: {
    height: 92,
    flexShrink: 0,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 5,
  },
  navItem: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 76,
    minHeight: 68,
    paddingVertical: 4,
  },
  navText: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.5 },
  navPlayItem: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minWidth: 76,
    minHeight: 76,
  },
  navPlayLabel: {
    color: colors.pink,
    fontFamily: typography.mono,
    fontSize: 10,
    letterSpacing: 1.5,
  },
});
const homeReferenceStyles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 120, backgroundColor: colors.bg },
  status: { flexDirection: "row", justifyContent: "space-between", paddingBottom: 18 },
  statusText: { color: colors.muted, fontFamily: typography.mono, fontSize: 13, letterSpacing: 1 },
  header: { flexDirection: "row", alignItems: "center", minHeight: 86, marginBottom: 22 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.pink, borderWidth: 2, borderColor: "#ff75a9", overflow: "hidden" },
  avatarGlow: { flex: 1, backgroundColor: "#db1764", opacity: 0.8 },
  vibeCopy: { flex: 1, marginLeft: 16 },
  mono: { color: colors.muted, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.5 },
  vibe: { color: "#ff721d", fontFamily: typography.display, fontSize: 30, lineHeight: 34, marginTop: 7 },
  headerActions: { flexDirection: "row", gap: 10 },
  roundButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  notificationBadge: { position: "absolute", right: -3, top: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  notificationBadgeText: { color: colors.bg, fontFamily: typography.mono, fontSize: 9, fontWeight: "700" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 18 },
  live: { color: colors.bg, backgroundColor: colors.mint, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 8, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1 },
  twoColumn: { flexDirection: "row", gap: 16 },
  art: { backgroundColor: colors.surface },
  nightCard: { width: 154, marginBottom: 10 },
  nightImage: { width: 154, height: 154, borderRadius: 18, borderWidth: 1, borderColor: colors.borderStrong },
  nightTitle: { color: colors.text, fontFamily: typography.display, fontSize: 22, lineHeight: 24, marginTop: 10 },
  nightMeta: { color: colors.muted, fontSize: 13, marginTop: 8 },
  viewAll: { height: 38, borderRadius: 20, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", marginVertical: 18 },
  sectionLabel: { marginTop: 20, marginBottom: 16 },
  outCard: { width: 205, minHeight: 270, borderRadius: 22, borderWidth: 1, overflow: "hidden", backgroundColor: colors.surface },
  outImage: { width: "100%", height: 104 },
  outName: { color: colors.text, fontFamily: typography.display, fontSize: 23, marginHorizontal: 14, marginTop: 12 },
  outRole: { color: colors.cyan, fontFamily: typography.mono, fontSize: 8, marginHorizontal: 14, marginTop: 3 },
  outTitle: { color: colors.text, fontFamily: typography.display, fontSize: 20, marginHorizontal: 14, marginTop: 14 },
  outMeta: { color: colors.muted, fontSize: 12, marginHorizontal: 14, marginTop: 6 },
  join: { margin: 14, borderRadius: 22, alignItems: "center", paddingVertical: 12 },
  joinText: { color: colors.bg, fontFamily: typography.display, fontSize: 18 },
  emptyCard: { borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: "#100a12", alignItems: "center", padding: 22, marginBottom: 8 },
  emptyImage: { width: 82, height: 82, borderRadius: 18, borderWidth: 2, borderColor: colors.muted, marginBottom: 20 },
  emptyTitle: { color: colors.text, fontFamily: typography.display, fontSize: 24, textAlign: "center", lineHeight: 28 },
  emptyBody: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginVertical: 16 },
  nothingWaiting: { minHeight: 150, borderRadius: 22, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", padding: 22, marginBottom: 8 },
  nothingTitle: { color: colors.muted, fontFamily: typography.display, fontSize: 23, letterSpacing: 1, textAlign: "center" },
  nothingBody: { color: colors.muted, opacity: 0.8, fontSize: 14, marginTop: 14 },
  inviteHero: { minHeight: 290, borderRadius: 22, overflow: "hidden", padding: 20, justifyContent: "flex-end", marginTop: 18, marginBottom: 8 },
  heroImage: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%", opacity: 0.5 },
  heroTitle: { color: colors.text, fontFamily: typography.display, fontSize: 28, lineHeight: 31 },
  heroBody: { color: colors.text, fontSize: 14, lineHeight: 21, marginVertical: 18 },
  inviteCard: { width: 190, minHeight: 230, borderRadius: 20, borderWidth: 1, borderColor: colors.borderStrong, overflow: "hidden", backgroundColor: colors.surface, paddingBottom: 12 },
  inviteImage: { width: "100%", height: 92 },
  inviteTitle: { color: colors.text, fontFamily: typography.display, fontSize: 19, margin: 12 },
  inviteMeta: { color: colors.muted, fontSize: 12, marginHorizontal: 12 },
  inviteLive: { color: colors.mint, fontFamily: typography.mono, fontSize: 8, letterSpacing: 1, margin: 12 },
  bottomBuilder: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.purple, backgroundColor: "#15101f", padding: 16, marginTop: 24 },
  builderIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.purple },
  builderTitle: { color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 6 },
  arrow: { color: colors.muted, fontSize: 25 },
  firstDay: { borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, padding: 18, marginBottom: 20, gap: 13 },
  progress: { flexDirection: "row", gap: 6, marginVertical: 4 },
  progress: { flexDirection: "row", gap: 6, marginVertical: 4 },
  check: { color: colors.text, fontSize: 15, lineHeight: 25 },
  strike: { color: colors.muted, textDecorationLine: "line-through" },
  link: { color: colors.pink, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1, marginLeft: 8 },
});
const artworkStyles = StyleSheet.create({
  homeGateCard: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cyan + "88", backgroundColor: colors.surface, padding: 22, marginBottom: 18 },
  homeGateRunning: { borderColor: colors.pink + "aa", backgroundColor: colors.pinkBorder },
  nowPlayingCard: { minHeight: 210, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", padding: 22, marginBottom: 10 },
  nowPlayingEmpty: { color: colors.muted, fontSize: 14, marginBottom: 18, textAlign: "center" },
  welcomeHero: { width: "100%", height: "100%" },
  loaderRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.pink,
    borderTopColor: "transparent",
  },
  welcomeHeroShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#06060922",
  },
  welcomeHeroCopy: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  playNav: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  playChoice: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    marginBottom: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  playChoiceIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
  },
  hostJoinRow: { flexDirection: "row", gap: 10, marginBottom: 28 },
  hostJoinButton: {
    minHeight: 52,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.pink,
  },
  joinButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.pink,
  },
  hostJoinText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 2,
  },
  lineupCard: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: 18,
    marginVertical: 12,
  },
  lineupHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  lineupStop: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  lineupTime: {
    color: colors.pink,
    fontSize: 13,
    fontFamily: "monospace",
    fontWeight: "800",
  },
  lineupRule: { width: 2, height: 32, backgroundColor: colors.pink },
  lineupVenue: {
    color: colors.text,
    fontSize: 19,
    fontFamily: "BebasNeue",
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  planActions: { flexDirection: "row", gap: 10, marginVertical: 8 },
  textAction: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  textActionLabel: { color: colors.pink, fontSize: 14, fontWeight: "800" },
  heatmapCard: {
    marginTop: 24,
    padding: 18,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  profilePill: {
    minHeight: 42,
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    marginTop: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  profilePillText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    marginRight: 4,
  },
  shelfSubhead: {
    color: colors.muted,
    fontSize: 13,
    marginTop: -5,
    marginBottom: 12,
  },
  venueShelf: { gap: 12, paddingRight: 20 },
  venuePoster: {
    width: 250,
    minHeight: 190,
    borderRadius: radius.md,
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: colors.line,
    padding: 16,
    backgroundColor: colors.surface,
    justifyContent: "space-between",
  },
  venuePosterTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  venueEyebrow: { flex: 1, marginBottom: 0, fontSize: 9 },
  venueName: {
    fontSize: 24,
    lineHeight: 28,
    fontFamily: "BebasNeue",
    letterSpacing: 0.5,
    marginVertical: 10,
  },
  venueFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    marginTop: 12,
  },
  venueFooterText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  profileInput: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    color: colors.text,
    fontSize: 16,
    marginVertical: 14,
  },
  wizardQuestion: { minHeight: 420, paddingTop: 58 },
  wizardPictureStep: { minHeight: 500, paddingTop: 8, alignItems: "center" },
  wizardHeadline: {
    color: colors.text,
    fontSize: 32,
    lineHeight: 38,
    fontFamily: typography.body,
    textTransform: "uppercase",
    textAlign: "left",
    letterSpacing: 0.2,
    alignSelf: "stretch",
    marginBottom: 14,
  },
  wizardNameInput: {
    minHeight: 64,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 18,
    color: colors.text,
    fontSize: 15,
    marginTop: 8,
  },
  profileHero: {
    minHeight: 360,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: colors.surface,
    marginBottom: 24,
    padding: 20,
    justifyContent: "space-between",
  },
  wizardIntro: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 18,
  },
  wizardAvatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#1B2117",
    borderWidth: 1,
    borderColor: "#3B4A2A",
    marginBottom: 28,
  },
  wizardAvatar: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: "#242A1B",
    borderWidth: 2,
    borderColor: colors.pink,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 66,
    marginBottom: 18,
  },
  wizardAvatarImage: { width: "100%", height: "100%", borderRadius: 74 },
  wizardAvatarAdd: {
    position: "absolute",
    right: -3,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.bg,
  },
  profileHeroImage: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  profileHeroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#07070880",
  },
  profileHeroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  profileHeroEyebrow: {
    color: colors.mint,
    fontSize: 10,
    letterSpacing: 1.7,
    fontWeight: "900",
  },
  profileHeroStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#08090ACC",
  },
  profileHeroStatusText: {
    color: colors.text,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
  },
  profileAvatarButton: {
    alignSelf: "center",
    width: 138,
    height: 138,
    borderRadius: 69,
    borderWidth: 4,
    borderColor: colors.mint,
    backgroundColor: colors.raised,
    marginVertical: 18,
    elevation: 8,
    boxShadow: `0px 8px 18px ${colors.mint}4d`,
  },
  profileAvatarImage: { width: "100%", height: "100%", borderRadius: 69 },
  profileAvatarFallback: {
    flex: 1,
    borderRadius: 69,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#242A1B",
  },
  profileAvatarInitials: {
    color: colors.text,
    fontSize: 42,
    fontWeight: "900",
    letterSpacing: 1,
  },
  profileAvatarAdd: {
    position: "absolute",
    right: -3,
    bottom: 3,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.mint,
    borderWidth: 3,
    borderColor: colors.bg,
  },
  profileHeroIdentity: { alignItems: "center" },
  profileHeroName: {
    color: colors.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900",
    letterSpacing: -0.7,
  },
  profileHeroMeta: {
    color: colors.text,
    opacity: 0.75,
    fontSize: 13,
    marginTop: 5,
  },
  profileIntroRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  profileCompletion: {
    color: colors.pink,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "900",
    letterSpacing: 1.5,
    textAlign: "right",
  },
  profileSection: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 12,
  },
  profileSectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  optional: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  badgeWrap: { alignItems: "center", width: 78 },
  badgeLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 5,
  },
  profileHomeHero: {
    minHeight: 370,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: colors.surface,
    padding: 20,
    alignItems: "center",
    marginBottom: 14,
  },
  profileHomeImage: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  profileHomeShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#07070894",
  },
  profileHomeTop: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  profileEdit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "#08090ACC",
  },
  profileEditText: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  profileHomeAvatar: {
    width: 122,
    height: 122,
    borderRadius: 61,
    marginTop: 30,
    marginBottom: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#242A1B",
    borderWidth: 4,
    borderColor: colors.mint,
  },
  profileHomeAvatarImage: { width: "100%", height: "100%", borderRadius: 61 },
  profileHomeName: {
    color: colors.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900",
  },
  profileHomeMeta: {
    color: colors.text,
    opacity: 0.75,
    fontSize: 13,
    marginTop: 5,
  },
  profileHomeBio: {
    color: colors.text,
    opacity: 0.9,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 13,
    maxWidth: 280,
  },
  profileStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 17,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 14,
  },
  profileStatValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  profileStatLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.1,
    marginTop: 5,
    textAlign: "center",
  },
  profileSignalCard: {
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.pinkBorder,
    backgroundColor: "#261622",
    marginBottom: 25,
  },
  profileHomeSection: { paddingBottom: 25 },
  profileMenuIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#321B27",
    marginRight: 12,
  },
  homeProfilePill: {
    minHeight: 48,
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    marginTop: 2,
    marginBottom: 18,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  homeLocked: {
    minHeight: 180,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
  },
  homeVibeHero: {
    height: 235,
    borderRadius: 25,
    overflow: "hidden",
    marginBottom: 26,
    backgroundColor: colors.surface,
  },
  homeVibeImage: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  homeVibeShade: { ...StyleSheet.absoluteFill, backgroundColor: "#06060972" },
  homeVibeCopy: { flex: 1, justifyContent: "flex-end", padding: 20 },
  homeEyebrow: {
    color: colors.mint,
    fontSize: 10,
    letterSpacing: 1.8,
    fontWeight: "900",
    marginBottom: 8,
  },
  homeVibeName: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 37,
    fontWeight: "900",
    letterSpacing: -0.6,
  },
  homeVibeMeta: {
    color: colors.text,
    opacity: 0.82,
    fontSize: 13,
    marginTop: 8,
  },
  homeVibeSpark: { position: "absolute", right: 18, top: 18 },
  homeSectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  dashboardHeader: {
    minHeight: 72,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  dashboardHeaderActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  dashboardAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.raised, borderWidth: 2, borderColor: colors.pink, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  dashboardAvatarImage: { width: "100%", height: "100%" },
  dashboardAvatarText: { color: colors.text, fontSize: 13, fontWeight: "900" },
  dashboardVibeHero: { height: 246, borderRadius: 25, overflow: "hidden", marginBottom: 16, backgroundColor: colors.surface },
  dashboardVibeImage: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  dashboardVibeShade: { ...StyleSheet.absoluteFill, backgroundColor: "#0606099A" },
  dashboardVibeCopy: { flex: 1, justifyContent: "flex-end", padding: 20, paddingRight: 45 },
  dashboardLocked: { padding: 18, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, marginBottom: 20 },
  dashboardSectionHeader: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 18, marginBottom: 8 },
  dashboardPlanCard: { padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.pinkBorder, backgroundColor: "#24131D", marginBottom: 8 },
  dashboardPlanTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  dashboardPlanActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#FFFFFF20", paddingTop: 12, marginTop: 12 },
  planQuickActions: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 6, paddingVertical: 11, marginBottom: 4 },
  planActionText: { color: colors.pink, fontSize: 10, fontWeight: "900", letterSpacing: 1.1 },
  dashboardEmpty: { padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, marginBottom: 8 },
  dashboardRoomCard: { padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, marginBottom: 8 },
  dashboardLive: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 8 },
  dashboardRoomMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  dashboardChemistry: { color: colors.cyan, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  exploreGrid: { flexDirection: "row", gap: 8, marginBottom: 8 },
  exploreCard: { flex: 1, minHeight: 118, padding: 13, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, justifyContent: "space-between" },
  exploreArea: { color: colors.text, fontSize: 15, fontWeight: "900" },
  nowPlaying: { minHeight: 64, paddingHorizontal: 20, paddingVertical: 9, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.raised, borderTopWidth: 1, borderTopColor: colors.pinkBorder },
  homeCityImage: { borderRadius: 23 },
  homeCityShade: { ...StyleSheet.absoluteFill, backgroundColor: "#06060980" },
  homeShelfLabel: {
    color: colors.pink,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 15,
  },
  homeVenueCard: {
    width: 275,
    height: 235,
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
    marginRight: 12,
    backgroundColor: colors.surface,
  },
  homeVenueImage: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  homeVenueShade: { ...StyleSheet.absoluteFill, backgroundColor: "#06060980" },
  homeVenueContent: { flex: 1, padding: 16, justifyContent: "space-between" },
  homeVenueTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  homeVenueArea: {
    color: colors.text,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  homeVenueMatch: { fontSize: 10, fontWeight: "900", letterSpacing: 0.7 },
  homeVenueName: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 27,
    fontWeight: "900",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  homeVenueMeta: {
    color: colors.text,
    opacity: 0.8,
    fontSize: 12,
    lineHeight: 18,
  },
  homeVenueAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#FFFFFF28",
    paddingTop: 11,
    marginTop: 13,
  },
  homeCityHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 18,
  },
  homeCityCard: {
    height: 210,
    borderRadius: 23,
    overflow: "hidden",
    backgroundColor: "#171C26",
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    justifyContent: "flex-end",
    marginTop: 7,
  },
  cityPin: {
    position: "absolute",
    top: 25,
    right: 28,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
  },
  cityTitle: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "900",
    marginBottom: 7,
  },
  pronouns: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    marginBottom: 18,
  },
  pronounChoice: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pronounSelected: { borderColor: colors.pink, backgroundColor: "#351323" },
  preferenceImage: {
    width: "100%",
    height: 230,
    borderRadius: radius.lg,
    marginVertical: 12,
    backgroundColor: colors.surface,
  },
  preferenceSwipeCard: { borderRadius: radius.lg, overflow: "hidden" },
  preferenceImageFallback: {
    width: "100%",
    height: 230,
    marginVertical: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cyan,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  preferenceImageFallbackTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 10,
  },
  preferenceImageFallbackCopy: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
  },
  preferenceSwipeFeedback: {
    position: "absolute",
    left: 18,
    top: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.pink,
  },
  preferenceSwipeFeedbackText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1,
  },
  senseOption: {
    overflow: "hidden",
    borderRadius: radius.md,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  senseSelected: { borderColor: colors.pink, backgroundColor: "#25121C" },
  senseCheck: { position: "absolute", right: 14, top: 14 },
  senseBoth: {
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  senseImage: { width: "100%", height: 170 },
  senseLabel: { padding: 14 },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginVertical: 14,
  },
  badgeImage: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  revealArtwork: {
    width: "100%",
    height: 260,
    borderRadius: radius.lg,
    marginVertical: 14,
    backgroundColor: colors.surface,
  },
  revealPoster: {
    width: "100%",
    minHeight: 220,
    borderRadius: radius.lg,
    padding: 22,
    justifyContent: "flex-end",
    marginVertical: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.pink,
  },
  posterTitle: {
    color: colors.text,
    fontSize: 34,
    fontFamily: "BebasNeue",
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  cardArtwork: {
    width: "100%",
    height: 330,
    borderRadius: radius.lg,
    marginBottom: 22,
    backgroundColor: colors.surface,
  },
  cardArtworkLoading: {
    ...StyleSheet.absoluteFill,
    height: 330,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    gap: 10,
  },
  cardArtworkLoadingText: {
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  cardArtworkFallback: {
    ...StyleSheet.absoluteFill,
    height: 330,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.surface,
  },
  swipeGesture: { borderRadius: radius.lg, overflow: "hidden" },
  swipeDeck: { width: "100%", minHeight: 350, alignItems: "center", justifyContent: "flex-start", position: "relative" },
  swipeTopCard: { width: "88%", maxWidth: 340, height: 330, alignSelf: "center", zIndex: 3 },
  swipeStackCard: { position: "absolute", top: 8, width: "88%", maxWidth: 340, height: 330, alignSelf: "center", borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  swipeStackNear: { zIndex: 2, opacity: 0.55 },
  swipeStackFar: { zIndex: 1, opacity: 0.35 },
  swipeStackImage: { width: "100%", height: "100%" },
  swipeFeedback: {
    position: "absolute",
    left: 18,
    top: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.pink,
  },
  swipeFeedbackText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1,
  },
  assessmentActions: { gap: 4, paddingBottom: 24 },
});
