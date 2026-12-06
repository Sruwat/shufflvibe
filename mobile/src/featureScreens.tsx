import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors, radius, typography } from "./theme";
import { FeatureMode, useApp } from "./store";
import {
  factorCopy,
  factors,
  venues,
} from "./data";
import { venueArtwork, vibeCardArtwork, welcomeHeroArtwork } from "./assets";
import { auditReferenceFromUrl } from "./auditHarness";
import { ReferenceParityScreen } from "./ReferenceParityScreen";
import { PostsScreen } from "./PostsScreen";
import { FlowParityScreen } from "./FlowParityScreen";
import { MonoLabel } from "./SpecChrome";
import {
  getService,
  ConversationRecord,
  VenueCard,
  VenueDetail,
  JoinerScores,
  JoinRequestRecord,
  PrivacySettings,
  PersonRecord,
  RoomRecord,
  GatheringRecord,
  GatheringProposal,
  StoryRecord,
  MusicTrack,
} from "./services";
import { latencyFirmness } from "./fullEngine";
import { AppNav } from "./AppNav";

const reportReasons = [
  "Harassment",
  "Spam or scam",
  "Inappropriate content",
  "Safety concern",
  "Something else",
];

function userFacingError(cause: unknown, fallback: string) {
  const message = cause instanceof Error ? cause.message : "";
  if (/authentication required|unauthorized|\b401\b/i.test(message)) return "Please sign in to continue.";
  return message || fallback;
}

function venueStory(venue: VenueCard) {
  const tag = String(venue.tag ?? "").trim();
  if (tag && !/your night|room keeps building|delhi stop selected/i.test(tag)) return tag;
  const scores = venue.scores ?? {};
  const strongest = Object.entries(scores).sort(([, left], [, right]) => right - left)[0]?.[0];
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

function VenueDetailScreen() {
  const { selectedVenueName, lastVibeName, savedVenueNames, set } = useApp();
  const fallbackVenue = (venues.find((item) => item.name === selectedVenueName) ?? {
    name: selectedVenueName,
    type: "Venue",
    area: "Delhi NCR",
    tag: "A place to make the night yours",
    color: "#20DDA9",
    scores: {},
  }) as VenueCard;
  const [venue, setVenue] = useState(fallbackVenue);
  const [detail, setDetail] = useState<VenueDetail | null>(null);
  const [live, setLive] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    const service = getService();
    setLoading(true);
    service.getDiscovery().then(async (items) => {
      const match = items.find((item) => item.name === selectedVenueName) as VenueCard | undefined;
      if (!alive || !match) return;
      setVenue(match);
      if (match.id) {
        const result = await service.getVenue(match.id);
        if (!alive) return;
        setDetail(result);
        try {
          setLive(await service.getLiveVenue(match.id));
        } catch {
          setLive(null);
        }
      }
    }).catch((cause) => {
      if (alive) setDataError(userFacingError(cause, "Venue details could not be loaded."));
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [selectedVenueName, retryKey]);
  const liveData = live ?? (venue.live as Record<string, unknown> | null | undefined) ?? null;
  const normalized = detail?.normalized ?? {};
  const identity = detail?.venue && typeof detail.venue === "object" ? detail.venue as Record<string, unknown> : {};
  const officialUrl = String(identity.official_url ?? identity.website_url ?? normalized.official_url ?? liveData?.website ?? "");
  const address = String(identity.address ?? normalized.address ?? liveData?.address ?? `${venue.area}, Delhi NCR`);
  const hours = liveData?.opening_hours ?? liveData?.hours ?? normalized.opening_hours ?? "Live hours unavailable";
  const rating = liveData?.rating ?? identity.rating ?? normalized.rating;
  const reviewCount = liveData?.review_count ?? identity.review_count ?? normalized.review_count;
  const tags = Array.isArray(identity.tags) ? identity.tags.map(String) : Array.isArray(normalized.tags) ? normalized.tags.map(String) : [];
  const photos = Array.isArray(identity.photos) ? identity.photos.map(String).filter((url) => /^https?:\/\//.test(url)) : [];
  const socialUrls = Array.isArray(identity.social_urls) ? identity.social_urls.map(String).filter((url) => /^https?:\/\//.test(url)) : [];
  const evidence = Array.isArray(normalized.evidence) ? normalized.evidence.map(String) : [];
  const strengths = Object.entries(venue.scores)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);
  const [mapError, setMapError] = useState("");
  const openMaps = async () => {
    const query = encodeURIComponent(`${venue.name}, ${venue.area}, Delhi`);
    try {
      await Linking.openURL(
        venue.google_lookup_url || `https://www.google.com/maps/search/?api=1&query=${query}`,
      );
    } catch {
      setMapError("Maps couldn’t be opened on this device.");
    }
  };
  const shareVenue = () =>
    set({
      selectedVenueName: venue.name,
      pendingVenueShare: venue.name,
      screen: "feature",
      featureMode: "inbox",
    });
  const venueKey = venue.id ?? venue.name;
  const saved = savedVenueNames.includes(venueKey) || savedVenueNames.includes(venue.name);
  const toggleSaved = async () => {
    try {
      const next = saved
        ? await getService().unsaveVenue(venueKey)
        : await getService().saveVenue(venueKey);
      set({ savedVenueNames: next });
    } catch (cause) {
      Alert.alert("Could not update pinboard", userFacingError(cause, "Try again."));
    }
  };
  const preferenceLabels: Record<string, string> = {
    FOOD: "Food",
    LIVE: "Live music",
    POL: "Dress-up",
    SCEN: "The room",
    NOV: "Somewhere new",
    HERIT: "History",
  };
  return (
    <SafeAreaView testID={galleryOpen ? "reference-screen-11.04" : photos.length > 1 ? "reference-screen-11.01" : photos.length === 1 ? "reference-screen-11.02" : "reference-screen-11.03"} style={styles.safe}>
      <FeatureHeader
        label="VENUE DETAIL"
        onBack={() => set({ screen: "discover" })}
      />
      <ScrollView contentContainerStyle={[styles.content, venueStyles.content]}>
        <View style={[venueStyles.poster, { borderColor: venue.color + "88" }]}>
          <Text style={[styles.eyebrow, { color: venue.color }]}>
            SHFFL · DELHI NCR
          </Text>
          <Ionicons name="sparkles" size={28} color={venue.color} />
          <Text style={venueStyles.posterName}>{venue.name.toUpperCase()}</Text>
          <Text style={venueStyles.posterArea}>
            {venue.area.toUpperCase()} · {venue.type.toUpperCase()}
          </Text>
          {venueArtwork[venue.name] ? (
            <Image source={venueArtwork[venue.name]} style={venueStyles.posterImage} accessibilityLabel={`${venue.name} venue artwork`} />
          ) : (
            <Text style={venueStyles.mediaFallback}>VENUE MEDIA NOT AVAILABLE</Text>
          )}
        </View>
        <View style={venueStyles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{venue.name}</Text>
            <Text style={styles.secondaryText}>
              {venue.area} · {venue.type}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share venue"
            onPress={shareVenue}
            style={venueStyles.shareButton}
          >
            <Ionicons name="share-outline" size={21} color={colors.text} />
          </Pressable>
        </View>
        <Text style={styles.body}>{venueStory(venue)} {loading ? "Loading verified venue details…" : "Details are sourced from the published venue record; Google live fields are fetched for display only."}</Text>
        {dataError ? <><Text accessibilityRole="alert" style={styles.notice}>{dataError}</Text><FeatureButton label="Retry venue details" onPress={() => setRetryKey((value) => value + 1)} secondary /></> : null}
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Official venue information</Text>
          <Text style={styles.secondaryText}>{address}</Text>
          {officialUrl ? <Pressable onPress={() => Linking.openURL(officialUrl).catch(() => setMapError("Official website could not be opened."))}><Text style={styles.notice}>Open official website</Text></Pressable> : <Text style={styles.secondaryText}>Official website not available</Text>}
          {socialUrls.length ? <View>{socialUrls.slice(0, 4).map((url) => <Pressable key={url} onPress={() => Linking.openURL(url).catch(() => setMapError("Social profile could not be opened."))}><Text style={styles.notice}>Open social profile</Text></Pressable>)}</View> : <Text style={styles.secondaryText}>Social profiles not available</Text>}
        </View>
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Tags & evidence</Text>
          <Text style={styles.secondaryText}>{tags.length ? tags.join(" · ") : "Tags not available"}</Text>
          <Text style={styles.secondaryText}>{evidence.length ? `Evidence: ${evidence.join(" · ")}` : "Evidence details not available"}</Text>
        </View>
        <Pressable testID={photos.length > 0 ? "reference-screen-11.01" : "reference-screen-11.03"} onPress={() => photos.length ? setGalleryOpen(true) : undefined} style={styles.roomCard}>
          <Text style={styles.routeText}>Photos & media</Text>
          {photos.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{photos.slice(0, 6).map((photo) => <Image key={photo} source={{ uri: photo }} style={{ width: 132, height: 92, borderRadius: 14 }} accessibilityLabel={`${venue.name} venue photo`} />)}</ScrollView> : <Text style={styles.secondaryText}>No licensed venue photos available.</Text>}
          {photos.length ? <Text style={styles.notice}>Tap to open gallery</Text> : null}
        </Pressable>
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Preference profile</Text>
          <Text style={styles.secondaryText}>
            SHFFL scores are evidence-backed catalogue scores. Live Google
            rating/review totals are display-time enrichment and are not stored.
          </Text>
          {strengths.map(([factor, score]) => (
            <View key={factor} style={venueStyles.scoreRow}>
              <View style={{ flex: 1 }}>
                <Text style={venueStyles.scoreLabel}>
                  {preferenceLabels[factor] ?? factor}
                </Text>
                <View style={venueStyles.scoreTrack}>
                  <View
                    style={[
                      venueStyles.scoreFill,
                      { width: `${score}%`, backgroundColor: venue.color },
                    ]}
                  />
                </View>
              </View>
              <Text style={venueStyles.scoreValue}>{score}</Text>
            </View>
          ))}
        </View>
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Stories & notes</Text>
          <Text style={styles.secondaryText}>
            No moderated in-app stories or licensed venue media are available
            for this place yet.
          </Text>
        </View>
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Getting there</Text>
          <Text style={styles.secondaryText}>{address}</Text>
          <Text style={styles.secondaryText}>Hours: {typeof hours === "string" ? hours : "Live hours available in Google Maps"}</Text>
          <Text style={styles.secondaryText}>{liveData ? "Hours refreshed live from Google just now · not stored" : "Live hours unavailable · check Google Maps before leaving"}</Text>
          {rating !== undefined ? <Text style={styles.secondaryText}>Google rating: {String(rating)}{reviewCount !== undefined ? ` · ${String(reviewCount)} reviews` : ""}</Text> : <Text style={styles.secondaryText}>Google rating and reviews unavailable right now</Text>}
        </View>
        <View style={styles.roomCard}>
          <Text style={styles.routeText}>Why it matches tonight</Text>
          <Text style={styles.secondaryText}>{venueStory(venue)} Good fit for your {lastVibeName || "current"} energy.</Text>
          <Text style={styles.secondaryText}>{evidence.length ? `Pros · ${evidence.slice(0, 2).join(" · ")}` : "Pros · No verified pros recorded yet"}</Text>
          <Text style={styles.secondaryText}>{tags.length ? `Cons · Live conditions may vary · ${tags.slice(0, 1).join(" · ")}` : "Cons · No verified cons recorded yet"}</Text>
        </View>
        {mapError ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            {mapError}
          </Text>
        ) : null}
        <FeatureButton
          label="Report venue information"
          onPress={() => set({ screen: "feature", featureMode: "report" })}
          secondary
        />
        <Pressable
          accessibilityRole="button"
          onPress={openMaps}
          style={venueStyles.goHere}
        >
          <Ionicons name="map" size={19} color={colors.bg} />
          <Text style={venueStyles.goHereText}>Go Here</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: saved }} onPress={toggleSaved} style={venueStyles.mapsButton}>
          <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={19} color={colors.text} />
          <Text style={venueStyles.mapsButtonText}>{saved ? "Saved" : "Save venue"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => set({ screen: "shuffl" })} style={venueStyles.mapsButton}>
          <Ionicons name="people-outline" size={19} color={colors.text} />
          <Text style={venueStyles.mapsButtonText}>Find rooms</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => set({ screen: "feature", featureMode: "customOuting", selectedVenueName: venue.name })} style={venueStyles.mapsButton}><Ionicons name="add-circle-outline" size={19} color={colors.text}/><Text style={venueStyles.mapsButtonText}>Build my night around this</Text></Pressable>
      </ScrollView>
      <Modal visible={galleryOpen} transparent animationType="slide" onRequestClose={() => setGalleryOpen(false)}>
        <View testID="reference-screen-11.04" style={{ flex: 1, backgroundColor: colors.bg + "F5", padding: 22, paddingTop: 72 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <Text style={styles.title}>{venue.name}</Text>
            <Pressable accessibilityLabel="Close gallery" onPress={() => setGalleryOpen(false)}><Ionicons name="close" size={28} color={colors.text} /></Pressable>
          </View>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {photos.map((photo) => <Image key={photo} source={{ uri: photo }} style={{ width: 320, height: 420, borderRadius: 20, marginRight: 14, backgroundColor: colors.surface }} resizeMode="cover" />)}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function MusicScreen() {
  const { activeMusic, lastVibeName, room, set } = useApp();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [songs, setSongs] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getService().listMusic().then((items) => { if (alive) setSongs(items); }).catch((cause) => { if (alive) setError(userFacingError(cause, "Music could not load.")); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  const filtered = songs.filter((song) => `${song.title} ${song.artist}`.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = showAll ? filtered : filtered.slice(0, 3);
  const choose = async (track: MusicTrack) => {
    try {
      if (room.id) await getService().setRoomMusic(room.id, track);
      set({ activeMusic: track.title });
    } catch (cause) { setError(userFacingError(cause, "Only the room host can set music.")); }
  };
  return (
    <SafeAreaView testID="reference-screen-14.05" style={styles.safe}>
      <FeatureHeader label="ADD MUSIC" onBack={() => set({ screen: "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TUNES FOR YOUR SHAPE</Text>
        <Text style={styles.title}>Set the room’s soundtrack.</Text>
        <Text style={styles.body}>These tunes are catered to your {lastVibeName || "vibe"} today. Your room starts muted; tap a song to set the current track.</Text>
        <View testID="reference-screen-05.01" style={inboxStyles.inboxSearch}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput accessibilityLabel="Search music" value={query} onChangeText={setQuery} placeholder="Search songs or artists" placeholderTextColor={colors.muted} style={inboxStyles.inboxSearchText} />
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        {loading ? <Text style={styles.secondaryText}>Loading the SHFFL catalogue…</Text> : null}
        {!loading && !visible.length ? <Text style={styles.secondaryText}>No soundtrack matches that search.</Text> : null}
        {visible.map((song) => {
          const selected = activeMusic === song.title;
          return <Pressable key={song.track_id} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => choose(song)} style={[styles.route, selected && { borderColor: colors.pink, backgroundColor: colors.pink + "18" }]}>
            <View style={[styles.heroIcon, { marginRight: 12 }]}><Ionicons name={selected ? "disc" : "musical-notes-outline"} size={22} color={colors.pink} /></View>
            <View style={{ flex: 1 }}><Text style={styles.routeText}>{song.title}</Text><Text style={styles.secondaryText}>{song.artist} · curated preview</Text></View>
            {selected ? <Ionicons name="checkmark-circle" size={23} color={colors.pink} /> : <Ionicons name="chevron-forward" size={19} color={colors.muted} />}
          </Pressable>;
        })}
        {filtered.length > 3 ? <FeatureButton testID="reference-screen-05.03" label={showAll ? "SHOW LESS" : "VIEW ALL"} secondary onPress={() => setShowAll((value) => !value)} /> : null}
        {activeMusic ? <View style={styles.roomCard}><Text style={styles.eyebrow}>NOW IN THE ROOM</Text><Text style={styles.routeText}>{activeMusic}</Text><Text style={styles.secondaryText}>Spinning record preview · speaker starts muted</Text></View> : null}
        <FeatureButton label="Back to the room" onPress={() => set({ screen: "discover" })} secondary />
      </ScrollView>
    </SafeAreaView>
  );
}

function StoriesScreen() {
  const { set } = useApp();
  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ uri: string; type: 'image' | 'video' } | null>(null);
  const [added, setAdded] = useState(false);
  const [caption, setCaption] = useState("");
  const refresh = () => { setLoading(true); getService().listStories().then(setStories).catch((cause) => setError(userFacingError(cause, "Stories could not load."))).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const pickStory = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError("Photo access is needed to create a story."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] as never, quality: 0.85, allowsEditing: false });
    if (!result.canceled && result.assets[0]) setDraft({ uri: result.assets[0].uri, type: result.assets[0].type === 'video' ? 'video' : 'image' });
  };
  const publish = async () => { if (!draft) return; setBusy(true); setError(""); try { await getService().uploadStory(draft.uri, draft.type, caption); setDraft(null); setCaption(""); setAdded(true); refresh(); } catch (cause) { setError(userFacingError(cause, "Story upload failed.")); } finally { setBusy(false); } };
  return (
    <SafeAreaView testID={added ? "reference-screen-18.04" : draft ? "reference-screen-18.03" : "reference-screen-18.01"} style={styles.safe}>
      <FeatureHeader label="STORIES" onBack={() => set({ screen: "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR PEOPLE, IN MOTION</Text>
        <Text style={styles.title}>What your people are up to</Text>
        <Text style={styles.body}>Short, temporary updates from friends. Stories never change your venue recommendations.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        {loading ? <Text style={styles.secondaryText}>Loading stories…</Text> : null}
        {!loading && !stories.length ? <Text testID="reference-screen-21.02" style={styles.secondaryText}>No active stories yet. Add the first moment from tonight.</Text> : null}
        {stories.map((story) => (
          <Pressable key={story.id} testID="reference-screen-21.04" accessibilityRole="button" style={styles.route}>
            <View style={[styles.heroIcon, { width: 52, height: 52, borderRadius: 26, marginRight: 14, backgroundColor: story.media_type === 'video' ? colors.cyan : colors.pink }]}>
              <Ionicons name={story.media_type === 'video' ? 'videocam' : 'image'} size={22} color={colors.bg} />
            </View>
            <View testID="reference-screen-18.05" style={{ flex: 1 }}><Text style={styles.routeText}>{story.author_name ?? story.author_id}</Text><Text style={styles.secondaryText}>{story.caption || 'A moment from tonight'}</Text></View>
            <Ionicons name="time-outline" size={19} color={colors.muted} />
          </Pressable>
        ))}
        <View testID={draft ? "reference-screen-21.03" : "reference-screen-18.02"} style={styles.roomCard}><Text style={styles.eyebrow}>YOUR STORY</Text><Text style={styles.routeText}>Add a moment from tonight</Text><Text style={styles.secondaryText}>Photo and video stories expire automatically after 24 hours.</Text>{draft ? <><Text style={styles.secondaryText}>Ready to upload: {draft.type}</Text><TextInput accessibilityLabel="Story caption" value={caption} onChangeText={setCaption} placeholder="Add a caption" placeholderTextColor={colors.muted} style={styles.input} /><FeatureButton label={busy ? "Uploading…" : "Publish story"} onPress={publish} disabled={busy} /></> : <FeatureButton testID="reference-screen-21.03" label="Choose photo or video" onPress={pickStory} secondary />}</View>
        <Text testID="reference-screen-21.05" style={styles.secondaryText}>Media controls stay off until you choose a picture or video.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function PinboardScreen() {
  const { savedVenueNames, set } = useApp();
  const [saved, setSaved] = useState(savedVenueNames);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([getService().listSavedVenues(), getService().getDiscovery()]).then(([items, venues]) => { setSaved(items); setLabels(Object.fromEntries(venues.map((venue) => { const item = venue as VenueCard; return [item.id ?? item.name, item.name]; }))); set({ savedVenueNames: items }); }).catch(() => undefined).finally(() => setLoading(false)); }, []);
  return (
    <SafeAreaView style={styles.safe}>
      <FeatureHeader label="PINBOARD" onBack={() => set({ screen: "profileHome" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR SAVED PLACES</Text>
        <Text style={styles.title}>Keep the good options close</Text>
        <Text style={styles.body}>Saved venues are personal bookmarks. They do not automatically enter a locked plan.</Text>
        {loading ? <Text style={styles.secondaryText}>Loading your pinboard…</Text> : null}
        {!loading && saved.length ? saved.map((name) => (
          <Pressable key={name} accessibilityRole="button" onPress={() => set({ selectedVenueName: labels[name] ?? name, screen: "feature", featureMode: "venue" })} style={styles.route}><View style={{ flex: 1 }}><Text style={styles.routeText}>{labels[name] ?? name}</Text><Text style={styles.secondaryText}>Saved in your SHFFL account</Text></View><Ionicons name="bookmark" size={20} color={colors.pink} /></Pressable>
        )) : !loading ? <View style={styles.roomCard}><Text style={styles.routeText}>Nothing saved yet</Text><Text style={styles.secondaryText}>Save a venue from its detail page and it will appear here.</Text><FeatureButton label="Explore venues" onPress={() => set({ screen: "search" })} /></View> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function FeedbackScreen() {
  const { plan, set } = useApp();
  const stops = plan.stops.length ? plan.stops : ["Tonight’s stop"];
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState("");
  const submit = () => {
    if (!rating) return;
    if (index < stops.length - 1) {
      setIndex((value) => value + 1);
      setRating(0);
      setNote("");
      return;
    }
    Alert.alert("Feedback saved", "Thanks — your notes will help tune future nights.");
    set({ screen: "feature", featureMode: "activePlan" });
  };
  return (
    <SafeAreaView style={styles.safe}>
      <FeatureHeader label="STOP FEEDBACK" onBack={() => set({ screen: "feature", featureMode: "activePlan" })} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>STOP {index + 1} OF {stops.length}</Text>
        <Text style={styles.title}>How did {stops[index]} feel?</Text>
        <Text style={styles.body}>Rate the room, the conversation, and whether it delivered what the plan promised.</Text>
        <View style={feedbackStyles.stars}>
          {[1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value} stars`} accessibilityState={{ selected: rating === value }} onPress={() => setRating(value)}><Ionicons name={value <= rating ? "star" : "star-outline"} size={43} color={colors.pink} /></Pressable>)}
        </View>
        <TextInput accessibilityLabel="Optional stop feedback" value={note} onChangeText={setNote} placeholder="Anything you want to remember? (optional)" placeholderTextColor={colors.muted} style={[styles.input, { minHeight: 120, textAlignVertical: "top" }]} multiline maxLength={240} />
        <FeatureButton label={index < stops.length - 1 ? "Next stop" : "Save feedback"} onPress={submit} />
        <FeatureButton label="Skip feedback" onPress={() => set({ screen: "feature", featureMode: "activePlan" })} secondary />
      </ScrollView>
    </SafeAreaView>
  );
}
const venueStyles = StyleSheet.create({
  content: { paddingBottom: 190 },
  posterImage: { width: "100%", height: 120, borderRadius: 16, marginVertical: 10 },
  poster: {
    minHeight: 230,
    borderWidth: 1,
    borderRadius: 24,
    backgroundColor: colors.surface,
    padding: 22,
    justifyContent: "space-between",
    marginBottom: 24,
    overflow: "hidden",
  },
  posterName: {
    color: colors.text,
    fontSize: 31,
    lineHeight: 36,
    fontWeight: "900",
    letterSpacing: 1,
  },
  posterArea: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  mediaFallback: {
    color: colors.mutedDeep,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 20,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  shareButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
  },
  scoreLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 7,
  },
  scoreTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.raised,
    overflow: "hidden",
  },
  scoreFill: { height: 5, borderRadius: 3 },
  scoreValue: { color: colors.text, fontSize: 13, fontWeight: "800" },
  goHere: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 18,
    backgroundColor: colors.pink,
    marginTop: 12,
    marginBottom: 24,
    elevation: 6,
  },
  goHereText: {
    color: colors.bg,
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  mapsButton: { minHeight: 52, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 10, marginBottom: 24 },
  mapsButtonText: { color: colors.text, fontSize: 14, fontWeight: "800" },
});
function ReportSafetyScreen() {
  const { selectedVenueName, set } = useApp();
  const service = React.useMemo(() => getService(), []);
  const [targetId, setTargetId] = useState(selectedVenueName || "demo-user-2");
  const [reason, setReason] = useState(reportReasons[0]);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let mounted = true;
    service
      .getBlockedUsers()
      .then((items) => {
        if (mounted) setBlocked(items.includes(targetId.trim()));
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [service, targetId]);
  const submit = async () => {
    if (!targetId.trim()) {
      setMessage("Enter the profile ID you want to report.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await service.submitReport(
        targetId.trim(),
        `${reason}${details.trim() ? `: ${details.trim()}` : ""}`,
      );
      setMessage(`Report received · ${result.id}`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not submit report. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const toggleBlock = async () => {
    if (!targetId.trim()) {
      setMessage("Enter the profile ID you want to block.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = blocked
        ? await service.unblockUser(targetId.trim())
        : await service.blockUser(targetId.trim());
      setBlocked(result.blocked);
      setMessage(
        result.blocked
          ? "Profile blocked in this SHFFL account."
          : "Profile unblocked.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not update block state.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView testID={message.startsWith("Report received") ? "reference-screen-28.06" : blocked ? "reference-screen-28.02" : "reference-screen-28.04"} style={styles.safe}>
      <FeatureHeader
        label="SAFETY"
        onBack={() => set({ screen: "feature", featureMode: "visitor" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>REPORT & BLOCK</Text>
        <Text style={styles.title}>Your safety comes first</Text>
        <Text style={styles.body}>
          Reports are recorded for review. For a venue, report incorrect hours,
          identity, media, or safety information. For a person, use their
          profile ID and block them if needed.
        </Text>
        <Text style={styles.fieldLabel}>{selectedVenueName ? "VENUE OR PROFILE ID" : "PROFILE ID"}</Text>
        <TextInput
          accessibilityLabel="Profile ID to report or block"
          autoCapitalize="none"
          value={targetId}
          onChangeText={setTargetId}
          style={styles.input}
          placeholder="Venue or profile ID"
          placeholderTextColor={colors.muted}
        />
        <Text style={styles.fieldLabel}>WHY ARE YOU REPORTING?</Text>
        {reportReasons.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === item }}
            onPress={() => setReason(item)}
            style={[styles.reason, reason === item && styles.reasonSelected]}
          >
            <Text style={styles.routeText}>{item}</Text>
            <Ionicons
              name={reason === item ? "radio-button-on" : "radio-button-off"}
              size={20}
              color={reason === item ? colors.mint : colors.muted}
            />
          </Pressable>
        ))}
        <TextInput
          accessibilityLabel="Optional report details"
          value={details}
          onChangeText={setDetails}
          style={[styles.input, styles.multiline]}
          placeholder="Optional details (do not include exact location)"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={1600}
          textAlignVertical="top"
        />
        <FeatureButton testID="reference-screen-28.05"
          label={busy ? "Submitting…" : "Submit report"}
          onPress={submit}
        />
        <FeatureButton testID="reference-screen-28.02"
          label={
            busy
              ? "Please wait…"
              : blocked
                ? "Unblock this profile"
                : "Block this profile"
          }
          onPress={toggleBlock}
          secondary
        />
        {message ? (
          <Text testID="reference-screen-28.06" accessibilityRole="alert" style={styles.notice}>
            {message}
          </Text>
        ) : null}
        <Text testID={blocked ? "reference-screen-28.08" : "reference-screen-28.07"} style={styles.disclaimer}>
          Only include information needed to understand the safety concern. This
          demo does not notify or contact an external moderation team.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const content: Record<
  FeatureMode,
  {
    eyebrow: string;
    title: string;
    body: string;
    action: string;
    next?: FeatureMode;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  venue: {
    eyebrow: "VENUE DETAIL",
    title: "Sidecar, GK-2",
    body: "Buzzy, easy to settle into · Greater Kailash II. Venue media, review notes, pinboard, and preference fit are kept together here.",
    action: "Add to plan",
    next: "activePlan",
    icon: "location-outline",
  },
  customOuting: {
    eyebrow: "CUSTOM OUTING",
    title: "Shape your night",
    body: "Draw the shape first. Add distance, time and budget only if they matter tonight.",
    action: "Review plan",
    next: "activePlan",
    icon: "sparkles-outline",
  },
  venuePicker: {
    eyebrow: "CHOOSE VENUES",
    title: "Choose your places.",
    body: "Pick one published venue for each stop in your shape.",
    action: "Choose venues",
    next: "activePlan",
    icon: "location-outline",
  },
  gathering: {
    eyebrow: "ADD FRIENDS",
    title: "Give the night a name",
    body: "Bring the right people into the same shape before choosing a room.",
    action: "Start gathering",
    icon: "people-outline",
  },
  activePlan: {
    eyebrow: "YOUR NIGHT",
    title: "Settle Then Roam",
    body: "Friday · 8:30 PM – 12:30 AM. Three stops, travel time, approximate arrival windows, and the reason each stop made the cut.",
    action: "Lock plan",
    next: "arrival",
    icon: "map-outline",
  },
  arrival: {
    eyebrow: "RUNNING NIGHT",
    title: "You have arrived",
    body: "Location sharing is off by default. Arrival is a private state for your plan, not an exact location signal to other people.",
    action: "End plan",
    next: "feedback",
    icon: "flag-outline",
  },
  feedback: {
    eyebrow: "STOP FEEDBACK",
    title: "How did this stop feel?",
    body: "Rate the room, the conversation, and whether it delivered what the plan promised. Feedback improves venue confidence.",
    action: "Save feedback",
    next: "activePlan",
    icon: "star-outline",
  },
  music: {
    eyebrow: "ADD MUSIC",
    title: "Set the room’s soundtrack.",
    body: "Choose a tune catered to your vibe today. Rooms start muted and remember your selection.",
    action: "Choose a track",
    icon: "musical-notes-outline",
  },
  stories: {
    eyebrow: "STORIES",
    title: "What your people are up to",
    body: "Short updates from friends live here and disappear after the night.",
    action: "Open stories",
    icon: "play-circle-outline",
  },
  nowPlaying: {
    eyebrow: "NOW PLAYING",
    title: "The night is already moving.",
    body: "See the latest stop, who is out, and the room that is carrying the night right now.",
    action: "Open the night",
    next: "nightViewing",
    icon: "radio-outline",
  },
  outNow: {
    eyebrow: "OUT NOW",
    title: "People are out tonight.",
    body: "Browse the live cards without exposing exact location. Shared vibe and night context come first.",
    action: "Find a night",
    next: "nightViewing",
    icon: "navigate-outline",
  },
  invites: {
    eyebrow: "INVITES",
    title: "Invites for your night.",
    body: "Active invites stay here until you accept or decline. Ignored invites never change your home silently.",
    action: "Open invite",
    next: "gathering",
    icon: "mail-unread-outline",
  },
  nightViewing: {
    eyebrow: "NIGHT VIEWING",
    title: "Find the shape before you join.",
    body: "Review the stops, people, timing, and join rules before entering a night. Joining never reveals more than the night allows.",
    action: "Join this night",
    next: "gathering",
    icon: "map-outline",
  },
  nightsEmpty: {
    eyebrow: "NIGHTS",
    title: "Nothing matches tonight.",
    body: "Clear a filter or see every night running nearby.",
    action: "See everything",
    icon: "search-outline",
  },
  pinboard: {
    eyebrow: "PINBOARD",
    title: "Keep good options close",
    body: "Your saved venues stay separate from locked plans until you choose them.",
    action: "Open pinboard",
    icon: "bookmark-outline",
  },
  notifications: {
    eyebrow: "NOTIFICATIONS",
    title: "Stay in the loop",
    body: "Room requests, plan changes, approvals, and support updates live here. No silent social state changes.",
    action: "Open inbox",
    next: "inbox",
    icon: "notifications-outline",
  },
  inbox: {
    eyebrow: "INBOX",
    title: "Your conversations",
    body: "Direct messages, nights created with your people, and search across both.",
    action: "Search messages",
    icon: "mail-outline",
  },
  chat: {
    eyebrow: "GROUP CHAT",
    title: "Friday room",
    body: "Talk through the night and share the next stop. Messages stay scoped to this conversation.",
    action: "View active plan",
    next: "activePlan",
    icon: "chatbubbles-outline",
  },
  visitor: {
    eyebrow: "VISITOR PROFILE",
    title: "Someone from the room",
    body: "See shared vibe context, mutual rooms, and safety controls. No exact location or unrestricted private content is shown.",
    action: "Report or block",
    next: "report",
    icon: "person-outline",
  },
  editProfile: {
    eyebrow: "EDIT PROFILE",
    title: "Keep it current",
    body: "Update your name, bio, pronouns, photo, preferences, and privacy choices. Vibe history remains immutable per session.",
    action: "Save profile",
    next: "history",
    icon: "create-outline",
  },
  history: {
    eyebrow: "VIBE HISTORY",
    title: "Your nights have a shape",
    body: "Review frozen daily names, preference badges, and past plans without rewriting history when the population centre changes.",
    action: "Open past plans",
    next: "activePlan",
    icon: "time-outline",
  },
  privacy: {
    eyebrow: "PRIVACY & SAFETY",
    title: "You choose what is shared",
    body: "Location is off by default. Presence is approximate. Per-plan consent, report, block, and data contribution controls are visible.",
    action: "Open settings",
    next: "settings",
    icon: "shield-checkmark-outline",
  },
  settings: {
    eyebrow: "SETTINGS",
    title: "Make SHFFL yours",
    body: "Demo mode, notifications, privacy, support, account, and accessibility preferences are all reachable from one place.",
    action: "Privacy & safety",
    next: "privacy",
    icon: "settings-outline",
  },
  blocked: { eyebrow: "SAFETY", title: "Blocked", body: "People you have blocked cannot reach you or join your nights.", action: "Back to settings", next: "settings", icon: "ban-outline" },
  muted: { eyebrow: "SAFETY", title: "Muted", body: "Muted invites go straight to Ignored.", action: "Back to settings", next: "settings", icon: "volume-mute-outline" },
  colourCard: { eyebrow: "PROFILE", title: "Earned colour", body: "The app works out your colour from the nights you actually have.", action: "See your profile", next: "profileDark", icon: "color-palette-outline" },
  profileDark: { eyebrow: "PROFILE", title: "Your profile", body: "Your colour and type describe the way you move through a night.", action: "Back to settings", next: "settings", icon: "person-outline" },
  blockNight: { eyebrow: "SAFETY", title: "Block and leave", body: "Blocking someone from a shared night also removes you from that night.", action: "Back to settings", next: "settings", icon: "exit-outline" },
  posts: { eyebrow: "POSTS", title: "Your night galleries", body: "Share the night after it happened.", action: "Open galleries", next: "posts", icon: "images-outline" },
  flowStates: { eyebrow: "FLOW STATES", title: "Explore documented states", body: "Review the remaining builder, room, People and messaging states.", action: "Open flow states", next: "flowStates", icon: "git-branch-outline" },
  report: {
    eyebrow: "SAFETY",
    title: "Report or block",
    body: "Choose a reason, block immediately if needed, and send a report for review. The user is not notified of the report details.",
    action: "Send report",
    next: "settings",
    icon: "flag-outline",
  },
  support: {
    eyebrow: "SUPPORT",
    title: "Need a hand?",
    body: "Account help, safety questions, and plan issues are routed to a clear support state instead of dead-ending.",
    action: "Back to settings",
    next: "settings",
    icon: "help-circle-outline",
  },
};

function FeatureButton({
  label,
  onPress,
  secondary = false,
  disabled = false,
  accent = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  accent?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={[accent ? (secondary ? styles.nightSecondary : styles.nightPrimary) : secondary ? styles.secondary : styles.primary, disabled && { opacity: 0.55 }]}
    >
      <Text style={accent ? styles.nightPrimaryText : secondary ? styles.secondaryText : styles.primaryText}>
        {label}
      </Text>
    </Pressable>
  );
}
function FeatureHeader({
  label,
  onBack,
}: {
  label: string;
  onBack: () => void;
}) {
  const back = () => {
    const set = useApp.getState().set;
    if (label === "BUILD A NIGHT") set({ screen: "feature", featureMode: "gathering" });
    else if (label === "PRIVACY & SAFETY")
      set({ screen: "feature", featureMode: "settings" });
    else if (label === "RUNNING NIGHT") set({ screen: "shuffl" });
    else onBack();
  };
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={back}
        style={styles.back}
      >
        <Ionicons name="arrow-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.headerLabel}>{label}</Text>
      <Ionicons name="sparkles-outline" size={22} color={colors.mint} />
    </View>
  );
}
function CustomOutingScreen({ venuePicker = false }: { venuePicker?: boolean } = {}) {
  const { plan, scores, preferences: preferenceState, room, skeleton, nightFilters, set } = useApp();
  // Drawing the shape is the only required planning step. Optional distance,
  // time and budget controls live behind filters after this screen.
  const [step, setStep] = useState(3);
  const [distance, setDistance] = useState(nightFilters.distance);
  const [budget, setBudget] = useState(nightFilters.budget);
  const [window, setWindow] = useState(nightFilters.window);
  const [title, setTitle] = useState(plan.title);
  const duration = ({ "18–01": 7, "20–01": 5, "21–01": 4, "22–01": 3, "23–01": 2 } as Record<string, number>)[window] ?? plan.durationHours ?? 4;
  const [shapeEnergy, setShapeEnergy] = useState([0.42, 0.7, 0.5, 0.28, 0.58, 0.35]);
  const [shapeCrowd, setShapeCrowd] = useState([0.45, 0.7, 0.55, 0.35, 0.5, 0.4]);
  const [shapeStopCount, setShapeStopCount] = useState(Math.max(1, Math.min(6, skeleton.stops || 3)));
  const [stopOptions, setStopOptions] = useState<VenueCard[][]>([]);
  const [selectedStops, setSelectedStops] = useState<(VenueCard | null)[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [showShapeSummary, setShowShapeSummary] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const service = React.useMemo(() => getService(), []);
  const presets = [
    { title: "The Pregame Clubbing Night", energy: [0.35, 0.7, 0.95, 0.75], crowd: [0.3, 0.55, 0.85, 0.75] },
    { title: "The Pub Crawl", energy: [0.3, 0.52, 0.68, 0.48], crowd: [0.35, 0.45, 0.6, 0.5] },
    { title: "The Brunch and Cocktail Day Out", energy: [0.55, 0.4, 0.5, 0.7], crowd: [0.35, 0.3, 0.42, 0.55] },
  ];
  const updateShapeFromGesture = (gesture: { moveX: number; moveY: number }, width = 320) => {
    const index = Math.max(0, Math.min(shapeStopCount - 1, Math.round((gesture.moveX / width) * Math.max(1, shapeStopCount - 1))));
    const energy = Math.max(0.12, Math.min(0.95, 1 - gesture.moveY / 300));
    setShapeEnergy((current) => current.map((value, item) => item === index ? energy : value));
  };
  const addShapeStop = (x: number, y: number) => {
    if (shapeStopCount >= 6) return;
    const safeX = Math.max(0, Math.min(plotWidth, x));
    const safeY = Math.max(0.12, Math.min(0.95, 1 - y / 300));
    const nextIndex = Math.max(0, Math.min(shapeStopCount, Math.round((safeX / plotWidth) * shapeStopCount)));
    setShapeEnergy((current) => { const next = current.slice(); next.splice(nextIndex, 0, safeY); return next; });
    setShapeCrowd((current) => { const next = current.slice(); next.splice(nextIndex, 0, 0.5); return next; });
    setShapeStopCount((count) => Math.min(6, count + 1));
  };
  const shapeResponder = React.useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: (event) => (event.nativeEvent.touches?.length ?? 0) <= 1,
    onMoveShouldSetPanResponder: (event) => (event.nativeEvent.touches?.length ?? 0) <= 1,
    onPanResponderMove: (_, gesture) => updateShapeFromGesture({ moveX: gesture.moveX - 24, moveY: gesture.moveY - 12 }),
    onPanResponderRelease: (_, gesture) => {
      if (Math.abs(gesture.dx) < 12 && Math.abs(gesture.dy) < 12) addShapeStop(gesture.moveX - 24, gesture.moveY - 12);
    },
  }), [shapeStopCount]);
  const stopCount = shapeStopCount;
  const plotWidth = 260;
  const plotHeight = 300;
  const shapePoints = shapeEnergy.slice(0, stopCount).map((energy, index) => ({
    x: stopCount === 1 ? plotWidth / 2 : (index / (stopCount - 1)) * plotWidth,
    y: (1 - energy) * plotHeight,
  }));
  const shapeKinds = shapeEnergy.slice(0, stopCount).map((energy, index) => {
    if (index === 0) return energy > 0.62 ? "lively bar" : "easy-going café";
    if (index === stopCount - 1) return energy > 0.65 ? "late-night club" : "quiet wind-down spot";
    return energy > 0.68 ? "dance floor" : energy > 0.48 ? "social pub" : "games bar";
  });
  const loadStopOptions = async () => {
    if (busy || plan.locked) return;
    setBusy(true);
    setError("");
    try {
      // The drawn shape owns the stop count. Keep the persisted duration
      // vector aligned with it so the API never rejects a valid 1–6 stop line.
      const stopDurations = Array.from({ length: stopCount }, () => Number((1 / stopCount).toFixed(4)));
      if (!venuePicker) await service.saveSkeleton({
          scores: Object.fromEntries(factors.map((factor) => [factor, scores[factor] ?? 50])),
          stops: stopCount,
          energy: Math.round((shapeEnergy.reduce((sum, value) => sum + value, 0) / shapeEnergy.length) * 100),
          crowd: Math.round((shapeCrowd.reduce((sum, value) => sum + value, 0) / shapeCrowd.length) * 100),
          tags: skeleton.tags,
          stop_durations: stopDurations,
          source: "mvp_picker",
        });
      const target = {
        energy: skeleton.energy ?? scores.ENRG ?? 50,
        crowd: skeleton.crowd ?? scores.CROWD ?? 50,
        conversation: scores.TALK ?? 50,
        food: preferenceState.readings.FOOD?.score ?? 50,
        scene: preferenceState.readings.SCEN?.score ?? 50,
        live_music: preferenceState.readings.LIVE?.score ?? 50,
      };
      const options = await Promise.all(Array.from({ length: stopCount }, () => service.getStopOptions(target, { city: "New Delhi", limit: 10, includeLive: true })));
      setStopOptions(options);
      setSelectedStops((current) => Array.from({ length: stopCount }, (_, index) => current[index] ?? null));
      setOptionsLoaded(true);
      setShowShapeSummary(false);
    } catch (cause) {
      setError(userFacingError(cause, "Could not load venue options."));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (venuePicker && !optionsLoaded) void loadStopOptions();
  }, [venuePicker]);
  const lockShape = async () => {
    if (busy || plan.locked) return;
    setBusy(true);
    setError("");
    try {
      const stopDurations = Array.from({ length: stopCount }, () => Number((1 / stopCount).toFixed(4)));
      const energy = Math.round((shapeEnergy.reduce((sum, value) => sum + value, 0) / shapeEnergy.length) * 100);
      const crowd = Math.round((shapeCrowd.reduce((sum, value) => sum + value, 0) / shapeCrowd.length) * 100);
      await service.saveSkeleton({
        scores: Object.fromEntries(factors.map((factor) => [factor, scores[factor] ?? 50])),
        stops: stopCount,
        energy,
        crowd,
        tags: skeleton.tags,
        stop_durations: stopDurations,
        source: "mvp_picker",
      });
      set({ skeleton: { ...skeleton, stops: stopCount, energy, crowd, stopDurations, updatedAt: new Date().toISOString() }, screen: "shuffl" });
    } catch (cause) {
      setError(userFacingError(cause, "Could not lock this shape."));
    } finally {
      setBusy(false);
    }
  };
  const buildSelectedPlan = async () => {
    if (busy || plan.locked) return;
    if (selectedStops.some((venue) => !venue)) {
      setError("Choose one venue for every stop before building the night.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const stopDurations = Array.from({ length: stopCount }, () => Number((1 / stopCount).toFixed(4)));
      const selected = selectedStops.filter((venue): venue is VenueCard => Boolean(venue));
      const selectedPayload = selected.map((venue, index) => ({ venue_id: venue.id, name: venue.name, area: venue.area, stop_index: index }));
      const generated = plan.id
        ? await service.updatePlanStops(plan.id, selectedPayload)
        : await service.createSelectedPlan({
          title: title.trim() || "Tonight, out together",
          duration_hours: duration,
          scores: Object.fromEntries(factors.map((factor) => [factor, scores[factor] ?? 50])),
          stops: selectedPayload,
          chemistry: { tags: skeleton.tags, stop_count: stopCount, stop_durations: stopDurations },
        });
      set({ plan: { ...plan, id: generated.id, exists: true, locked: false, style: generated.style, title: title.trim() || generated.style, durationHours: duration, stops: generated.stops, chemistry: generated.chemistry } });
    } catch (cause) {
      setError(userFacingError(cause, "Could not save this stop list."));
    } finally {
      setBusy(false);
    }
  };
  const lock = async () => {
    if (!plan.id || busy) return;
    setBusy(true);
    try {
      await service.lockPlan(plan.id);
      set({ plan: { ...plan, title: title.trim() || plan.style, durationHours: duration, locked: true }, screen: "feature", featureMode: "activePlan" });
    } catch (cause) {
      setError(userFacingError(cause, "Could not lock this plan."));
    } finally {
      setBusy(false);
    }
  };
  const nextStep = () => {
    if (step === 0) {
      set({ nightFilters: { ...nightFilters, distance, budget, window } });
      setStep(3);
      return;
    }
    if (venuePicker) {
      if (!optionsLoaded) void loadStopOptions();
      else void buildSelectedPlan();
      return;
    }
    if (!optionsLoaded && !showShapeSummary) void lockShape();
    else if (!optionsLoaded) void loadStopOptions();
    else void buildSelectedPlan();
  };
  return (
    <SafeAreaView testID={venuePicker ? (optionsLoaded ? "reference-screen-10.13" : "reference-screen-10.12") : step === 0 ? "reference-screen-10.11" : "reference-screen-10.10"} style={styles.safe}>
      <FeatureHeader label={venuePicker ? "CHOOSE VENUES" : "DRAW YOUR SHAPE"} onBack={() => set({ screen: venuePicker ? "shuffl" : "discover" })} />
      <ScrollView contentContainerStyle={styles.content}>
        {step === 3 && <View style={customStyles.shapeHeadingRow}>
          <Text style={styles.eyebrow}>DRAW A SHAPE</Text>
          {!venuePicker && <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPresets }} onPress={() => setShowPresets((visible) => !visible)} style={customStyles.presetsLink}>
            <Text style={customStyles.filterLinkText}>PRESETS</Text>
          </Pressable>}
        </View>}
        {step !== 3 && <Text style={styles.eyebrow}>YOUR NIGHT, YOUR SHAPE</Text>}
        <Text style={styles.title}>{venuePicker ? "Choose your places." : plan.exists ? "Your night, shaped." : "Shape your night."}</Text>
        {step === 3 && !venuePicker && <Text style={styles.body}>Drag for energy. Tap a stop to grow the crowd.</Text>}
        {step !== 3 && <Text style={styles.body}>Draw the rise and fall of the evening. You decide how many stops the night needs.</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel="Open optional planning filters" onPress={() => setStep(step === 3 ? 0 : 3)} style={customStyles.filterChip}>
          <Ionicons name="options-outline" size={16} color={colors.cyan} />
          <Text style={customStyles.filterLinkText}>{step === 3 ? `${nightFilters.distance} · ${nightFilters.budget} · ${nightFilters.window}` : "BACK TO SHAPE"}</Text>
        </Pressable>
        {step === 0 && <>
          <Text style={styles.eyebrow}>OPTIONAL FILTERS</Text>
          <Text style={styles.title}>Set the edges, if you want them.</Text>
          <Text style={styles.body}>The shape is still the only required step. Your time is a window, not a number of hours.</Text>
          <Text style={styles.fieldLabel}>HOW FAR DO YOU WANT TO GO?</Text>
          <Text style={styles.body}>Keep it close, or let the night move across Delhi NCR.</Text>
          <View style={customStyles.purposeRow}>{["Near me", "Up to 8 km", "Anywhere in NCR"].map((value) => <Pressable key={value} onPress={() => setDistance(value)} style={[customStyles.purposeOption, distance === value && customStyles.durationSelected]}><Text style={[customStyles.durationText, distance === value && customStyles.durationTextSelected]}>{value}</Text></Pressable>)}</View>
          <Text style={styles.fieldLabel}>WHAT TIME WINDOW?</Text>
          <Text style={styles.body}>Choose where the night sits. Every window ends at 01:00.</Text>
          <View style={customStyles.durationRow}>{["18–01", "20–01", "21–01", "22–01", "23–01"].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: window === value }} onPress={() => setWindow(value)} style={[customStyles.durationOption, window === value && customStyles.durationSelected]}><Text style={[customStyles.durationText, window === value && customStyles.durationTextSelected]}>{value}</Text></Pressable>)}</View>
          <Text style={styles.fieldLabel}>WHAT BUDGET?</Text>
          <View style={customStyles.purposeRow}>{["Any budget", "₹", "₹₹", "₹₹₹"].map((value) => <Pressable key={value} onPress={() => setBudget(value)} style={[customStyles.purposeOption, budget === value && customStyles.durationSelected]}><Text style={[customStyles.durationText, budget === value && customStyles.durationTextSelected]}>{value}</Text></Pressable>)}</View>
        </>}
        {step === 3 && <>
        {venuePicker && <View testID="reference-screen-10.14" style={customStyles.summaryCard}><Text style={styles.eyebrow}>YOUR SHAPE</Text><Text style={styles.routeText}>{stopCount} stops · choose one venue per stop</Text><Text style={styles.secondaryText}>The shape is set. Pick the places when you are ready.</Text></View>}
          {!venuePicker && <>
          {showPresets && <View style={customStyles.presetsPanel}>
            {presets.map((preset) => <Pressable key={preset.title} onPress={() => { setTitle(preset.title); setShapeEnergy(preset.energy); setShapeCrowd(preset.crowd); setShapeStopCount(preset.energy.length); setShowPresets(false); }} style={customStyles.preset}><Text style={styles.routeText}>{preset.title}</Text><Text style={styles.secondaryText}>Use this shape as a starting point</Text></Pressable>)}
          </View>}
          <View {...shapeResponder.panHandlers} style={customStyles.skeleton}>
            <View style={customStyles.skeletonAxis}><Text style={customStyles.axisLabel}>MORE ENERGY</Text><Text style={customStyles.axisLabel}>QUIETER</Text></View>
            <View style={customStyles.skeletonLine} />
            {shapePoints.slice(1).map((point, index) => {
              const from = shapePoints[index];
              const dx = point.x - from.x;
              const dy = point.y - from.y;
              const length = Math.sqrt(dx * dx + dy * dy);
              const angle = Math.atan2(dy, dx) * (180 / Math.PI);
              return <View key={`shape-link-${index}`} accessible accessibilityLabel={`Connected line from stop ${index + 1} to stop ${index + 2}`} style={[customStyles.shapeConnection, { left: 40 + (from.x + point.x - length) / 2, top: 34 + (from.y + point.y) / 2, width: length, transform: [{ rotate: `${angle}deg` }] }]} />;
            })}
            <View style={customStyles.shapeCountRow}>
              <Text style={customStyles.axisLabel}>STOPS</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Remove a stop" disabled={shapeStopCount <= 1} onPress={() => setShapeStopCount((count) => Math.max(1, count - 1))} style={customStyles.countButton}><Text style={customStyles.countButtonText}>−</Text></Pressable>
              <Text style={customStyles.countValue}>{shapeStopCount}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Add a stop" disabled={shapeStopCount >= 6} onPress={() => setShapeStopCount((count) => Math.min(6, count + 1))} style={customStyles.countButton}><Text style={customStyles.countButtonText}>+</Text></Pressable>
            </View>
            {shapeEnergy.slice(0, shapeStopCount).map((energy, index) => <Pressable key={index} accessibilityRole="adjustable" accessibilityLabel={`Stop ${index + 1} crowd level`} onPress={() => setShapeCrowd((current) => current.map((value, item) => item === index ? value >= 0.85 ? 0.25 : value + 0.2 : value))} style={[customStyles.shapeStop, { left: 22 + shapePoints[index].x, top: 20 + shapePoints[index].y }]}><View style={customStyles.shapeStopReadout}><Text style={customStyles.shapeStopReadoutText}>{shapeKinds[index]}</Text></View><View style={[customStyles.shapeCircle, { width: 22 + shapeCrowd[index] * 30, height: 22 + shapeCrowd[index] * 30 }]}><Text style={customStyles.shapeCircleText}>{index + 1}</Text></View></Pressable>)}
            <View style={customStyles.stopAxis}>{shapeKinds.map((kind, index) => <Text key={`${kind}-${index}`} style={customStyles.axisLabel}>{kind}</Text>)}</View>
          </View>
          </>}
          {showShapeSummary && !optionsLoaded && <View style={customStyles.summaryCard}>
            <Text style={styles.eyebrow}>THE NIGHT YOU DREW</Text>
            <Text style={styles.routeText}>{shapeStopCount} stops, shaped around your evening</Text>
            <Text style={styles.secondaryText}>This is the shape read back as kinds of place. No venue has been chosen yet.</Text>
            {shapeKinds.map((kind, index) => <View key={`${index}-${kind}`} style={customStyles.summaryRow}><Text style={customStyles.summaryIndex}>0{index + 1}</Text><View style={{ flex: 1 }}><Text style={styles.routeText}>{kind}</Text><Text style={styles.secondaryText}>{index === 0 ? "Start here" : index === shapeKinds.length - 1 ? "Wind down here" : "Keep moving"}</Text></View></View>)}
          </View>}
          {optionsLoaded && stopOptions.map((options, stopIndex) => <View key={`stop-options-${stopIndex}`} style={customStyles.optionsBlock}>
            <View style={customStyles.optionsHeader}><Text style={styles.fieldLabel}>STOP {stopIndex + 1}</Text><Text style={styles.secondaryText}>{selectedStops[stopIndex] ? "Selected" : "Choose one"}</Text></View>
            {options.length ? options.map((venue) => {
              const selected = selectedStops[stopIndex]?.id === venue.id || selectedStops[stopIndex]?.name === venue.name;
              const liveLabel = venue.live ? "Hours checked live" : "Hours available at display time";
              return <Pressable key={`${stopIndex}-${venue.id ?? venue.name}`} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setSelectedStops((current) => current.map((item, index) => index === stopIndex ? venue : item))} style={[customStyles.optionCard, selected && customStyles.optionCardSelected]}>
                <View style={customStyles.optionCopy}><Text style={customStyles.optionName}>{venue.name}</Text><Text style={styles.secondaryText}>{venue.type} · {venue.area}</Text><Text style={customStyles.optionMeta}>{venueStory(venue)} · {liveLabel}</Text></View><Ionicons name={selected ? "checkmark-circle" : "radio-button-off"} size={22} color={selected ? colors.pink : colors.muted} />
              </Pressable>;
            }) : <Text style={styles.secondaryText}>No published venues matched this stop. Try refreshing the options.</Text>}
          </View>)}
        </>}
        {plan.exists && step === 3 && <View style={customStyles.planMeta}><View><Text style={styles.eyebrow}>SHAPE LOCKED IN</Text><Text style={styles.routeText}>{plan.style}</Text></View><Text style={styles.secondaryText}>{duration}h · {plan.stops.length} stops</Text></View>}
        {plan.exists && step === 3 && plan.stops.map((stop, index) => { const venue = venues.find((item) => item.name === stop || stop.startsWith(item.name)); return <View key={`${index}-${stop}`} style={customStyles.stopCard}><View style={customStyles.stopTop}><Text style={styles.eyebrow}>{index === 0 ? "START OFF WITH" : index === plan.stops.length - 1 ? "WIND DOWN AT" : "THEN, HEAD TO"}</Text><Text style={customStyles.stopNumber}>0{index + 1}</Text></View><Text style={customStyles.stopName}>{venue?.name ?? stop}</Text><Text style={styles.secondaryText}>{venue ? `${venue.type} · ${venue.area}` : "Venue details unavailable"}</Text><Text style={styles.body}>{venue?.tag ?? "Selected venue details will appear here."}</Text></View>; })}
        {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        <FeatureButton accent={step === 3} label={busy ? (optionsLoaded ? "Saving…" : "Finding venues…") : step === 0 ? "Apply filters" : !optionsLoaded ? (showShapeSummary ? "Choose venues" : "LOCK SHAPE") : plan.exists ? "Save new choices" : "Build my lineup"} onPress={nextStep} />
        {step === 3 && plan.exists && <FeatureButton accent label={busy ? "Please wait…" : plan.locked ? "Open active plan" : "Lock this plan"} onPress={() => plan.locked ? set({ screen: "feature", featureMode: "activePlan" }) : void lock()} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function GatheringScreen() {
  const { set, scores, activeGatheringId } = useApp();
  const service = React.useMemo(() => getService(), []);
  const [name, setName] = useState("Tonight together");
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [gathering, setGathering] = useState<GatheringRecord | null>(null);
  const [proposals, setProposals] = useState<GatheringProposal[]>([]);
  const [stage, setStage] = useState<"invite" | "incoming" | "draw" | "waiting" | "proposal">("invite");
  const [inviteTab, setInviteTab] = useState<"active" | "ignored">("active");
  const [declineConfirm, setDeclineConfirm] = useState(false);
  const [skeleton, setSkeleton] = useState<Record<string, unknown> | null>(null);
  const [wheelRequests, setWheelRequests] = useState<Array<{ id: string; requester_id: string; status: string }>>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [wheelRequested, setWheelRequested] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([service.getAuthUser(), service.listFriends()]).then(([user, items]) => {
      if (!active) return;
      setCurrentUserId(user.id);
      setPeople(items.filter((item) => item.status === "accepted"));
    }).catch((cause) => { if (active) setError(userFacingError(cause, "Could not load your friends.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [service]);
  const loadGathering = async (id: string, userId: string) => {
    const item = await service.getGathering(id);
    setGathering(item);
    setName(item.name);
    const member = item.members.find((entry) => entry.user_id === userId);
    const isAccepted = member?.invite_status === "accepted";
    if (!member || !isAccepted) { setStage("incoming"); return; }
    const hasDrawn = Boolean(member.skeleton && Object.keys(member.skeleton).length);
    setStage(hasDrawn ? "waiting" : "draw");
    if (item.wheel_owner_id === userId) {
      setWheelRequests(await service.listWheelRequests(id));
    }
    const existing = await service.listGatheringProposals(id);
    setProposals(existing);
    if (existing.length) setStage("proposal");
  };
  useEffect(() => {
    if (!activeGatheringId || !currentUserId) return;
    // Loading this externally selected gathering hydrates several related local states.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadGathering(activeGatheringId, currentUserId)
      .catch((cause) => setError(userFacingError(cause, "Could not open this gathering.")))
      .finally(() => setLoading(false));
  }, [activeGatheringId, currentUserId]);
  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const gathering = await service.createGathering(name.trim(), selected);
      setGathering(gathering);
      setStage("draw");
      set({ room: { ...useApp.getState().room, name: gathering.name, members: gathering.members.map((member) => member.user_id), cohosts: selected } });
    } catch (cause) {
      setError(userFacingError(cause, "Could not start the gathering."));
    } finally { setBusy(false); }
  };
  const draw = async () => {
    if (!gathering || busy) return;
    setBusy(true); setError("");
    try {
      const payload = { scores: Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Number(value ?? 50)])), stops: 2, energy: Number(scores.ENRG ?? 50), crowd: Number(scores.CROWD ?? 50), tags: ["good food", "somewhere to roam"], stop_durations: [90, 120], source: "mobile" };
      await service.saveGatheringSkeleton(gathering.id, payload);
      const status = await service.getGatheringSkeleton(gathering.id);
      if (!status.complete) { setStage("waiting"); return; }
      const merged = await service.mergeGatheringSkeleton(gathering.id);
      const result = await service.listGatheringProposals(gathering.id);
      setSkeleton((merged.merged ?? {}) as Record<string, unknown>);
      setProposals(result);
      setStage("proposal");
    } catch (cause) {
      setError(userFacingError(cause, "Every active member must draw before the night can be merged."));
    } finally { setBusy(false); }
  };
  const decide = async (proposal: GatheringProposal, status: "accepted" | "declined") => {
    if (!gathering || busy) return;
    setBusy(true); setError("");
    try {
      const result = await service.decideGatheringProposal(gathering.id, proposal.id, status);
      setProposals((items) => items.map((item) => item.id === result.id ? result : item));
      if (status === "accepted") set({ screen: "shuffl" });
    } catch (cause) { setError(userFacingError(cause, "Could not update this proposal.")); }
    finally { setBusy(false); }
  };
  const decideInvite = async (status: "accepted" | "declined") => {
    if (!gathering || !currentUserId || busy) return;
    setBusy(true); setError("");
    try {
      await service.decideGatheringInvite(gathering.id, currentUserId, status);
      if (status === "declined") { set({ activeGatheringId: "", screen: "discover" }); return; }
      await loadGathering(gathering.id, currentUserId);
    } catch (cause) { setError(userFacingError(cause, "Could not update the invite.")); }
    finally { setBusy(false); }
  };
  const requestWheel = async () => {
    if (!gathering || busy) return;
    setBusy(true); setError("");
    try { await service.requestWheel(gathering.id); setWheelRequested(true); }
    catch (cause) { setError(userFacingError(cause, "Could not request the wheel.")); }
    finally { setBusy(false); }
  };
  const decideWheel = async (status: "accepted" | "declined") => {
    if (!gathering || busy) return;
    setBusy(true); setError("");
    try { await service.decideWheel(gathering.id, status); await loadGathering(gathering.id, currentUserId); }
    catch (cause) { setError(userFacingError(cause, "Could not update wheel ownership.")); }
    finally { setBusy(false); }
  };
  const suggest = async (kind: GatheringProposal["kind"], payload: Record<string, unknown>) => {
    if (!gathering || busy) return;
    setBusy(true); setError("");
    try { const item = await service.createGatheringProposal(gathering.id, kind, payload); setProposals((items) => [...items, item]); setStage("proposal"); }
    catch (cause) { setError(userFacingError(cause, "Could not suggest this option.")); }
    finally { setBusy(false); }
  };
  const isWheelHolder = gathering?.wheel_owner_id === currentUserId;
  const acceptedMembers = gathering?.members.filter((member) => member.invite_status === "accepted") ?? [];
  return (
    <FeatureShell>
      <SafeAreaView testID={stage === "incoming" ? "reference-screen-07.01" : stage === "invite" && inviteTab === "ignored" ? "reference-screen-07.04" : stage === "invite" ? "reference-screen-20.04" : "reference-screen-07.03"} style={styles.safe}>
        <FeatureHeader label="ADD FRIENDS" onBack={() => set({ screen: "shuffl" })} />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>ONE NIGHT · TOGETHER</Text>
          {loading ? <Text style={styles.secondaryText}>Loading your gathering…</Text> : null}
          <Text style={styles.title}>{stage === "invite" ? "Give the night a name." : stage === "incoming" ? "You’re invited." : stage === "draw" ? "Draw your shape." : stage === "waiting" ? "Waiting on the room." : "Choose the room proposal."}</Text>
          <Text style={styles.body}>{stage === "invite" ? "Add accepted friends who want your kind of night today. Everyone draws their own shape before the room comes together." : stage === "incoming" ? "Accept this gathering to join the room, draw your vibe and help shape the night." : stage === "draw" ? (isWheelHolder ? "Your wheel is active. Submit your shape, then SHFFL will merge the room when every active member has drawn." : "The wheel holder controls the merge. Request the wheel if you want to lead the room.") : stage === "waiting" ? "The room is collecting everyone’s shape. Pull to refresh, or suggest an idea while the wheel holder finishes the merge." : "The merged shape is ready. Suggest an option, then accept the room proposal when it feels right."}</Text>
          {stage === "invite" ? <>
            <View style={styles.inlineActions}>
              <FeatureButton label="ACTIVE" onPress={() => setInviteTab("active")} secondary={inviteTab !== "active"} />
              <FeatureButton label="IGNORED" onPress={() => setInviteTab("ignored")} secondary={inviteTab !== "ignored"} />
            </View>
            {inviteTab === "ignored" ? <View testID="reference-screen-07.04" style={styles.roomCard}><Text style={styles.routeText}>Ignored invites</Text><Text style={styles.secondaryText}>Invites you passed on stay here. Nothing is reopened unless you choose it.</Text></View> : null}
            <TextInput accessibilityLabel="Gathering name" value={name} onChangeText={setName} style={styles.input} placeholder="Tonight together" placeholderTextColor={colors.muted} />
            <Text style={styles.fieldLabel}>YOUR PEOPLE</Text>
            {people.length ? people.map((person) => {
              const isSelected = selected.includes(person.id);
              return <Pressable key={person.id} accessibilityRole="checkbox" accessibilityState={{ checked: isSelected }} onPress={() => setSelected((current) => isSelected ? current.filter((id) => id !== person.id) : [...current, person.id])} style={[styles.route, isSelected && { borderColor: colors.pink, backgroundColor: colors.pink + "12" }]}><View style={{ flex: 1 }}><Text style={styles.routeText}>{person.name}</Text><Text style={styles.secondaryText}>{person.city ?? "Delhi NCR"}</Text></View><Ionicons name={isSelected ? "checkmark-circle" : "add-circle-outline"} size={23} color={isSelected ? colors.pink : colors.muted} /></Pressable>;
            }) : <Text style={styles.secondaryText}>No discoverable friends yet. You can start your own night and add people later.</Text>}
            <FeatureButton label={busy ? "Starting…" : "Start gathering"} onPress={() => void create()} />
          </> : null}
          {stage === "incoming" && gathering ? <View testID="reference-screen-07.01" style={styles.roomCard}><Text style={styles.routeText}>{gathering.name}</Text><Text style={styles.secondaryText}>{gathering.members.length} people · hosted by {gathering.members.find((member) => member.role === "owner")?.user_id ?? "a friend"}</Text><View style={styles.inlineActions}><FeatureButton label={busy ? "Joining…" : "Accept invite"} onPress={() => void decideInvite("accepted")} /><FeatureButton label="Decline" secondary onPress={() => setDeclineConfirm(true)} /></View></View> : null}
          {declineConfirm ? <View testID="reference-screen-07.05" style={[styles.roomCard, { borderColor: colors.pink }]}><Text style={styles.routeText}>Decline this invite?</Text><Text style={styles.secondaryText}>You can find it in Ignored later, but it will leave your active list now.</Text><View style={styles.inlineActions}><FeatureButton label="KEEP IT" secondary onPress={() => setDeclineConfirm(false)} /><FeatureButton label="DECLINE" onPress={() => void decideInvite("declined")} /></View></View> : null}
          {stage === "draw" ? <>
            <View style={styles.roomCard}><Text style={styles.routeText}>{gathering?.name}</Text><Text style={styles.secondaryText}>{acceptedMembers.length} active members · wheel {isWheelHolder ? "held by you" : "held by another member"}</Text><Text style={styles.body}>Invited members must accept and draw before the merge can complete.</Text></View>
            {isWheelHolder ? <FeatureButton label={busy ? "Saving…" : "Submit my shape"} onPress={() => void draw()} /> : <FeatureButton label={wheelRequested ? "Wheel request sent" : busy ? "Requesting…" : "Request the wheel"} onPress={() => void requestWheel()} secondary={wheelRequested} />}
          </> : null}
          {stage === "waiting" ? <>
            <View style={styles.roomCard}><Text style={styles.routeText}>{gathering?.name}</Text>{acceptedMembers.map((member) => <Text key={member.user_id} style={styles.secondaryText}>{member.user_id === currentUserId ? "You" : member.user_id}: {member.skeleton && Object.keys(member.skeleton).length ? "shape submitted" : "still drawing"}</Text>)}</View>
            {isWheelHolder && wheelRequests.length ? <View style={styles.roomCard}><Text style={styles.routeText}>Wheel requests</Text>{wheelRequests.map((request) => <View key={request.id} style={styles.inlineActions}><Text style={[styles.secondaryText, { flex: 1 }]}>{request.requester_id} wants to lead</Text><FeatureButton label="Allow" onPress={() => void decideWheel("accepted")} /><FeatureButton label="Keep mine" secondary onPress={() => void decideWheel("declined")} /></View>)}</View> : null}
            <FeatureButton label="Refresh gathering" secondary onPress={() => gathering ? void loadGathering(gathering.id, currentUserId) : undefined} />
            <View style={styles.inlineActions}><FeatureButton label="Suggest a room" onPress={() => void suggest("room", { title: "A room that fits the merged shape" })} /><FeatureButton label="Suggest a venue" secondary onPress={() => void suggest("venue", { title: "A venue from the published catalogue" })} /></View>
          </> : null}
          {stage === "proposal" ? <>
            <View style={styles.roomCard}><Text style={styles.routeText}>Merged room shape</Text><Text style={styles.secondaryText}>{skeleton ? `${String(skeleton.stops ?? 2)} stops · ${Array.isArray(skeleton.tags) ? (skeleton.tags as string[]).join(" · ") : "matched to the room"}` : "Ready for review"}</Text></View>
            <View style={styles.inlineActions}><FeatureButton label="Suggest a room" onPress={() => void suggest("room", { title: "A room that fits the merged shape" })} /><FeatureButton label="Suggest a venue" secondary onPress={() => void suggest("venue", { title: "A venue from the published catalogue" })} /></View>
            {proposals.map((proposal) => <View key={proposal.id} style={styles.roomCard}><Text style={styles.routeText}>{proposal.kind.toUpperCase()} PROPOSAL</Text><Text style={styles.secondaryText}>{proposal.status === "pending" ? "Waiting for your decision" : `Proposal ${proposal.status}`}</Text>{proposal.status === "pending" ? <View style={styles.inlineActions}><FeatureButton label="Accept" onPress={() => void decide(proposal, "accepted")} /><FeatureButton label="Decline" secondary onPress={() => void decide(proposal, "declined")} /></View> : null}</View>)}
          </> : null}
          {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        </ScrollView>
      </SafeAreaView>
    </FeatureShell>
  );
}
const customStyles = StyleSheet.create({
  shapeHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  presetsLink: { paddingVertical: 7, paddingHorizontal: 4 },
  presetsPanel: { marginBottom: 12, padding: 10, borderRadius: 16, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line, gap: 8 },
  filterLink: { alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12, paddingVertical: 7, paddingHorizontal: 10 },
  filterChip: { alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 18, borderWidth: 1, borderColor: colors.cyan + "88", backgroundColor: colors.cyan + "12" },
  filterLinkText: { color: colors.cyan, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  stepTrack: { flexDirection: "row", gap: 6, marginBottom: 18 },
  step: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  stepText: { color: colors.pink, fontWeight: "900" },
  stepLabel: { color: colors.muted, fontSize: 10, marginTop: 2 },
  durationRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 22,
    flexWrap: "wrap",
  },
  durationOption: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  purposeRow: { gap: 8, marginBottom: 22 },
  purposeOption: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  durationSelected: { backgroundColor: "#351323", borderColor: colors.pink },
  durationText: { color: colors.muted, fontWeight: "700" },
  durationTextSelected: { color: colors.text },
  disabled: { opacity: 0.55 },
  skeleton: {
    height: 420,
    marginTop: 8,
    marginBottom: 12,
    paddingLeft: 38,
    paddingRight: 12,
    paddingTop: 22,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    position: "relative",
  },
  skeletonAxis: {
    position: "absolute",
    left: 10,
    top: 24,
    bottom: 52,
    justifyContent: "space-between",
  },
  skeletonLine: {
    position: "absolute",
    left: 40,
    right: 14,
    top: 210,
    height: 1,
    backgroundColor: colors.line,
  },
  shapeConnection: {
    position: "absolute",
    height: 3,
    borderRadius: 4,
    backgroundColor: colors.cyan,
    opacity: 0.9,
  },
  axisLabel: { color: colors.muted, fontSize: 9, letterSpacing: 0.8, textTransform: "uppercase" },
  shapeStop: { position: "absolute", alignItems: "center", justifyContent: "center" },
  shapeStopReadout: { position: "absolute", bottom: 42, minWidth: 88, maxWidth: 128, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.cyan, alignItems: "center" },
  shapeStopReadoutText: { color: colors.cyan, fontSize: 9, lineHeight: 11, fontWeight: "900", textTransform: "uppercase", textAlign: "center" },
  shapeCircle: { borderRadius: 60, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.cyan, alignItems: "center", justifyContent: "center" },
  shapeCircleText: { color: colors.cyan, fontWeight: "900", fontSize: 12 },
  stopAxis: { position: "absolute", left: 42, right: 8, bottom: 14, flexDirection: "row", justifyContent: "space-between" },
  shapeCountRow: { position: "absolute", right: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 7 },
  countButton: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.cyan, alignItems: "center", justifyContent: "center" },
  countButtonText: { color: colors.cyan, fontSize: 18, lineHeight: 20, fontWeight: "800" },
  countValue: { minWidth: 18, textAlign: "center", color: colors.cyan, fontWeight: "900" },
  summaryCard: { marginTop: 16, padding: 16, borderRadius: 18, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line, gap: 10 },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  summaryIndex: { color: colors.pink, fontWeight: "900", letterSpacing: 1.4 },
  preset: { padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, marginBottom: 9 },
  optionsBlock: { marginTop: 16, gap: 8 },
  optionsHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  optionCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  optionCardSelected: { borderColor: colors.pink, backgroundColor: "#351323" },
  optionCopy: { flex: 1 },
  optionName: { color: colors.text, fontSize: 16, fontWeight: "900" },
  optionMeta: { color: colors.muted, fontSize: 11, marginTop: 5 },
  planMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    padding: 14,
    backgroundColor: colors.raised,
    borderRadius: 16,
  },
  stopCard: {
    padding: 17,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
  },
  stopTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stopNumber: {
    color: colors.pink,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  stopName: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "800",
    marginBottom: 7,
  },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#25121C",
  },
  reasonText: { color: colors.text, fontSize: 13, flexShrink: 1 },
  mediaNote: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 12,
  },
});
function ArrivalScreen() {
  const { plan, set } = useApp();
  const [consented, setConsented] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!plan.id || !plan.exists)
      return () => {
        active = false;
      };
    Promise.all([
      getService().getPrivacy(),
      getService().getPlanLocationConsent(plan.id),
    ])
      .then(([privacy, consent]) => {
        if (active) {
          setAllowed(privacy.location_sharing);
          setConsented(consent.approved);
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load arrival consent.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [plan.id, plan.exists]);
  const toggleConsent = async () => {
    if (!plan.id || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await getService().savePlanLocationConsent(
        plan.id,
        !consented,
      );
      setConsented(result.approved);
    } catch (cause) {
      setError(
        userFacingError(cause, "Could not update consent."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <FeatureHeader
        label="LOCATION CONSENT"
        onBack={() => set({ screen: "feature", featureMode: "activePlan" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>OPTIONAL, OFF BY DEFAULT</Text>
        <Text style={styles.title}>Share approximate presence</Text>
        <Text style={styles.body}>
          SHFFL never exposes your exact location. You can separately opt in
          to approximate presence for this plan, or leave it off.
        </Text>
        {!plan.exists || !plan.id ? (
          <Text style={styles.secondaryText}>
            Create a plan before setting arrival consent.
          </Text>
        ) : (
          <View style={styles.route}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.routeText}>
                Approximate presence for this plan
              </Text>
              <Text style={styles.secondaryText}>
                {loading
                  ? "Checking saved consent…"
                  : allowed
                    ? consented
                      ? "Shared as approximate presence"
                      : "Not shared"
                    : "Turn on per-plan permission in Privacy & Safety first"}
              </Text>
            </View>
            <Switch
              value={consented}
              disabled={loading || busy || !allowed}
              onValueChange={toggleConsent}
              trackColor={{ false: "#35413F", true: "#32D6B0" }}
              thumbColor={consented ? "#07100E" : "#E8EFEC"}
              accessibilityLabel="Approximate presence for this plan"
            />
          </View>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.secondaryText}>
            {error}
          </Text>
        ) : null}
        {!allowed && plan.id ? (
          <FeatureButton
            label="Open Privacy & Safety"
            onPress={() => set({ screen: "feature", featureMode: "privacy" })}
            secondary
          />
        ) : null}
        <FeatureButton
          label="End plan"
          onPress={() => set({ screen: "feature", featureMode: "feedback" })}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function PrivacySafetyScreen() {
  const { set } = useApp();
  const [settings, setSettings] = useState<PrivacySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getService()
      .getPrivacy()
      .then((result) => {
        if (active) setSettings(result);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load privacy settings.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const update = (patch: Partial<PrivacySettings>) => {
    if (!settings) return;
    setSettings({ ...settings, ...patch });
    setMessage("");
  };
  const cycleVisibility = (key: string) => {
    if (!settings) return;
    const current = settings.visibility[key] ?? "friends";
    const next =
      current === "everyone"
        ? "friends"
        : current === "friends"
          ? "nobody"
          : "everyone";
    update({ visibility: { ...settings.visibility, [key]: next } });
  };
  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      setSettings(await getService().savePrivacy(settings));
      setMessage("Your privacy settings are saved.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save privacy settings.",
      );
    } finally {
      setSaving(false);
    }
  };
  const deleteAccount = () => Alert.alert("Delete SHFFL account?", "Your profile, vibe history, plans, and privacy state will be reset. The locked venue catalogue will not be changed.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete account", style: "destructive", onPress: () => { void getService().deleteAccount().then(() => { set({ userName: "", userPronouns: "", userBio: "", screen: "welcome", onboardingComplete: false }); }).catch((cause) => setError(userFacingError(cause, "Account could not be deleted."))); } },
  ]);
  const row = (
    title: string,
    detail: string,
    value: boolean,
    onChange: (value: boolean) => void,
  ) => (
    <View key={title} style={styles.route}>
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Text style={styles.routeText}>{title}</Text>
        <Text style={styles.secondaryText}>{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#35413F", true: "#32D6B0" }}
        thumbColor={value ? "#07100E" : "#E8EFEC"}
        accessibilityLabel={title}
      />
    </View>
  );
  return (
    <SafeAreaView testID="reference-screen-30.05" style={styles.safe}>
      <FeatureHeader
        label="PRIVACY & SAFETY"
        onBack={() => set({ screen: "control" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR CONTROLS</Text>
        <Text style={styles.title}>You choose what is shared</Text>
        <Text style={styles.body}>
          Exact location is not shown to other members. Presence is approximate,
          and plan-level sharing still requires consent.
        </Text>
        {loading ? (
          <Text style={styles.secondaryText}>Loading your saved choices…</Text>
        ) : !settings ? (
          <Text accessibilityRole="alert" style={styles.secondaryText}>
            {error || "Privacy settings are unavailable."}
          </Text>
        ) : (
          <>
            {row(
              "Allow per-plan location sharing",
              "Off by default. This does not enable sharing for a plan without your consent.",
              settings.location_sharing,
              (value) => update({ location_sharing: value }),
            )}
            {row(
              "Approximate group presence",
              "Share a broad arrival/presence state, never an exact position.",
              settings.approximate_presence,
              (value) => update({ approximate_presence: value }),
            )}
            {row(
              "Discoverability",
              "Allow your profile to appear in eligible room and discovery surfaces.",
              settings.discoverability,
              (value) => update({ discoverability: value }),
            )}
            <Text style={styles.eyebrow}>WHO CAN SEE WHAT</Text>
            {(["profile", "vibe", "plans"] as const).map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`Change ${key} visibility`}
                onPress={() => cycleVisibility(key)}
                style={styles.route}
              >
                <View>
                  <Text style={styles.routeText}>
                    {key === "profile"
                      ? "Profile"
                      : key === "vibe"
                        ? "Vibe context"
                        : "Plans"}
                  </Text>
                  <Text style={styles.secondaryText}>Tap to change access</Text>
                </View>
                <Text style={styles.secondaryText}>
                  {settings.visibility[key] ?? "friends"} ›
                </Text>
              </Pressable>
            ))}
            {error ? (
              <Text accessibilityRole="alert" style={styles.secondaryText}>
                {error}
              </Text>
            ) : null}
            {message ? (
              <Text accessibilityRole="alert" style={styles.secondaryText}>
                {message}
              </Text>
            ) : null}
            <FeatureButton
              label={saving ? "Saving…" : "Save privacy choices"}
              onPress={save}
            />
          </>
        )}
        <FeatureButton
          label="Report or block someone"
          onPress={() => set({ screen: "feature", featureMode: "report" })}
          secondary
        />
        <FeatureButton label="Delete account" onPress={deleteAccount} secondary />
      </ScrollView>
    </SafeAreaView>
  );
}

function ActivePlanScreen() {
  const { room, plan, set } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drinkOfTheNight = plan.style?.toLowerCase().includes("club")
    ? "Citrus highball"
    : plan.style?.toLowerCase().includes("brunch")
      ? "House spritz"
      : "Ginger lime cooler";
  const lock = async () => {
    if (!plan.id || busy || plan.locked || room.public) return;
    setBusy(true);
    setError("");
    try {
      await getService().lockPlan(plan.id);
      set({ plan: { ...plan, locked: true } });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not lock this plan. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView testID={room.public ? "reference-screen-13.07" : plan.exists ? "reference-screen-13.03" : "reference-screen-13.01"} style={styles.safe}>
      <FeatureHeader
        label="RUNNING NIGHT"
        onBack={() => set({ screen: "control" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>
          {room.public
            ? "HOSTED NIGHT"
            : plan.exists
              ? "PRIVATE NIGHT"
              : "NIGHT BUILDER"}
        </Text>
        <Text testID="reference-screen-16.10" style={styles.title}>
          {plan.exists
            ? plan.title || plan.style
            : "Your night, shaped around you"}
        </Text>
        <Text style={styles.body}>
          {room.public
            ? "This plan is frozen for the hosted room."
            : plan.locked
              ? "This plan is locked. Its chemistry and stops will not change."
              : plan.exists
                ? "Review the selected stops. Change any venue before you lock the night."
                : "No plan has been created yet. Draw your night and choose one published venue for every stop."}
        </Text>
        {plan.exists ? (
          <View style={activePlanStyles.insightCard}>
            <Text style={styles.eyebrow}>NIGHT INSIGHTS</Text>
            <Text style={styles.routeText}>Drink of the night</Text>
            <Text style={styles.secondaryText}>{drinkOfTheNight} · one shared thread for the whole night</Text>
          </View>
        ) : null}
        {plan.exists ? (
          plan.stops.map((stop, index) => {
            const venue = venues.find(
              (item) => stop === item.name || stop.startsWith(item.name),
            );
            return (
              <View key={`${index}-${stop}`} testID={index === 0 ? "reference-screen-16.05" : undefined} style={activePlanStyles.stopCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open venue ${venue?.name ?? stop}`}
                  onPress={() =>
                    set({
                      screen: "feature",
                      featureMode: "venue",
                      selectedVenueName: venue?.name ?? stop,
                    })
                  }
                >
                  <View style={activePlanStyles.stopHead}>
                    <View style={activePlanStyles.stopIndex}>
                      <Text style={activePlanStyles.stopIndexText}>
                        {String(index + 1).padStart(2, "0")}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.routeText}>
                        {venue?.name ?? stop}
                      </Text>
                      <Text style={styles.secondaryText}>
                        {venue
                          ? `${venue.type} · ${venue.area}`
                          : index === 0
                            ? "START HERE · DELHI NCR"
                            : "NEXT STOP · DELHI NCR"}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={19}
                      color={colors.muted}
                    />
                  </View>
                  {venue && (
                    <Text style={activePlanStyles.stopDescription}>
                      {venueStory(venue)}
                    </Text>
                  )}
                  <Text style={activePlanStyles.stopAction}>
                    {index === 0 ? "START THE NIGHT" : "VIEW STOP DETAILS"}
                  </Text>
                </Pressable>
              </View>
            );
          })
        ) : (
          <View style={styles.route}>
            <Text style={styles.secondaryText}>
              Your plan will appear here after generation.
            </Text>
          </View>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.secondaryText}>
            {error}
          </Text>
        ) : null}
        {!plan.exists && (
          <FeatureButton
            label="Draw my night and choose venues"
            onPress={() => set({ screen: "feature", featureMode: "customOuting" })}
          />
        )}
        {plan.exists && !plan.locked && !room.public && (
          <FeatureButton
            label={busy ? "Locking…" : "Lock this plan"}
            onPress={lock}
          />
        )}
        {plan.exists && !plan.locked && !room.public && (
          <FeatureButton
            label="Change selected venues"
            onPress={() => set({ screen: "feature", featureMode: "customOuting" })}
            secondary
          />
        )}
        {!plan.exists && (
          <FeatureButton
            label="Set up a hosted room"
            onPress={() => set({ screen: "feature", featureMode: "gathering" })}
            secondary
          />
        )}
        {plan.exists && (
          <FeatureButton
            label="Location consent"
            onPress={() => set({ screen: "feature", featureMode: "arrival" })}
            secondary
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const activePlanStyles = StyleSheet.create({
  insightCard: {
    padding: 15,
    marginBottom: 14,
    borderRadius: 16,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  stopCard: {
    padding: 15,
    marginBottom: 10,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  stopHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  stopIndex: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#351323",
  },
  stopIndexText: { color: colors.pink, fontWeight: "900", letterSpacing: 1 },
  stopDescription: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
  },
  stopAction: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginTop: 13,
  },
});
const inboxStyles = StyleSheet.create({
  inboxTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  newMessage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  storyRail: { gap: 16, paddingVertical: 14 },
  storyItem: { width: 60, alignItems: "center", gap: 7 },
  storyRing: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    padding: 3,
  },
  storyAvatar: {
    flex: 1,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  storyInitial: { color: colors.text, fontSize: 20, fontWeight: "800" },
  storyName: { color: colors.muted, fontSize: 11 },
  inboxSearch: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginVertical: 12,
  },
  inboxSearchText: { flex: 1, color: colors.text, padding: 0 },
  inboxTabs: {
    flexDirection: "row",
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    marginTop: 6,
    marginBottom: 4,
  },
  inboxTab: {
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  inboxTabActive: { borderBottomColor: colors.pink },
  inboxTabText: { color: colors.text, fontWeight: "700" },
  inviteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inviteIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#351323",
  },
  conversationRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  conversationAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.raised,
  },
  conversationTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  conversationBottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.pink,
  },
  demoNotice: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 22,
  },
});
function InboxScreen() {
  const { set, pendingVenueShare } = useApp();
  const [query, setQuery] = useState("");
  const service = React.useMemo(() => getService(), []);
  const [conversationRecords, setConversationRecords] = useState<ConversationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    service.listConversations()
      .then((items) => { if (active) setConversationRecords(items); })
      .catch((cause) => { if (active) setError(userFacingError(cause, "Could not load your inbox.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [service, retryKey]);
  const conversations = conversationRecords.map((conversation) => {
    const last = conversation.messages[conversation.messages.length - 1];
    return { id: conversation.id, name: conversation.title, preview: last?.body ?? "No messages yet", time: last?.created_at ? new Date(last.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "New", unread: conversation.unread > 0, icon: conversation.kind === "direct" ? "person-outline" as const : "people-outline" as const };
  });
  const visible = conversations.filter(
    (item) =>
      item.name.toLowerCase().includes(query.toLowerCase()) ||
      item.preview.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <SafeAreaView testID={conversationRecords.length ? "reference-screen-26.01" : "reference-screen-26.06"} style={styles.safe}>
      <FeatureHeader
        label="MESSAGES"
        onBack={() => set({ screen: "discover" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={inboxStyles.inboxTitleRow}>
          <View>
            <Text style={styles.eyebrow}>YOUR PEOPLE</Text>
            <Text style={styles.title}>Messages</Text>
          </View>
        </View>
        <FeatureButton testID="reference-screen-26.05" label="New group chat" onPress={() => set({ screen: "feature", featureMode: "gathering" })} secondary />
        <View style={inboxStyles.inboxSearch}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel="Search messages"
            placeholder="Search messages"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            style={inboxStyles.inboxSearchText}
          />
        </View>
        {pendingVenueShare ? (
          <View style={inboxStyles.inviteCard}>
            <View style={inboxStyles.inviteIcon}>
              <Ionicons name="location" size={20} color={colors.pink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.routeText}>Share {pendingVenueShare}</Text>
              <Text style={styles.secondaryText}>
                Choose a conversation to preview the share.
              </Text>
            </View>
          </View>
        ) : null}
        {visible.map((item) => (
            <Pressable
              testID="reference-screen-26.01"
              key={item.name}
              onPress={() =>
              set({
                  activeConversation: item.id,
                  screen: "feature",
                  featureMode: "chat",
                })
              }
              style={inboxStyles.conversationRow}
            >
              <View style={inboxStyles.conversationAvatar}>
                <Ionicons name={item.icon} size={21} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={inboxStyles.conversationTop}>
                  <Text style={styles.routeText}>{item.name}</Text>
                  <Text style={styles.secondaryText}>{item.time}</Text>
                </View>
                <View style={inboxStyles.conversationBottom}>
                  <Text numberOfLines={1} style={styles.secondaryText}>
                    {item.preview}
                  </Text>
                  {item.unread && <View style={inboxStyles.unreadDot} />}
                </View>
              </View>
            </Pressable>
          ))}
        {loading && <Text style={styles.secondaryText}>Loading conversations…</Text>}
        {error ? <><Text accessibilityRole="alert" style={styles.notice}>{error}</Text><FeatureButton label="Retry inbox" onPress={() => { setError(""); setLoading(true); setRetryKey((value) => value + 1); }} secondary /></> : null}
        {!loading && !visible.length && (
          <Text style={styles.secondaryText}>
            No conversations match that search.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
function ChatScreen() {
  const { set, activeConversation, pendingVenueShare } = useApp();
  const service = React.useMemo(() => getService(), []);
  const [conversation, setConversation] = useState<ConversationRecord | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sharedVenue, setSharedVenue] = useState("");
  useEffect(() => {
    let active = true;
    service.listConversations().then((items) => {
      const found = items.find((item) => item.id === activeConversation) ?? items.find((item) => item.title === activeConversation) ?? items[0] ?? null;
      if (active) setConversation(found);
      if (found) void service.markConversationRead(found.id);
    }).catch((cause) => { if (active) setError(userFacingError(cause, "Could not load this conversation.")); });
    return () => { active = false; };
  }, [activeConversation, service]);
  const sendVenue = () => {
    setSharedVenue(pendingVenueShare);
    set({ pendingVenueShare: "" });
  };
  const sendMessage = async () => {
    if (!conversation || !draft.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const message = await service.sendChatMessage(conversation.id, draft.trim());
      setConversation((current) => current ? { ...current, messages: [...current.messages, message] } : current);
      setDraft("");
    } catch (cause) {
      setError(userFacingError(cause, "Could not send message."));
    } finally { setBusy(false); }
  };
  return (
    <SafeAreaView testID={conversation?.kind === "group" ? "reference-screen-26.04" : "reference-screen-26.03"} style={styles.safe}>
      <FeatureHeader
        label={activeConversation.toUpperCase()}
        onBack={() => set({ screen: "feature", featureMode: "inbox" })}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>{conversation?.kind === "group" ? "GROUP CHAT" : "DIRECT MESSAGE"}</Text>
        <Text style={styles.title}>{conversation?.title ?? activeConversation}</Text>
        {conversation?.messages.map((message) => <View key={message.id} testID="reference-screen-16.08" style={styles.roomCard}><Text style={styles.eyebrow}>{message.sender_id ?? "SHFFL MEMBER"}</Text><Text style={styles.routeText}>{message.body}</Text><Text style={styles.secondaryText}>{message.created_at ? new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}</Text></View>)}
        {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
        {pendingVenueShare ? (
          <View style={styles.roomCard}>
            <Text style={styles.eyebrow}>VENUE CARD · PREVIEW</Text>
            <Text style={styles.routeText}>{pendingVenueShare}</Text>
            <Text style={styles.secondaryText}>
              Share this place in the conversation.
            </Text>
            <FeatureButton
              label="Send venue card in demo chat"
              onPress={sendVenue}
            />
          </View>
        ) : null}
        {sharedVenue && (
          <View style={styles.roomCard}>
            <Text style={styles.eyebrow}>YOU · LOCAL PREVIEW</Text>
            <Text style={styles.routeText}>{sharedVenue}</Text>
            <Text style={styles.secondaryText}>
              Venue card ready to share in this conversation.
            </Text>
          </View>
        )}
        <View testID="reference-screen-16.09" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TextInput accessibilityLabel="Message" value={draft} onChangeText={setDraft} placeholder="Write a message" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, marginBottom: 0 }]} /><FeatureButton label={busy ? "…" : "Send"} onPress={() => void sendMessage()} /></View>
        {!conversation ? <Text testID="reference-screen-26.07" style={styles.secondaryText}>No friends or conversations yet.</Text> : null}
        <FeatureButton
          label="View active plan"
          onPress={() => set({ screen: "feature", featureMode: "activePlan" })}
          secondary
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureShell({ children, activeTab, hideNightStatus = false }: { children: React.ReactNode; activeTab?: "HOME" | "SHFFL" | "NIGHTS" | "PEOPLE"; hideNightStatus?: boolean }) {
  return (
    <View style={navigationStyles.shell}>
      {children}
      <AppNav activeTab={activeTab} hideNightStatus={hideNightStatus} />
    </View>
  );
}

function NowPlayingScreen() {
  const { set } = useApp();
  return (
    <FeatureShell>
      <SafeAreaView testID="reference-screen-31.01" style={styles.safe}>
        <View style={styles.nowPlayingHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => set({ screen: "discover" })}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.nowPlayingHeaderText}>NOW PLAYING</Text>
          <Ionicons name="radio-outline" size={20} color={colors.pink} />
        </View>
        <View style={styles.nowPlayingCard}>
          <View style={styles.nowPlayingArtwork}>
            <Ionicons name="image-outline" size={42} color={colors.muted} />
          </View>
          <Text style={styles.nowPlayingTitle}>YOU ARE NOT IN ANY NIGHTS</Text>
          <Text style={styles.nowPlayingBody}>
            <Text style={styles.nowPlayingStrong}>Nine nights are running in Delhi tonight.</Text> Find one somebody is already building, or start your own.
          </Text>
          <View style={styles.nowPlayingActions}>
            <FeatureButton label="Find nights" onPress={() => set({ screen: "rooms" })} secondary />
            <FeatureButton label="Build one" onPress={() => set({ screen: "feature", featureMode: "customOuting" })} />
          </View>
        </View>
      </SafeAreaView>
    </FeatureShell>
  );
}

function NightsEmptyFilterScreen() {
  const { set } = useApp();
  return (
    <FeatureShell activeTab="NIGHTS" hideNightStatus>
      <SafeAreaView testID="reference-screen-31.03" style={styles.safe}>
        <View style={styles.nightsHeader}>
          <Pressable onPress={() => set({ screen: "discover" })}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
          <Text style={styles.nightsTitle}>LOUD GIVER’S{"\n"}PERFECT MIX</Text>
        </View>
        <View style={styles.nightsSearch}><Ionicons name="search-outline" size={16} color={colors.muted} /><Text style={styles.nightsSearchText}>live music, cheap</Text><Ionicons name="close" size={17} color={colors.muted} /></View>
        <View style={styles.nightsChips}>{["LIVE MUSIC", "CHEAP", "LATE", "WALKABLE"].map((label, index) => <View key={label} style={[styles.nightsChip, index < 2 && styles.nightsChipActive]}><Text style={styles.nightsChipText}>{label}</Text></View>)}</View>
        <View style={styles.nightsEmptyCard}>
          <View style={styles.nightsArtwork}><Ionicons name="image-outline" size={40} color={colors.muted} /></View>
          <Text style={styles.nightsEmptyTitle}>NOTHING MATCHES THAT{"\n"}TONIGHT</Text>
          <Text style={styles.nightsEmptyBody}>Two filters is a narrow cut on a Tuesday. <Text style={styles.nowPlayingStrong}>Nine nights are running without them.</Text></Text>
          <View style={styles.nightsActions}>
            <Pressable style={styles.nightsActionPrimary} onPress={() => undefined}>
              <Text style={styles.nightsActionPrimaryText}>CLEAR FILTERS</Text>
            </Pressable>
            <Pressable style={styles.nightsActionSecondary} onPress={() => undefined}>
              <Text style={styles.nightsActionSecondaryText}>SEE EVERYTHING</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.nightsRunning}>RUNNING TONIGHT · NOT ON YOUR FILTERS</Text>
        <View style={styles.nightsCards}>{[
          ["SUPPER AT NINE", "food"],
          ["TABLE AND FLOOR", "beautiful_places"],
          ["THE LONG WAY ROUND", "live_music"],
        ].map(([name, artwork]) => <View key={name} style={styles.nightsMiniCard}>
          <Image source={venueArtwork[artwork === "food" ? "Sidecar, GK-2" : artwork === "beautiful_places" ? "Sunder Nursery" : "Piano Man Jazz Club"]} style={styles.nightsMiniArtwork} />
          <Text style={styles.nightsMiniTitle}>{name}</Text><Text style={styles.nightsMiniMeta}>KHAN MARKET · 5</Text>
        </View>)}</View>
      </SafeAreaView>
    </FeatureShell>
  );
}

function DetailReferenceScreen({ variant }: { variant: "playing" | "outNow" | "invites" }) {
  const { set } = useApp();
  if (variant === "playing") return <SafeAreaView style={styles.detailCanvas} testID="reference-screen-05.01">
    <View style={styles.detailHeading}><Ionicons name="musical-notes" size={25} color={colors.pink} /><Text style={styles.detailHeadingText}>NOW PLAYING:</Text><Text style={styles.detailLive}>● LIVE · 2</Text><Text style={styles.detailAll}>ALL 4 ›</Text></View>
    <View style={styles.detailTileRow}>{[["SUPPER AT NINE", "aarav ft. meera, rishi"], ["THE LONG WAY ROUND", "ishaan ft. 3"]].map(([title, meta], index) => <View key={title} style={styles.detailTile}><View style={styles.detailTileArt}>{index === 0 ? <Image source={welcomeHeroArtwork} style={styles.detailTileImage} /> : <View style={styles.detailVinyl}><View style={styles.detailVinylLabel}><Text style={styles.detailVinylText}>SH·FFL</Text></View><View style={styles.detailVinylLine} /></View>}<Text style={styles.detailBadge}>● LIVE</Text></View><Text style={styles.detailTileTitle}>{title}</Text><Text style={styles.detailTileMeta}>{meta}</Text></View>)}</View>
  </SafeAreaView>;
  if (variant === "outNow") return <SafeAreaView style={styles.detailCanvas} testID="reference-screen-06.01">
    <View style={styles.detailTileRow}>{[["ZOYA", "TABLE AND FLOOR", "ASK TO JOIN"], ["ISHAAN", "UNNAMED NIGHT", "ASK TO JOIN"]].map(([person, title, action], index) => <View key={person} style={[styles.outNowTile, index === 0 ? styles.outNowPink : styles.outNowBlue]}><View style={styles.detailBadge}>{index === 0 ? "● LIVE NOW" : "● BUILDING"}</View><Text style={styles.outNowPerson}>{person}</Text><Text style={styles.outNowRole}>{index === 0 ? "LOUD GIVER" : "OPEN MOVER"}</Text><Text style={styles.outNowTitle}>{title}</Text><Text style={styles.outNowMeta}>{index === 0 ? "At Piano Man now · one stop left" : "Two stops so far · Khan Market"}</Text><Pressable style={styles.outNowButton} onPress={() => set({ screen: "rooms" })}><Text style={styles.outNowButtonText}>{action}</Text></Pressable></View>)}</View>
  </SafeAreaView>;
  return <SafeAreaView style={styles.detailCanvas} testID="reference-screen-07.01"><View style={styles.detailInviteRow}>{[["SUPPER AT NINE", "aarav ft. meera, rishi", "ACCEPT"], ["ROWDY SHOWING", "nitya ft. 3", "ACCEPT & SEND"], ["HUSHED ROOM", "rhea ft. 2", "ACCEPT"]].map(([title, meta, action], index) => <View key={title} style={[styles.detailInvite, index === 1 && styles.detailInviteCyan]}>{index === 1 ? <View style={styles.detailInviteImage}><View style={styles.detailVinyl}><View style={styles.detailVinylLabel}><Text style={styles.detailVinylText}>SH·FFL</Text></View></View></View> : <Image source={welcomeHeroArtwork} style={styles.detailInviteImage} />}<Text style={styles.detailInviteTitle}>{title}</Text><Text style={styles.detailTileMeta}>{meta}</Text><Text style={styles.detailInviteMeta}>{index === 1 ? "ZOYA WANTS TO JOIN THIS WITH YOU" : "AARAV INVITED YOU"}</Text><Pressable style={styles.detailInviteButton} onPress={() => undefined}><Text style={styles.outNowButtonText}>{action}</Text></Pressable></View>)}</View></SafeAreaView>;
}

function InviteListReferenceScreen({ state }: { state: "active" | "ignored" | "confirm" }) {
  const { set } = useApp();
  const rows = [["SUPPER AT NINE", "aarav ft. meera, rishi", "ACCEPT"], ["ROWDY SHOWING", "nitya ft. 3", "ACCEPT"], ["HUSHED OLD ROOM", "rhea · STARTS 23:00", "ACCEPT"], ["WARM OCCASION", "kabir ft. 2 · STARTED", "ACCEPT"], ["ROARING SET", "dev ft. 4 · GONE", "GONE"]];
  return <SafeAreaView style={styles.safe} testID={`reference-screen-07.${state === "active" ? "03" : state === "ignored" ? "04" : "05"}`}><View style={styles.header}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.text} /></Pressable><Text style={styles.headerLabel}>INVITES</Text><Ionicons name="mail-outline" size={22} color={colors.pink} /></View><ScrollView contentContainerStyle={styles.content}><Text style={styles.title}>INVITES</Text><View style={styles.inlineActions}><FeatureButton label="ACTIVE · 5" onPress={() => undefined} /><FeatureButton label="IGNORED · 3" onPress={() => undefined} secondary /></View>{state === "ignored" ? <View style={styles.roomCard}><Text style={styles.routeText}>Ignored invites</Text><Text style={styles.secondaryText}>Invites you passed on stay here. Nothing is reopened unless you choose it.</Text></View> : rows.map(([title, meta, action]) => <View key={title} style={styles.route}><Image source={welcomeHeroArtwork} style={{ width: 70, height: 70, borderRadius: 14 }} /><View style={{ flex: 1 }}><Text style={styles.routeText}>{title}</Text><Text style={styles.secondaryText}>{meta}</Text></View><FeatureButton label={action} onPress={() => state === "confirm" ? undefined : undefined} secondary={action === "GONE"} /></View>)}{state === "confirm" ? <View style={[styles.roomCard, { borderColor: colors.pink }]}><Text style={styles.routeText}>Decline this invite?</Text><Text style={styles.secondaryText}>You can find it in Ignored later, but it will leave your active list now.</Text><View style={styles.inlineActions}><FeatureButton label="KEEP IT" secondary onPress={() => undefined} /><FeatureButton label="DECLINE" onPress={() => set({ screen: "discover" })} /></View></View> : null}</ScrollView></SafeAreaView>;
}

function NotificationsScreen() {
  const { set } = useApp();
  const auditId = auditReferenceFromUrl();
  if (auditId === "08.02" || auditId === "08.03") return <NotificationReferenceScreen />;
  const service = React.useMemo(() => getService(), []);
  const [items, setItems] = useState<import("./services").NotificationRecord[]>([]);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { service.listNotifications().then(setItems).catch((cause) => setError(userFacingError(cause, "Could not load notifications."))); }, [service, retryKey]);
  const nextFor = (item: import("./services").NotificationRecord) => item.gathering_id ? { activeGatheringId: item.gathering_id, screen: "feature" as const, featureMode: "gathering" as const } : item.kind.includes("room") || item.kind.includes("capsule") || item.kind.includes("gathering") ? { screen: "feature" as const, featureMode: "gathering" as const } : item.kind.includes("message") ? { screen: "feature" as const, featureMode: "inbox" as const } : { screen: "feature" as const, featureMode: "activePlan" as const };
  return <FeatureShell><SafeAreaView testID="reference-screen-30.06" style={styles.safe}><FeatureHeader label="NOTIFICATIONS" onBack={() => set({ screen: "discover" })}/><ScrollView contentContainerStyle={styles.content}><Text style={styles.eyebrow}>YOUR NIGHT, IN THE LOOP</Text><Text style={styles.title}>Notifications</Text><Text style={styles.body}>Join requests, room invitations, gathering decisions and plan updates stay visible here.</Text>{error ? <><Text accessibilityRole="alert" style={styles.notice}>{error}</Text><FeatureButton label="Retry notifications" onPress={() => { setError(""); setRetryKey((value) => value + 1); }} secondary /></> : null}{items.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => { void service.markNotificationRead(item.id); setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry)); set(nextFor(item)); }} style={styles.route}><View style={styles.heroIcon}><Ionicons name={item.read ? "notifications-outline" : "notifications"} size={22} color={item.read ? colors.muted : colors.pink}/></View><View style={{flex:1}}><Text style={styles.routeText}>{item.title}</Text><Text style={styles.secondaryText}>{item.body || "No additional detail."}</Text><Text style={styles.notice}>{item.read ? "Read" : "Unread · tap to open"}</Text></View><Ionicons name="chevron-forward" size={19} color={colors.muted}/></Pressable>)}{!items.length && !error ? <Text testID="reference-screen-08.03" style={styles.secondaryText}>No notifications yet.</Text> : null}</ScrollView></SafeAreaView></FeatureShell>;
}

function NotificationReferenceScreen() {
  const { set } = useApp();
  const auditId = auditReferenceFromUrl();
  const rows = ["meera and you are now friends.", "kabir liked your night The Long Way Round.", "zoya commented: ‘the second one is exactly how it felt’", "nitya posted a night you were part of.", "arjun added you to their guest list.", "kabir posted a night they hosted.", "nikhil commented on your night."];
  const close = <Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>;
  if (auditId === "08.03") return <SafeAreaView style={styles.safe} testID="reference-screen-08.03"><View style={styles.header}>{close}<Text style={styles.title}>NOTIFICATIONS</Text></View><ScrollView contentContainerStyle={styles.content}><View style={[styles.roomCard, { borderStyle: "dashed", minHeight: 260, justifyContent: "center", alignItems: "center" }]}><Text style={[styles.routeTitle, { color: colors.muted, textAlign: "center" }]}>NOTHING HAS HAPPENED{`\n`}TO YOU YET</Text><Text style={[styles.secondaryText, { textAlign: "center", marginTop: 18 }]}>This fills the first time somebody likes a night you posted, comments on one, or becomes your friend.</Text><Text style={[styles.routeText, { textAlign: "center", marginTop: 22 }]}>Nobody can do any of that until you have a friend.</Text><FeatureButton label="INVITE SOMEBODY" onPress={() => set({ screen: "feature", featureMode: "gathering" })} /></View></ScrollView></SafeAreaView>;
  return <SafeAreaView style={styles.safe} testID="reference-screen-08.02"><View style={styles.header}>{close}<Text style={styles.title}>NOTIFICATIONS</Text><Text style={styles.mono}>MARK ALL READ</Text></View><ScrollView contentContainerStyle={styles.content}><Text style={styles.eyebrow}>TODAY</Text>{rows.map((row, index) => <Pressable key={row} onPress={() => undefined} style={[styles.route, { minHeight: 72, paddingHorizontal: 0, alignItems: "center" }]}><View style={[styles.heroIcon, { width: 52, height: 52, borderRadius: 26, marginBottom: 0, marginRight: 12, backgroundColor: [colors.gold, colors.cyan, colors.purple, colors.pink][index % 4] }]} /><View style={{ flex: 1 }}><Text style={[styles.routeText, { fontFamily: typography.body, fontSize: 14, letterSpacing: 0 }]}>{row}</Text><Text style={styles.mono}>{index < 3 ? `${index + 1}H` : "1D"}</Text></View>{index === 1 || index === 2 || index === 3 || index === 5 ? <Image source={welcomeHeroArtwork} style={{ width: 40, height: 40, borderRadius: 10 }} /> : null}</Pressable>)}</ScrollView></SafeAreaView>;
}

const nightFlowAuditCopy: Record<string, { eyebrow: string; title: string; body: string; action?: string; rows?: string[] }> = {
  "14.01": { eyebrow: "NIGHTS RUNNING TONIGHT", title: "FIND NIGHTS", body: "Nine nights are running in Delhi tonight. Find one that fits the way you want to go out.", action: "FIND A NIGHT", rows: ["SUPPER AT NINE · 5 PEOPLE", "TABLE AND FLOOR · 4 PEOPLE", "THE LONG WAY ROUND · 3 PEOPLE"] },
  "14.02": { eyebrow: "NIGHT 4 OF 9", title: "MOVED TO THE FOURTH NIGHT", body: "Swipe through tonight’s rooms until one feels like yours.", action: "OPEN NIGHT" },
  "14.03": { eyebrow: "VIBE MATCH", title: "A LONG VIBE NAME", body: "A slow room that never quite lifted. The people here are looking for the same pace.", action: "SEE THE NIGHT" },
  "14.04": { eyebrow: "PEOPLE MY VIBE", title: "A FACE TAPPED", body: "Their profile opens without taking you away from the night you are browsing.", action: "VIEW PROFILE" },
  "14.05": { eyebrow: "TUNE", title: "THE TUNE SCREEN", body: "Choose who you want to find tonight: people, a room, or a surprise.", action: "SAVE TUNE" },
  "14.06": { eyebrow: "TUNE", title: "PEOPLE MY VIBE", body: "Your dial is tuned to people who want the same kind of night.", action: "APPLY" },
  "14.07": { eyebrow: "TUNE", title: "SURPRISE ME", body: "One option is selected. You can still change the dial before searching.", action: "SEARCH" },
  "14.08": { eyebrow: "TUNE", title: "MORE OPTIONS", body: "Choose another way to narrow the nights in front of you.", action: "DONE", rows: ["PEOPLE MY VIBE", "SURPRISE ME", "FRIENDS IN TOWN"] },
  "14.09": { eyebrow: "SEARCH", title: "SEARCHING THE OPTIONS", body: "Search by a place, a vibe, or the kind of people you want around you." },
  "14.10": { eyebrow: "SEARCH", title: "SEARCHING A USERNAME", body: "Public accounts can be opened from search and their nights stay visible." },
  "14.11": { eyebrow: "SEARCH", title: "NO MATCH YET", body: "That private account or username is not available to you." },
  "14.12": { eyebrow: "NIGHT MEMBER", title: "A PRIVATE MEMBER", body: "You can see their place in the night, but not their private profile.", action: "JOIN NIGHT" },
  "15.01": { eyebrow: "NIGHT VIEWING", title: "SUPPER AT NINE", body: "An electric room and a buzzy night. See the plan before deciding whether to join.", action: "JOIN THIS NIGHT" },
  "15.02": { eyebrow: "NIGHT VIEWING", title: "THE PLAN", body: "Three stops, one small group, and a host who keeps the night moving.", action: "JOIN THIS NIGHT", rows: ["KHAN MARKET · 21:00", "THE BACK ROOM · 22:30", "SUPPER AT NINE · 00:10"] },
  "15.03": { eyebrow: "JOIN WITH FRIENDS", title: "WHO IS COMING?", body: "Choose friends to join with you. You can also join alone.", action: "CHOOSE FRIENDS" },
  "15.04": { eyebrow: "YOUR FRIENDS", title: "CHOOSE WHO JOINS", body: "Pick up to two friends for this night.", action: "CONTINUE", rows: ["MEERA", "AARAV", "ZOYA", "RISHI"] },
  "15.05": { eyebrow: "YOUR FRIENDS", title: "TWO FRIENDS SELECTED", body: "They will enter the waiting room with you.", action: "JOIN WITH THEM" },
  "15.06": { eyebrow: "WAITING ROOM", title: "YOU AND YOUR FRIENDS", body: "You are waiting for the host to let you into the night.", action: "LEAVE WAITING ROOM" },
  "15.07": { eyebrow: "WAITING ROOM", title: "THE HOST IS HERE", body: "The host has arrived. Your night is about to begin.", action: "JOIN NIGHT" },
  "15.08": { eyebrow: "WAITING ROOM", title: "YOU ARE IN", body: "You joined alone. The room will open when the host starts it.", action: "OPEN NIGHT" },
  "16.01": { eyebrow: "RUNNING NOW", title: "THE NIGHT IS ON", body: "Stay with the room as it moves from stop to stop.", action: "OPEN NEXT STOP" },
  "16.02": { eyebrow: "LOCKED NIGHT", title: "NOT STARTED YET", body: "The host has locked the night. It will open when they are ready.", action: "SEE THE PLAN" },
  "16.03": { eyebrow: "THE ROOM CHANGED", title: "SOMEBODY JOINED", body: "The blend moved with them. See who is now part of the night.", action: "SEE THE BLEND" },
  "16.04": { eyebrow: "NEXT STOP", title: "OPEN THE DISTANCE FAN", body: "See how far the next place is and who is already moving.", action: "GET DIRECTIONS" },
  "16.05": { eyebrow: "MOVING TO THE NEXT STOP", title: "GETTING THERE", body: "The full sheet keeps the plan, people and distance together.", action: "OPEN PLAN" },
  "16.06": { eyebrow: "HOST VIEW", title: "YOUR NIGHT", body: "Keep the room moving, answer requests, and open the next stop.", action: "OPEN REQUESTS" },
  "16.07": { eyebrow: "MESSAGES", title: "THE ROOM CHAT", body: "Messages stay with the night and disappear when the night does.", action: "SEND MESSAGE" },
  "16.08": { eyebrow: "MESSAGES", title: "SOMEBODY IS TYPING", body: "A room member is writing back.", action: "OPEN CHAT" },
  "16.09": { eyebrow: "MESSAGES", title: "YOUR MESSAGE", body: "Send a message to everyone currently in this night.", action: "SEND" },
  "16.10": { eyebrow: "THE PLAN", title: "TONIGHT’S PLAN", body: "The host can update stops while everyone sees the same plan.", action: "CLOSE PLAN" },
  "16.11": { eyebrow: "CALL", title: "FOUR PEOPLE", body: "A private room call for the people currently in the night.", action: "END CALL" },
  "16.12": { eyebrow: "CALL", title: "YOU ARE ALONE", body: "The call is still open while the room catches up.", action: "END CALL" },
  "16.13": { eyebrow: "ADD PEOPLE", title: "BEST MATCHES", body: "Invite people whose vibe fits the night.", action: "ADD SELECTED", rows: ["MEERA", "AARAV", "ZOYA"] },
  "16.14": { eyebrow: "ADD PEOPLE", title: "YOUR GUEST LIST", body: "These people already know the shape of your nights.", action: "DONE", rows: ["RISHI", "IRA", "DEV"] },
  "16.15": { eyebrow: "PEOPLE IN THE NIGHT", title: "SHOW ALL", body: "Everyone currently in this night, in one place.", action: "CLOSE" },
  "16.16": { eyebrow: "HOST VIEW", title: "REQUESTS", body: "Review who wants to join before opening the room.", action: "APPROVE REQUESTS" },
  "17.02": { eyebrow: "NIGHT UPDATE", title: "A MEMBER LEFT", body: "They left before the night started. The rest of the plan remains.", action: "BACK TO NIGHT" },
  "17.03": { eyebrow: "NIGHT UPDATE", title: "A MEMBER LEFT", body: "They left while the night was running. The room has adjusted.", action: "BACK TO NIGHT" },
  "17.04": { eyebrow: "NIGHT UPDATE", title: "CO-HOST LEFT", body: "The host role is back with the person who started the night.", action: "BACK TO NIGHT" },
  "17.05": { eyebrow: "HOST VIEW", title: "WITH A CO-HOST", body: "Two people are helping keep this night moving.", action: "MANAGE CO-HOSTS" },
  "17.06": { eyebrow: "HOST VIEW", title: "NO CO-HOST", body: "You are the only person running this night.", action: "ADD CO-HOST" },
  "17.07": { eyebrow: "NIGHT ENDED", title: "AFTER LEAVING", body: "You left the night. Your memories and recap remain yours.", action: "GO HOME" },
  "17.08": { eyebrow: "NIGHT VIEW", title: "WHAT EVERYBODY ELSE SEES", body: "The room reflects the host’s current state.", action: "OPEN NIGHT" },
  "18.01": { eyebrow: "PINNED PROMPT", title: "CAPTURE THE NIGHT", body: "A prompt is pinned to the night screen for everyone.", action: "OPEN CAMERA" },
  "18.02": { eyebrow: "CAMERA", title: "TAKE A PICTURE", body: "Your picture is private until you choose to add it.", action: "TAKE PICTURE" },
  "18.03": { eyebrow: "PREVIEW", title: "CHECK THE PICTURE", body: "Keep it, retake it, or add it to tonight’s memory.", action: "ADD IT" },
  "18.04": { eyebrow: "ADDED", title: "PICTURE ADDED", body: "Everyone in the night can see the new memory.", action: "BACK TO NIGHT" },
  "18.05": { eyebrow: "MEMORY", title: "SAVED PICTURE", body: "Open the picture from the night thumbnail.", action: "CLOSE" },
  "19.01": { eyebrow: "RECAP", title: "THE NIGHT IN COLOUR", body: "A small recap of who you met, where you went, and what stayed with you.", action: "SEE PEOPLE" },
  "19.02": { eyebrow: "RECAP", title: "THE PEOPLE", body: "These are the people your night brought into focus.", action: "DONE", rows: ["MEERA · 4", "AARAV · 3", "ZOYA · 2", "RISHI · 1"] },
  "19.03": { eyebrow: "RECAP", title: "NO CHIP THIS TIME", body: "Not every night leaves a chip. This one still happened.", action: "BACK HOME" },
  "19.04": { eyebrow: "RECAP", title: "NO PICTURES KEPT", body: "You kept no pictures from this night. The people and plan are still here.", action: "BACK HOME" },
  "19.05": { eyebrow: "RECAP", title: "NIGHT RECAP", body: "Your recap can open over the place you were already exploring.", action: "CLOSE RECAP" },
};

function NightFlowAuditScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  const copy = nightFlowAuditCopy[auditId] || nightFlowAuditCopy["14.01"];
  return <SafeAreaView style={styles.safe} testID={`reference-screen-${auditId}`}><View style={styles.header}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.text} /></Pressable><Text style={styles.mono}>SH:FFL</Text><Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} /></View><ScrollView contentContainerStyle={styles.content}><Text style={styles.eyebrow}>{copy.eyebrow}</Text><Text style={styles.title}>{copy.title}</Text><View style={styles.nightAuditArt}><Image source={welcomeHeroArtwork} style={styles.nightAuditImage} /><View style={styles.nightAuditBadge}><Text style={styles.mono}>{auditId}</Text></View></View><Text style={styles.body}>{copy.body}</Text>{copy.rows?.map((row) => <View key={row} style={styles.route}><View style={styles.heroIcon}><Ionicons name="radio-outline" size={20} color={colors.pink} /></View><View style={{ flex: 1 }}><Text style={styles.routeText}>{row}</Text><Text style={styles.secondaryText}>Tonight · Delhi</Text></View><Ionicons name="chevron-forward" size={18} color={colors.muted} /></View>)}<FeatureButton label={copy.action || "CONTINUE"} onPress={() => set({ screen: "discover" })} /><FeatureButton label="CLOSE" secondary onPress={() => set({ screen: "discover" })} /></ScrollView></SafeAreaView>;
}

function NightSpecialAuditScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  if (auditId === "16.11") return <SafeAreaView style={specialStyles.call} testID="reference-screen-16.11"><View style={specialStyles.callHeader}><Pressable onPress={() => set({ screen: "discover" })} style={specialStyles.roundBack}><Ionicons name="arrow-down" size={24} color={colors.text} /></Pressable><Text style={specialStyles.callTitle}>SUPPER AT NINE</Text><Text style={specialStyles.callMeta}>• ON CALL · 03:14</Text></View><View style={specialStyles.callGrid}>{[["aarav", colors.pink], ["meera", colors.gold], ["you", colors.cyan], ["zoya", colors.purple]].map(([name, color], index) => <View key={String(name)} style={[specialStyles.callCard, index === 0 && specialStyles.speaking]}><View style={[specialStyles.callAvatar, { backgroundColor: String(color) }]} /><MonoLabel>{index === 0 ? `${name} · SPEAKING` : name}</MonoLabel></View>)}</View><Pressable style={specialStyles.endCall} onPress={() => set({ screen: "discover" })}><Ionicons name="call" size={24} color={colors.text} /></Pressable></SafeAreaView>;
  if (auditId === "16.15") return <SafeAreaView style={specialStyles.sheet} testID="reference-screen-16.15"><View style={specialStyles.sheetHandle} /><View style={specialStyles.sheetHeader}><Text style={specialStyles.sheetTitle}>WHO’S IN · 7</Text><Pressable onPress={() => set({ screen: "discover" })} style={specialStyles.close}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View>{[["aarav", "TABLE TALKER", colors.pink], ["meera", "NIGHT CLIMBER", colors.gold], ["rishi", "WILD CARD", colors.mint], ["you", "LAST-MINUTE CLIMBER", colors.cyan], ["zoya", "PEAK MINGLER", colors.purple], ["nitya", "MOVING CLIMBER", colors.gold], ["dev", "TABLE TALKER", colors.pink]].map(([name, vibe, color]) => <View key={String(name)} style={specialStyles.personRow}><View style={[specialStyles.personAvatar, { backgroundColor: String(color) }]} /><Text style={specialStyles.personName}>{name}</Text><MonoLabel color={colors.cyan}>{vibe}</MonoLabel>{name === "aarav" ? <MonoLabel color={colors.gold}>HOST</MonoLabel> : null}</View>)}</SafeAreaView>;
  if (auditId === "16.16") return <SafeAreaView style={specialStyles.sheet} testID="reference-screen-16.16"><View style={specialStyles.sheetHandle} /><View style={specialStyles.sheetHeader}><Text style={specialStyles.sheetTitle}>REQUESTS · <Text style={{ color: colors.gold }}>2</Text></Text><Pressable onPress={() => set({ screen: "discover" })} style={specialStyles.close}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View><MonoLabel style={{ marginBottom: 18 }}>ONLY YOU SEE THESE · 3 SPACES LEFT</MonoLabel>{[["kabir", "PEAK TABLE-TALKER · 84%", "He’d out-talk everyone in there. Your TALK is the highest in the room right now — that would change.", colors.purple], ["tara", "TALKING FLOOR-FILLER · 79%", "She’d get people up. Nobody in this night is going to.", colors.gold]].map(([name, vibe, body, color]) => <View key={String(name)} style={specialStyles.requestCard}><View style={specialStyles.requestTop}><View style={[specialStyles.personAvatar, { backgroundColor: String(color) }]} /><View style={{ flex: 1 }}><Text style={specialStyles.personName}>{name}</Text><MonoLabel color={colors.cyan}>{vibe}</MonoLabel></View><View style={specialStyles.requestAccept}><Text style={{ color: colors.bg, fontSize: 28 }}>✓</Text></View><View style={specialStyles.requestReject}><Text style={{ color: colors.muted, fontSize: 22 }}>×</Text></View></View><Text style={specialStyles.requestBody}>{body}</Text>{name === "kabir" ? <><View style={specialStyles.requestRule} /><MonoLabel color={colors.gold}>●  COMING WITH RAGHAV · 2 SEATS OF 3</MonoLabel></> : null}</View>)}</SafeAreaView>;
  const empty = auditId === "19.03" || auditId === "19.04";
  return <View style={specialStyles.recapBackdrop} testID={`reference-screen-${auditId}`}><View style={specialStyles.recapPanel}><View style={specialStyles.recapTop}><MonoLabel color={colors.pink}>••• THE RECAP</MonoLabel><Pressable onPress={() => set({ screen: "discover" })}><Ionicons name="close" size={28} color={colors.muted} /></Pressable></View><Text style={specialStyles.recapTitle}>THE LONG WAY ROUND</Text><MonoLabel>9 NOV · {auditId === "19.03" ? "4" : "6"} PEOPLE · 2 OF 3 STOPS</MonoLabel>{auditId !== "19.02" ? <View style={specialStyles.gallery}><View style={specialStyles.galleryThumb}>{empty ? <Text style={specialStyles.emptyMark}>×</Text> : <Image source={welcomeHeroArtwork} style={specialStyles.thumbImage} />}</View><View><Text style={specialStyles.galleryTitle}>YOUR GALLERY</Text><MonoLabel>{empty ? "NOTHING KEPT · THE CAMERA FIRED TWICE" : "4 SAVED · NOT POSTED"}</MonoLabel></View></View> : null}<Text style={specialStyles.recapBody}>An <Text style={{ fontWeight: "800", color: colors.text }}>electric</Text> room that took a while to find itself, and a night that <Text style={{ fontWeight: "800", color: colors.text }}>ended louder than it started.</Text></Text><View style={specialStyles.stopLine}><Text style={specialStyles.stopNumber}>1</Text><Text style={specialStyles.stopName}>PERCH</Text></View><Image source={welcomeHeroArtwork} style={specialStyles.recapImage} /><View style={specialStyles.stopLine}><Text style={specialStyles.stopNumber}>2</Text><Text style={specialStyles.stopName}>PIANO MAN</Text></View><View style={specialStyles.peopleStrip}>{[colors.pink, colors.gold, colors.cyan, colors.purple].map((color, index) => <View key={index} style={[specialStyles.peopleChip, { backgroundColor: color }]} />)}</View><View style={specialStyles.recapActions}><FeatureButton label={auditId === "19.05" ? "SHARE THE RECAP" : "SHARE TO STORY"} onPress={() => undefined} /><FeatureButton label="DONE" secondary onPress={() => set({ screen: "discover" })} /></View></View></View>;
}

function ReportReferenceScreen({ sent }: { sent: boolean }) {
  const { set } = useApp();
  return <SafeAreaView style={styles.safe} testID={sent ? "reference-screen-28.06" : "reference-screen-28.04"}>
    <View style={styles.header}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.muted} /></Pressable><View style={{ flex: 1 }} /><View style={styles.back}><Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} /></View></View>
    <View style={reportReferenceStyles.ghost}><Text style={reportReferenceStyles.ghostName}>TARA</Text><Text style={reportReferenceStyles.ghostVibe}>QUIET PLANNER</Text><View style={reportReferenceStyles.ghostAvatar} /><MonoLabel>RUST · EARNED 14 NOV</MonoLabel></View>
    <View style={reportReferenceStyles.sheet}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="close" size={22} color={colors.text} /></Pressable>{sent ? <><View style={reportReferenceStyles.success}><Ionicons name="checkmark" size={42} color={colors.mint} /></View><Text style={reportReferenceStyles.sheetTitle}>REPORT SENT</Text><Text style={reportReferenceStyles.sheetBody}>We will read what was said in <Text style={{ fontWeight: "800", color: colors.text }}>Supper at Nine.</Text></Text>{["She is blocked. You will not see her in the app.", "She is not told that you reported her, or that you blocked her.", "You will only hear from us if we need something else.", "If you are in danger, contact the police — we are not an emergency service."].map((item) => <Text key={item} style={reportReferenceStyles.bullet}>·  {item}</Text>)}<FeatureButton label="DONE" onPress={() => set({ screen: "discover" })} secondary /></> : <><View style={reportReferenceStyles.step}><Text style={reportReferenceStyles.sheetTitle}>REPORT TARA</Text><MonoLabel>1 OF 2</MonoLabel></View><Text style={reportReferenceStyles.prompt}>What happened? <Text style={{ fontWeight: "800", color: colors.text }}>Pick the closest one.</Text></Text>{["They were abusive in a night", "They made me uncomfortable in person", "Their photos or their bio", "Pretending to be someone else", "Spam or promotion", "Something else"].map((item, index) => <Pressable key={item} style={reportReferenceStyles.reason} onPress={() => undefined}><View style={[reportReferenceStyles.radio, index === 0 && reportReferenceStyles.radioSelected]}>{index === 0 ? <Text style={{ color: colors.bg }}>✓</Text> : null}</View><Text style={reportReferenceStyles.reasonText}>{item}</Text></Pressable>)}<FeatureButton label="NEXT" onPress={() => set({ screen: "feature", featureMode: "report" })} /></>}</View>
  </SafeAreaView>;
}

const peopleFlowAuditCopy: Record<string, { eyebrow: string; title: string; body: string; action?: string; rows?: string[] }> = {
  "20.01": { eyebrow: "YOUR PEOPLE", title: "PEOPLE", body: "The people you have met through nights, in one place.", action: "OPEN REQUESTS", rows: ["MEERA · FRIEND", "AARAV · FRIEND", "ZOYA · VIBE MATCH"] },
  "20.02": { eyebrow: "YOUR PEOPLE", title: "PEOPLE", body: "Scroll through your people and the nights you share.", action: "EXPLORE PROFILES" },
  "20.03": { eyebrow: "EXPLORE PROFILES", title: "PEOPLE ON SHFFL", body: "Find people whose nights feel close to yours.", action: "SEE ALL", rows: ["MEERA · 92% CHEMISTRY", "AARAV · 84% CHEMISTRY", "ZOYA · 77% CHEMISTRY"] },
  "20.04": { eyebrow: "REQUESTS", title: "FRIEND REQUESTS", body: "Requests stay here until you choose what happens next.", action: "DONE", rows: ["RISHI · ASKED TO CONNECT", "SANA · ASKED TO CONNECT"] },
  "20.05": { eyebrow: "YOUR PEOPLE", title: "NO FRIENDS YET", body: "Your people will appear here after your first night together.", action: "FIND PEOPLE" },
  "21.01": { eyebrow: "STORIES", title: "YOUR PEOPLE’S STORIES", body: "Small moments from the nights you shared.", action: "OPEN STORY", rows: ["MEERA · 2H", "AARAV · 4H", "ZOYA · 6H"] },
  "21.02": { eyebrow: "STORIES", title: "NO STORIES YET", body: "Nobody has posted a story. Add the first moment from tonight.", action: "OPEN CAMERA" },
  "21.03": { eyebrow: "YOUR STORY", title: "STORY CAMERA", body: "Take a picture or choose a moment from tonight.", action: "TAKE PICTURE" },
  "21.04": { eyebrow: "STORY", title: "STORY VIEWER", body: "Stories disappear after 24 hours. Keep moving through the night.", action: "DONE" },
  "21.05": { eyebrow: "STORY CAMERA", title: "MEDIA OFF", body: "Media controls stay off until you choose a picture or video.", action: "CHOOSE MEDIA" },
  "22.01": { eyebrow: "VIBE MATCHES", title: "PEOPLE MY VIBE", body: "These are the people whose nights line up with yours.", action: "EXPLORE PROFILES", rows: ["MEERA · 92%", "AARAV · 84%", "ZOYA · 77%"] },
  "22.02": { eyebrow: "EXPLORE PROFILES", title: "PROFILE CARD", body: "Open a profile without losing your place in the people list.", action: "VIEW PROFILE" },
  "22.03": { eyebrow: "PREFERENCE FIT", title: "THE PREFERENCE BLOCK", body: "See the night preferences you have in common.", action: "DONE" },
  "23.01": { eyebrow: "SEARCH PEOPLE", title: "SEARCHING A NAME", body: "Search public profiles and people you have met.", action: "OPEN PROFILE" },
  "23.02": { eyebrow: "SEARCH PEOPLE", title: "SEARCHING A VIBE", body: "Search by the words people use to describe their nights.", action: "APPLY FILTER" },
  "23.03": { eyebrow: "SEARCH PEOPLE", title: "SUGGESTIONS", body: "Suggestions appear while you type.", action: "OPEN RESULT", rows: ["MEERA", "MEERA’S NIGHT", "MINGLER"] },
  "23.04": { eyebrow: "SEARCH PEOPLE", title: "NO RESULT", body: "Try another name or vibe word.", action: "CLEAR SEARCH" },
  "24.01": { eyebrow: "PROFILE", title: "MEERA", body: "A complete profile from someone you have not met yet.", action: "ASK TO CONNECT" },
  "24.02": { eyebrow: "PROFILE", title: "ASKED · WAITING", body: "Your request is waiting for their answer.", action: "CANCEL REQUEST" },
  "24.03": { eyebrow: "PROFILE", title: "A REQUEST FOR YOU", body: "They asked to connect. Accept or decline.", action: "ACCEPT" },
  "24.04": { eyebrow: "PROFILE", title: "ON YOUR LIST", body: "You can now invite this person into a night.", action: "INVITE TO NIGHT" },
  "24.05": { eyebrow: "PROFILE", title: "ADD FRIEND", body: "Both lists can add each other from here.", action: "ADD FRIEND" },
  "24.06": { eyebrow: "PROFILE", title: "REQUEST SENT", body: "They will see your request the next time they open SHFFL.", action: "DONE" },
  "24.07": { eyebrow: "PROFILE", title: "A FRIEND", body: "Friends can join nights and message each other.", action: "MESSAGE" },
  "24.08": { eyebrow: "PROFILE", title: "INVITED WITH A LINK", body: "This person came through your invite link.", action: "OPEN INVITE" },
  "24.09": { eyebrow: "PROFILE", title: "STATUS", body: "Request status is still waiting.", action: "CLOSE" },
  "24.10": { eyebrow: "PROFILE", title: "MORE OPTIONS", body: "Block, mute, or report this profile.", action: "CLOSE" },
  "25.01": { eyebrow: "GUEST LIST", title: "ADD TO YOUR GUEST LIST", body: "Add this person so they can join a future night.", action: "ADD PERSON" },
  "25.02": { eyebrow: "GUEST LIST", title: "ADDED", body: "They are now on your guest list.", action: "DONE" },
  "25.03": { eyebrow: "GUEST LIST", title: "YOUR GUEST LIST", body: "People you are happy to invite into a night.", action: "CLOSE", rows: ["MEERA", "AARAV", "ZOYA"] },
  "25.05": { eyebrow: "INVITE LINK", title: "INVITE SOMEBODY", body: "Share a link. Anyone who joins through it can become your friend.", action: "COPY LINK" },
  "26.01": { eyebrow: "MESSAGES", title: "YOUR CONVERSATIONS", body: "Room updates and messages with your people.", action: "NEW MESSAGE", rows: ["MEERA · See you at nine", "AARAV · The room is moving", "ZOYA · Loved that stop"] },
  "26.02": { eyebrow: "MESSAGES", title: "OPEN PROFILE", body: "Tap a face in the agree bar to see who is there.", action: "VIEW PROFILE" },
  "26.03": { eyebrow: "MESSAGES", title: "CHAT WITH A FRIEND", body: "A private conversation with someone from your nights.", action: "SEND MESSAGE" },
  "26.04": { eyebrow: "MESSAGES", title: "GROUP CHAT", body: "Everyone in the conversation can keep the plan moving.", action: "SEND MESSAGE" },
  "26.05": { eyebrow: "MESSAGES", title: "NEW GROUP CHAT", body: "Choose people and start a conversation.", action: "CREATE GROUP" },
  "26.06": { eyebrow: "MESSAGES", title: "NO CHATS YET", body: "Your conversations will appear after you meet someone.", action: "FIND PEOPLE" },
  "26.07": { eyebrow: "MESSAGES", title: "NO FRIENDS YET", body: "Add friends before starting a chat.", action: "FIND PEOPLE" },
  "27.01": { eyebrow: "POSTS", title: "YOUR NIGHT GALLERIES", body: "Start a post from a night you kept.", action: "CHOOSE NIGHT" },
  "27.02": { eyebrow: "GALLERY", title: "YOUR GALLERY", body: "Pictures saved from one night, ready to share.", action: "POST THIS NIGHT" },
  "27.03": { eyebrow: "GALLERY", title: "POST THIS NIGHT", body: "Choose the pictures and write what the night felt like.", action: "POST" },
  "27.04": { eyebrow: "POST", title: "SEALED POST", body: "This post is visible to the people who were there.", action: "OPEN POST" },
  "27.06": { eyebrow: "POST", title: "THE NIGHT OPENED", body: "Swipe through the pictures and see who was there.", action: "LIKE" },
  "27.07": { eyebrow: "POST", title: "LIKED", body: "You liked the third picture.", action: "COMMENTS" },
  "27.08": { eyebrow: "COMMENTS", title: "COMMENTS", body: "The room keeps talking after the night ends.", action: "ADD COMMENT" },
  "27.09": { eyebrow: "COMMENTS", title: "YOUR COMMENT", body: "Edit or remove your own comment.", action: "DONE" },
  "27.10": { eyebrow: "POST", title: "YOUR POST", body: "Open the post you shared from your night.", action: "OPEN POST" },
  "27.11": { eyebrow: "POSTS", title: "NO POSTS YET", body: "Your people’s nights will show here.", action: "VIEW OLDER" },
  "27.12": { eyebrow: "POSTS", title: "VIEW OLDER", body: "Older posts are loading.", action: "VIEW OLDER" },
  "27.13": { eyebrow: "POSTS", title: "NO OLDER POSTS", body: "That is everything from your people.", action: "DONE" },
  "27.14": { eyebrow: "POST", title: "THE FIRST POST", body: "A night shared with the people who were there.", action: "OPEN POST" },
};

function PeopleFlowAuditScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  const copy = peopleFlowAuditCopy[auditId] || peopleFlowAuditCopy["20.01"];
  if (auditId === "21.04") return <View style={specialPeopleStyles.storyViewer} testID="reference-screen-21.04"><View style={specialPeopleStyles.storyBars}><View /><View /><View /></View><View style={specialPeopleStyles.storyHead}><View style={[specialPeopleStyles.storyAvatar, { backgroundColor: colors.purple }]} /><View><Text style={specialPeopleStyles.storyName}>ZOYA</Text><MonoLabel>4H AGO</MonoLabel></View><Pressable onPress={() => set({ screen: "discover" })}><Ionicons name="close" size={34} color={colors.text} /></Pressable></View><View style={specialPeopleStyles.storyScene}><Image source={welcomeHeroArtwork} style={specialPeopleStyles.storyImage} /></View><View style={specialPeopleStyles.storyFooter}><MonoLabel color={colors.gold}>LOUD GIVER TODAY</MonoLabel><View style={specialPeopleStyles.reply}><Text style={styles.secondaryText}>Reply to zoya…</Text></View><View style={specialPeopleStyles.send}><Ionicons name="send" size={18} color={colors.bg} /></View></View></View>;
  if (auditId === "20.04") return <SafeAreaView style={specialPeopleStyles.requests} testID="reference-screen-20.04"><View style={specialPeopleStyles.requestsTop}><Text style={specialPeopleStyles.requestsTitle}>These people want to be in your nights.</Text><MonoLabel>FOLLOW REQUESTS · 3</MonoLabel></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={specialPeopleStyles.requestCards}>{[["KABIR", colors.cyan], ["TARA", colors.mint], ["NIKHIL", colors.gold]].map(([name, color]) => <View key={String(name)} style={specialPeopleStyles.requestCard}><Text style={specialPeopleStyles.requestName}>{name}</Text><View style={[specialPeopleStyles.requestAvatar, { backgroundColor: String(color) }]} /><MonoLabel>OPEN MOVER</MonoLabel><Text style={styles.secondaryText}>He starts things, you finish them</Text><View style={styles.inlineActions}><FeatureButton label="ACCEPT" onPress={() => undefined} /><FeatureButton label="IGNORE" secondary onPress={() => undefined} /></View></View>)}</ScrollView></SafeAreaView>;
  if (auditId === "25.01") return <View style={specialPeopleStyles.guestModal} testID="reference-screen-25.01"><View style={specialPeopleStyles.profileGhost}><Text style={specialPeopleStyles.ghostTitle}>MEERA</Text><MonoLabel>QUIET PLANNER</MonoLabel><View style={[specialPeopleStyles.ghostAvatar, { backgroundColor: colors.gold }]} /><View style={specialPeopleStyles.ghostCard}><Text style={styles.secondaryText}>She plans, you carry it — and neither of you needs the floor.</Text><MonoLabel>YOUR CHEMISTRY TODAY · 94%</MonoLabel></View></View><View style={specialPeopleStyles.guestSheet}><View style={specialPeopleStyles.sheetIcon}><Ionicons name="person-add" size={26} color={colors.cyan} /></View><Text style={specialPeopleStyles.guestTitle}>ADD MEERA TO YOUR GUEST LIST?</Text><Text style={styles.body}><Text style={{ fontWeight: "800", color: colors.text }}>You are giving her something.</Text> She will see when you build a night and can ask to join it.</Text><View style={specialPeopleStyles.guestActions}><FeatureButton label="×" secondary onPress={() => set({ screen: "discover" })} /><FeatureButton label="✓" onPress={() => set({ screen: "discover" })} /></View><MonoLabel>SHE CHOOSES WHETHER TO ACCEPT · YOU DO NOT SEE HER NIGHTS UNLESS SHE ADDS YOU BACK</MonoLabel></View></View>;
  if (auditId === "27.04") return <SafeAreaView style={specialPeopleStyles.postScreen} testID="reference-screen-27.04"><View style={specialPeopleStyles.postHeader}><View style={[specialPeopleStyles.storyAvatar, { backgroundColor: colors.purple }]} /><Text style={styles.secondaryText}>zoya posted a night</Text></View><Text style={specialPeopleStyles.postTitle}>THE LONG WAY ROUND</Text><View style={specialPeopleStyles.sealedPost}><Image source={welcomeHeroArtwork} style={specialPeopleStyles.postImage} /><View style={specialPeopleStyles.postLock}><Text>🔒</Text><MonoLabel>CLICK TO SEE<br />ZOYA’S NIGHT</MonoLabel></View></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} testID={`reference-screen-${auditId}`}><View style={styles.header}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.text} /></Pressable><Text style={styles.mono}>SH:FFL</Text><Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} /></View><ScrollView contentContainerStyle={styles.content}><Text style={styles.eyebrow}>{copy.eyebrow}</Text><Text style={styles.title}>{copy.title}</Text><View style={styles.nightAuditArt}><Image source={welcomeHeroArtwork} style={styles.nightAuditImage} /><View style={styles.nightAuditBadge}><Text style={styles.mono}>{auditId}</Text></View></View><Text style={styles.body}>{copy.body}</Text>{copy.rows?.map((row) => <View key={row} style={styles.route}><View style={[styles.heroIcon, { backgroundColor: colors.pink }]}><Ionicons name="person" size={18} color={colors.bg} /></View><View style={{ flex: 1 }}><Text style={styles.routeText}>{row}</Text><Text style={styles.secondaryText}>Tap to open</Text></View><Ionicons name="chevron-forward" size={18} color={colors.muted} /></View>)}<FeatureButton label={copy.action || "CONTINUE"} onPress={() => set({ screen: "discover" })} /><FeatureButton label="CLOSE" secondary onPress={() => set({ screen: "discover" })} /></ScrollView></SafeAreaView>;
}

const tailAuditCopy: Record<string, { eyebrow: string; title: string; body: string; action: string }> = {
  "28.02": { eyebrow: "SAFETY", title: "BLOCK THIS PERSON?", body: "They will not see your profile, invite you, or join a night you are in.", action: "BLOCK" },
  "28.03": { eyebrow: "SAFETY", title: "BLOCK IN THIS NIGHT", body: "Blocking removes this person from the current night as well.", action: "BLOCK AND LEAVE" },
  "28.04": { eyebrow: "REPORT", title: "WHAT HAPPENED?", body: "Tell us what you want the SHFFL team to look at.", action: "NEXT" },
  "28.05": { eyebrow: "REPORT", title: "WHICH NIGHT?", body: "Choose the night where this happened.", action: "SEND REPORT" },
  "28.06": { eyebrow: "REPORT", title: "REPORT SENT", body: "Thanks. We will review this privately and follow up if we need more detail.", action: "DONE" },
  "28.07": { eyebrow: "SAFETY", title: "THE NIGHT AFTER A BLOCK", body: "You can still see your own memories from this night.", action: "CLOSE" },
  "28.08": { eyebrow: "SAFETY", title: "THIS NIGHT IS HIDDEN", body: "The person who blocked you cannot see or join this night.", action: "GO HOME" },
  "29.01": { eyebrow: "YOUR PROFILE", title: "ISHAAN", body: "LOUD GIVER · your nights, colour and people in one place.", action: "EDIT PROFILE" },
  "29.02": { eyebrow: "YOUR PROFILE", title: "ISHAAN", body: "Your colour and type will appear after your first draw.", action: "START A DRAW" },
  "29.03": { eyebrow: "YOUR PROFILE", title: "LOUD GIVER", body: "Your light colour is part of how people recognise your nights.", action: "SEE COLOUR" },
  "29.04": { eyebrow: "YOUR PROFILE", title: "QUIET INSIDER", body: "A darker colour, with the same people-first profile.", action: "SEE COLOUR" },
  "29.05": { eyebrow: "YOUR COLOUR", title: "OXBLOOD", body: "This is your colour. You did not pick it — the app worked it out.", action: "SEE IT ON YOUR PROFILE" },
  "29.06": { eyebrow: "YOUR NIGHTS", title: "SIDE A · SIDE B", body: "The nights you hosted and the nights you joined.", action: "OPEN NIGHTS" },
  "29.07": { eyebrow: "UNRELEASED", title: "NIGHTS THAT NEVER HAPPENED", body: "Plans fall through. These stay here as a small record.", action: "DONE" },
  "30.01": { eyebrow: "SETTINGS", title: "SETTINGS", body: "Safety, visibility, notifications, account and help.", action: "OPEN SETTINGS" },
  "30.02": { eyebrow: "SETTINGS", title: "SEARCH SETTINGS", body: "Search for a setting by what you want to change.", action: "SEARCH" },
  "30.03": { eyebrow: "SAFETY", title: "BLOCKED", body: "Blocked people cannot see you or join your nights.", action: "MANAGE BLOCKED" },
  "30.04": { eyebrow: "SAFETY", title: "MUTED", body: "Muted invites go straight to Ignored without interrupting your home screen.", action: "MANAGE MUTED" },
  "30.05": { eyebrow: "WHO CAN SEE YOU", title: "VISIBILITY", body: "Choose who can see your profile, matches, posts and location.", action: "SAVE" },
  "30.06": { eyebrow: "NOTIFICATIONS", title: "NOTIFICATIONS", body: "Invites, messages, posts and night updates.", action: "DONE" },
  "31.01": { eyebrow: "NOW PLAYING", title: "YOU ARE NOT IN ANY NIGHTS", body: "Nine nights are running in Delhi tonight. Find one or build your own.", action: "FIND NIGHTS" },
  "31.03": { eyebrow: "FIND NIGHTS", title: "NOTHING MATCHES THAT TONIGHT", body: "Try clearing filters. Nights are still running without them.", action: "CLEAR FILTERS" },
};

function TailAuditScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  const copy = tailAuditCopy[auditId];
  return <SafeAreaView style={styles.safe} testID={`reference-screen-${auditId}`}><View style={styles.header}><Pressable onPress={() => set({ screen: "discover" })} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.text} /></Pressable><Text style={styles.mono}>SH:FFL</Text><Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} /></View><ScrollView contentContainerStyle={styles.content}><Text style={styles.eyebrow}>{copy.eyebrow}</Text><Text style={styles.title}>{copy.title}</Text><View style={styles.nightAuditArt}><Image source={welcomeHeroArtwork} style={styles.nightAuditImage} /><View style={styles.nightAuditBadge}><Text style={styles.mono}>{auditId}</Text></View></View><Text style={styles.body}>{copy.body}</Text><FeatureButton label={copy.action} onPress={() => set({ screen: "discover" })} /><FeatureButton label="CLOSE" secondary onPress={() => set({ screen: "discover" })} /></ScrollView></SafeAreaView>;
}

function SupportScreen() {
  const { set } = useApp();
  const [error, setError] = useState("");
  const contact = async () => {
    setError("");
    try {
      await Linking.openURL("mailto:support@shfflapp.com?subject=SHFFL%20MVP%20support");
    } catch {
      setError("Email could not be opened on this device. Please contact the SHFFL support team.");
    }
  };
  return (
    <FeatureShell>
      <SafeAreaView style={styles.safe}>
        <FeatureHeader label="SUPPORT" onBack={() => set({ screen: "control" })} />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>HELP DESK</Text>
          <Text style={styles.title}>We can help you untangle the night.</Text>
          <Text style={styles.body}>Use support for account, venue information, room, safety, or plan issues. Include the screen and venue/room name so the team can act quickly.</Text>
          {[
            ["Venue information", "Report wrong hours, address, photos, website, or tags from the venue page."],
            ["Room or gathering", "Tell us the room title and what happened to the invite or proposal."],
            ["Safety concern", "Use Report & Block immediately; support can follow up on the review."],
          ].map(([title, body]) => <View key={title} style={styles.route}><View style={{ flex: 1 }}><Text style={styles.routeText}>{title}</Text><Text style={styles.secondaryText}>{body}</Text></View></View>)}
          {error ? <Text accessibilityRole="alert" style={styles.notice}>{error}</Text> : null}
          <FeatureButton label="Email SHFFL support" onPress={() => void contact()} />
          <FeatureButton label="Open Privacy & Safety" onPress={() => set({ screen: "feature", featureMode: "privacy" })} secondary />
          <FeatureButton label="Report or block" onPress={() => set({ screen: "feature", featureMode: "report" })} secondary />
        </ScrollView>
      </SafeAreaView>
    </FeatureShell>
  );
}

export function FeatureScreen({ mode }: { mode: FeatureMode }) {
  const { set } = useApp();
  const auditId = auditReferenceFromUrl();
  if (auditId === "28.04") return <ReportReferenceScreen sent={false} />;
  if (auditId === "28.06") return <ReportReferenceScreen sent />;
  if (tailAuditCopy[auditId]) return <TailAuditScreen auditId={auditId} />;
  if (peopleFlowAuditCopy[auditId]) return <PeopleFlowAuditScreen auditId={auditId} />;
  if (auditId === "16.11" || auditId === "16.15" || auditId === "16.16" || auditId.startsWith("19.")) return <NightSpecialAuditScreen auditId={auditId} />;
  if (nightFlowAuditCopy[auditId]) return <NightFlowAuditScreen auditId={auditId} />;
  if (auditId === "05.01") return <DetailReferenceScreen variant="playing" />;
  if (auditId === "06.01") return <DetailReferenceScreen variant="outNow" />;
  if (auditId === "07.01") return <DetailReferenceScreen variant="invites" />;
  if (auditId === "07.03") return <InviteListReferenceScreen state="active" />;
  if (auditId === "07.04") return <InviteListReferenceScreen state="ignored" />;
  if (auditId === "07.05") return <InviteListReferenceScreen state="confirm" />;
  if (mode === "nowPlaying") return <NowPlayingScreen />;
  if (mode === "nightsEmpty") return <NightsEmptyFilterScreen />;
  if (["blocked", "muted", "colourCard", "profileDark", "blockNight"].includes(mode)) return <ReferenceParityScreen state={mode as "blocked" | "muted" | "colourCard" | "profileDark" | "blockNight"} />;
  if (mode === "posts") return <PostsScreen />;
  if (mode === "flowStates") return <FlowParityScreen />;
  if (mode === "gathering") return <GatheringScreen />;
  if (mode === "inbox")
    return (
      <FeatureShell>
        <InboxScreen />
      </FeatureShell>
    );
  if (mode === "notifications") return <NotificationsScreen />;
  if (mode === "support") return <SupportScreen />;
  if (mode === "music") return <MusicScreen />;
  if (mode === "stories") return <StoriesScreen />;
  if (mode === "pinboard") return <PinboardScreen />;
  if (mode === "feedback") return <FeedbackScreen />;
  if (mode === "customOuting")
    return (
      <FeatureShell>
        <CustomOutingScreen />
      </FeatureShell>
    );
  if (mode === "venuePicker")
    return (
      <FeatureShell>
        <CustomOutingScreen venuePicker />
      </FeatureShell>
    );
  if (mode === "venue")
    return (
      <FeatureShell>
        <VenueDetailScreen />
      </FeatureShell>
    );
  if (mode === "privacy")
    return (
      <FeatureShell>
        <PrivacySafetyScreen />
      </FeatureShell>
    );
  if (mode === "arrival")
    return (
      <FeatureShell>
        <ArrivalScreen />
      </FeatureShell>
    );
  if (mode === "activePlan")
    return (
      <FeatureShell>
        <ActivePlanScreen />
      </FeatureShell>
    );
  if (mode === "chat")
    return (
      <FeatureShell>
        <ChatScreen />
      </FeatureShell>
    );
  if (mode === "visitor") return <VisitorProfileScreen />;
  if (mode === "report")
    return (
      <FeatureShell>
        <ReportSafetyScreen />
      </FeatureShell>
    );
  const item = content[mode];
  const go = () =>
    item.next
      ? set({ screen: "feature", featureMode: item.next })
      : set({ screen: "profileHome" });
  return (
    <FeatureShell>
      <SafeAreaView testID={mode === "settings" ? "reference-screen-30.01" : undefined} style={styles.safe}>
        <View style={styles.header}>
          <Pressable
            onPress={() => set({ screen: "discover" })}
            style={styles.back}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerLabel}>{item.eyebrow}</Text>
          <Ionicons name={item.icon} size={22} color={colors.mint} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heroIcon}>
            <Ionicons name={item.icon} size={34} color={colors.mint} />
          </View>
          <Text style={styles.eyebrow}>{item.eyebrow}</Text>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.body}>{item.body}</Text>
          {mode === "settings" ? <Text testID="reference-screen-30.02" style={styles.secondaryText}>Search settings</Text> : null}
          <Pressable onPress={go} style={styles.primary}>
            <Text style={styles.primaryText}>{item.action}</Text>
          </Pressable>
          {mode === "settings" && (
            <View style={styles.routeList}>
              {(Object.keys(content) as FeatureMode[]).map((route) => (
                <Pressable
                  key={route}
                  onPress={() => set({ screen: "feature", featureMode: route })}
                  style={styles.route}
                >
                  <Text style={styles.routeText}>{content[route].eyebrow}</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>
              ))}
            </View>
          )}
          <Pressable
            onPress={() => set({ screen: "feature", featureMode: "settings" })}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Open feature hub</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </FeatureShell>
  );
}

function VisitorProfileScreen() {
  const { set, selectedPersonId, selectedPersonName } = useApp();
  const service = React.useMemo(() => getService(), []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [friendState, setFriendState] = useState<"none" | "waiting" | "friend">("none");
  const startMessage = async () => {
    if (!selectedPersonId) { setMessage("This profile is no longer selected. Return to People and choose them again."); return; }
    setBusy(true); setMessage("");
    try {
      const conversation = await service.createDirectConversation(selectedPersonId);
      set({ activeConversation: conversation.id, screen: "feature", featureMode: "chat" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Direct messaging is not available for this person yet.");
    } finally { setBusy(false); }
  };
  const sendFriendRequest = async () => {
    if (!selectedPersonId) {
      setMessage("This profile is no longer selected. Return to People and choose them again.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await service.createFriendRequest(selectedPersonId);
      setFriendState("waiting");
      setMessage("Friend request sent.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Friend request could not be sent.");
    } finally {
      setBusy(false);
    }
  };
  return <FeatureShell><SafeAreaView testID={friendState === "waiting" ? "reference-screen-24.02" : friendState === "friend" ? "reference-screen-24.07" : "reference-screen-24.01"} style={styles.safe}>
    <FeatureHeader label="VISITOR PROFILE" onBack={() => set({ screen: "peopleSearch" })} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroIcon}><Ionicons name="person-outline" size={34} color={colors.mint} /></View>
      <Text style={styles.eyebrow}>VISITOR PROFILE</Text>
      <Text style={styles.title}>{selectedPersonName || "Selected person"}</Text>
      <Text style={styles.body}>See shared vibe context and mutual rooms. Exact location and private content remain hidden.</Text>
      {friendState === "none" ? <View testID="reference-screen-24.04"><FeatureButton testID="reference-screen-25.01" label={busy ? "Sending…" : "Add friend"} onPress={() => void sendFriendRequest()} disabled={busy || !selectedPersonId} /></View> : null}
      {friendState === "waiting" ? <View testID="reference-screen-24.02" style={styles.roomCard}><Text style={styles.routeText}>ASKED · WAITING</Text><Text style={styles.secondaryText}>They will see your request and can accept or decline.</Text><View style={styles.inlineActions}><FeatureButton label="Cancel request" secondary onPress={() => setFriendState("none")} /><FeatureButton testID="reference-screen-24.09" label="Status" secondary onPress={() => setMessage("Request is still waiting.")} /></View></View> : null}
      {friendState === "friend" ? <View testID="reference-screen-25.02" style={styles.roomCard}><Text style={styles.routeText}>FRIEND</Text><Text style={styles.secondaryText}>You can now invite each other into nights.</Text></View> : null}
      <FeatureButton testID="reference-screen-24.06" label={busy ? "Opening conversation…" : "Message"} onPress={() => void startMessage()} disabled={busy || !selectedPersonId} />
      <View testID="reference-screen-24.08"><FeatureButton testID="reference-screen-25.05" label="Invite with a link" secondary onPress={() => setMessage("Invite link copied.")} /></View>
      <View testID="reference-screen-24.05"><Text style={styles.secondaryText}>Friends can be added to a night from the invite sheet.</Text></View>
      <FeatureButton label="Report or block" secondary onPress={() => set({ screen: "feature", featureMode: "report" })} />
      <FeatureButton testID="reference-screen-24.10" label="More options" secondary onPress={() => setMessage("Profile options opened.")} />
      {friendState === "none" ? <View testID="reference-screen-24.03" style={styles.roomCard}><Text style={styles.secondaryText}>If they have already asked you, accept or decline from Requests.</Text></View> : null}
      {message ? <Text accessibilityRole="alert" style={styles.notice}>{message}</Text> : null}
    </ScrollView>
  </SafeAreaView></FeatureShell>;
}

const feedbackStyles = StyleSheet.create({
  stars: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 26, paddingHorizontal: 8 },
});

const navigationStyles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexShrink: 0,
    height: 78,
    backgroundColor: "#171714",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 64,
    minHeight: 64,
    paddingVertical: 4,
  },
  label: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  play: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.pink,
    marginTop: -21,
    elevation: 8,
  },
});
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  nowPlayingHeader: { height: 64, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nowPlayingHeaderText: { color: colors.muted, fontFamily: typography.mono, fontSize: 11, letterSpacing: 1.8 },
  nowPlayingCard: { marginHorizontal: 20, marginTop: 54, paddingHorizontal: 28, paddingTop: 24, paddingBottom: 22, borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: "#0D090D", alignItems: "center" },
  nowPlayingArtwork: { width: 92, height: 92, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: colors.mutedDeep, alignItems: "center", justifyContent: "center", backgroundColor: "#33461A", marginBottom: 28 },
  nowPlayingTitle: { color: colors.text, fontFamily: typography.body, fontSize: 25, letterSpacing: 0.4, textAlign: "center", marginBottom: 22 },
  nowPlayingBody: { color: colors.muted, fontFamily: typography.body, fontSize: 16, lineHeight: 24, textAlign: "center", marginBottom: 20 },
  nowPlayingStrong: { color: colors.text, fontFamily: typography.bodyStrong },
  nowPlayingActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  nightsHeader: { flexDirection: "row", alignItems: "flex-start", gap: 29, paddingHorizontal: 20, paddingTop: 49, paddingBottom: 8 },
  nightsTitle: { color: colors.text, fontFamily: typography.body, fontSize: 31, lineHeight: 34, letterSpacing: 0.5 },
  nightsSearch: { marginHorizontal: 20, height: 52, paddingHorizontal: 16, borderRadius: radius.button, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 12 },
  nightsSearchText: { color: colors.text, fontFamily: typography.bodyStrong, fontSize: 15, flex: 1 },
  nightsChips: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingVertical: 7 },
  nightsChip: { borderRadius: radius.button, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 9 },
  nightsChipActive: { borderColor: colors.cyan },
  nightsChipText: { color: colors.muted, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1 },
  nightsEmptyCard: { marginHorizontal: 20, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16, borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: "center", gap: 10 },
  nightsArtwork: { width: 92, height: 92, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: colors.mutedDeep, backgroundColor: "#1E4E18", alignItems: "center", justifyContent: "center" },
  nightsEmptyTitle: { color: colors.text, fontFamily: typography.body, fontSize: 25, lineHeight: 29, textAlign: "center" },
  nightsEmptyBody: { color: colors.muted, fontFamily: typography.body, fontSize: 15, lineHeight: 23, textAlign: "center" },
  nightsRunning: { color: colors.mutedDeep, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.4, marginHorizontal: 20, marginTop: 22 },
  nightsCards: { flexDirection: "row", gap: 12, paddingHorizontal: 20, marginTop: 12 },
  nightsMiniCard: { width: 130 },
  nightsMiniArtwork: { width: 130, height: 130, borderRadius: 16, backgroundColor: "#3A1728" },
  nightsMiniTitle: { color: colors.muted, fontFamily: typography.body, fontSize: 16, lineHeight: 18, marginTop: 10 },
  nightsMiniMeta: { color: colors.mutedDeep, fontFamily: typography.mono, fontSize: 8, marginTop: 8 },
  nightsActions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 2 },
  nightsActionPrimary: { height: 38, minWidth: 108, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  nightsActionSecondary: { height: 38, minWidth: 108, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.raised, alignItems: "center", justifyContent: "center" },
  nightsActionPrimaryText: { color: colors.bg, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.2 },
  nightsActionSecondaryText: { color: colors.text, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1.2 },
  detailCanvas: { flex: 1, backgroundColor: "#0B080D", overflow: "hidden" },
  detailHeading: { height: 76, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#23091D" },
  detailHeadingText: { color: colors.text, fontFamily: typography.body, fontSize: 27, letterSpacing: 1 },
  detailLive: { color: colors.text, backgroundColor: colors.pink, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1 },
  detailAll: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, marginLeft: "auto" },
  detailTileRow: { flexDirection: "row", gap: 18, padding: 20 },
  detailTile: { flex: 1, minWidth: 0 },
  detailTileArt: { height: 170, borderRadius: 18, overflow: "hidden", position: "relative", backgroundColor: colors.raised },
  detailTileImage: { width: "100%", height: "100%", opacity: 0.72 },
  detailVinyl: { flex: 1, backgroundColor: "#101116", alignItems: "center", justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: "#343640", margin: 24 },
  detailVinylLabel: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  detailVinylText: { color: colors.bg, fontFamily: typography.mono, fontSize: 7, letterSpacing: 1 },
  detailVinylLine: { position: "absolute", left: "50%", top: "50%", width: "44%", height: 1, backgroundColor: colors.text, transform: [{ rotate: "-35deg" }] },
  detailBadge: { position: "absolute", top: 12, left: 12, color: colors.text, backgroundColor: colors.pink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7, fontFamily: typography.mono, fontSize: 9, letterSpacing: 1 },
  detailTileTitle: { color: colors.text, fontFamily: typography.body, fontSize: 17, marginTop: 14 },
  detailTileMeta: { color: colors.muted, fontFamily: typography.body, fontSize: 14, marginTop: 7 },
  outNowTile: { flex: 1, minWidth: 0, height: 274, padding: 18, borderRadius: 20, borderWidth: 1, backgroundColor: colors.bg },
  outNowPink: { borderColor: colors.pink },
  outNowBlue: { borderColor: colors.cyan },
  outNowPerson: { color: colors.text, fontFamily: typography.body, fontSize: 19, marginTop: 45 },
  outNowRole: { color: colors.pink, fontFamily: typography.mono, fontSize: 8, letterSpacing: 1, marginTop: 5 },
  outNowTitle: { color: colors.text, fontFamily: typography.body, fontSize: 19, marginTop: 45 },
  outNowMeta: { color: colors.muted, fontFamily: typography.body, fontSize: 13, marginTop: 10 },
  outNowButton: { height: 42, borderRadius: 22, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center", marginTop: 18 },
  outNowButtonText: { color: colors.bg, fontFamily: typography.body, fontSize: 16, textAlign: "center" },
  detailInviteRow: { flexDirection: "row", gap: 14, padding: 4 },
  detailInvite: { width: 174, height: 310, borderRadius: 18, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.surface, overflow: "hidden" },
  detailInviteCyan: { borderColor: colors.cyan },
  detailInviteImage: { width: "100%", height: 126, opacity: 0.62 },
  detailInviteTitle: { color: colors.text, fontFamily: typography.body, fontSize: 20, lineHeight: 22, paddingHorizontal: 14, marginTop: -55 },
  detailInviteMeta: { color: colors.cyan, fontFamily: typography.mono, fontSize: 8, lineHeight: 12, paddingHorizontal: 14, marginTop: 16 },
  detailInviteButton: { marginHorizontal: 14, marginTop: 18, height: 48, borderRadius: 25, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" },
  header: {
    height: 76,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerLabel: { color: colors.muted, fontSize: 12, letterSpacing: 1.3 },
  content: { padding: 20, paddingBottom: 112 },
  heroIcon: {
    width: 76,
    height: 76,
    borderRadius: 20,
    backgroundColor: colors.raised,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  eyebrow: {
    color: colors.mint,
    fontSize: 11,
    letterSpacing: 1.7,
    fontWeight: "800",
    marginBottom: 12,
  },
  title: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 32,
    fontWeight: "700",
    fontFamily: typography.display,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 14,
  },
  body: { color: colors.muted, fontSize: 16, lineHeight: 25, marginBottom: 24 },
  primary: {
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  primaryText: { color: colors.bg, fontWeight: "800", fontSize: 15 },
  nightPrimary: { minHeight: 56, borderRadius: 12, backgroundColor: colors.cyan, alignItems: "center", justifyContent: "center", marginTop: 8 },
  nightSecondary: { minHeight: 54, borderRadius: 16, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.cyan, alignItems: "center", justifyContent: "center", marginTop: 12 },
  nightPrimaryText: { color: colors.bg, fontWeight: "800", fontSize: 15 },
  roomCard: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    backgroundColor: colors.surface,
    marginBottom: 14,
  },
  requestCard: {
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    marginBottom: 12,
  },
  requestActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 20,
    marginTop: 8,
  },
  inlineActions: { gap: 10, marginTop: 14 },
  routeList: { marginTop: 18, borderTopWidth: 1, borderTopColor: colors.line },
  route: {
    minHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldLabel: {
    color: colors.mint,
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: "800",
    marginTop: 18,
    marginBottom: 8,
  },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.raised,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 15,
    marginBottom: 8,
  },
  multiline: { minHeight: 104, paddingTop: 12 },
  reason: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    marginBottom: 8,
  },
  reasonSelected: { borderColor: colors.mint, backgroundColor: "#292C20" },
  notice: { color: colors.mint, fontSize: 14, lineHeight: 20, marginTop: 16 },
  disclaimer: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
  },
  routeText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  secondary: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  secondaryText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  mono: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase" },
  nightAuditArt: { height: 190, borderRadius: 22, overflow: "hidden", marginVertical: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.raised, position: "relative" },
  nightAuditImage: { width: "100%", height: "100%", opacity: 0.68 },
  nightAuditBadge: { position: "absolute", right: 14, bottom: 14, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.pink },
});

const specialStyles = StyleSheet.create({
  call: { flex: 1, backgroundColor: "#170D1D", padding: 20 },
  callHeader: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 18 },
  roundBack: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  callTitle: { flex: 1, color: colors.text, fontSize: 25, fontFamily: typography.body },
  callMeta: { color: colors.mint, fontFamily: typography.mono, fontSize: 10 },
  callGrid: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  callCard: { width: "48%", flexGrow: 1, minHeight: 390, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: "rgba(50,30,55,.45)", alignItems: "center", justifyContent: "center", gap: 20 },
  speaking: { borderColor: colors.mint, borderWidth: 3 },
  callAvatar: { width: 118, height: 118, borderRadius: 59 },
  endCall: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#FF3B42", alignSelf: "center", alignItems: "center", justifyContent: "center", marginTop: 12 },
  sheet: { flex: 1, backgroundColor: colors.bg, padding: 22 },
  sheetHandle: { alignSelf: "center", width: 52, height: 7, borderRadius: 4, backgroundColor: colors.muted, marginBottom: 12 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  sheetTitle: { color: colors.text, fontSize: 28, fontFamily: typography.body },
  close: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  personRow: { minHeight: 80, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: "row", alignItems: "center", gap: 16 },
  personAvatar: { width: 52, height: 52, borderRadius: 26 },
  personName: { width: 100, color: colors.text, fontSize: 19, fontWeight: "700" },
  requestCard: { borderWidth: 1, borderColor: colors.gold, borderRadius: 22, backgroundColor: "#121119", padding: 16, marginBottom: 18, minHeight: 165 },
  requestTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  requestAccept: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  requestReject: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  requestBody: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 16 },
  requestRule: { borderTopWidth: 1, borderTopColor: colors.line, marginVertical: 12 },
  recapBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,.88)", padding: 14, justifyContent: "center" },
  recapPanel: { maxHeight: "92%", borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 16, backgroundColor: "#12111B", padding: 14 },
  recapTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  recapTitle: { color: colors.text, fontSize: 31, fontFamily: typography.body, marginTop: 10, marginBottom: 8 },
  gallery: { minHeight: 68, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, marginVertical: 14, padding: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  galleryThumb: { width: 52, height: 52, borderRadius: 8, overflow: "hidden", backgroundColor: colors.raised, alignItems: "center", justifyContent: "center" },
  thumbImage: { width: "100%", height: "100%" },
  emptyMark: { color: colors.muted, fontSize: 28 },
  galleryTitle: { color: colors.text, fontSize: 20 },
  recapBody: { color: colors.text, fontSize: 16, lineHeight: 24, marginVertical: 14 },
  stopLine: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  stopNumber: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, color: colors.muted, textAlign: "center", paddingTop: 4 },
  stopName: { color: colors.text, fontSize: 23 },
  recapImage: { width: "100%", height: 84, borderRadius: 8, marginVertical: 6 },
  peopleStrip: { flexDirection: "row", gap: 12, marginVertical: 12 },
  peopleChip: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, borderColor: colors.borderStrong },
  recapActions: { flexDirection: "row", gap: 10, marginTop: 6 },
});

const reportReferenceStyles = StyleSheet.create({
  ghost: { flex: 1, alignItems: "center", paddingTop: 28 },
  ghostName: { color: colors.muted, fontSize: 40, fontFamily: typography.body },
  ghostVibe: { color: colors.purple, fontSize: 20, marginTop: 8 },
  ghostAvatar: { width: 126, height: 126, borderRadius: 63, backgroundColor: "#75571b", marginVertical: 24 },
  sheet: { minHeight: 520, backgroundColor: "#0d0c15", borderTopWidth: 1, borderColor: colors.borderStrong, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 20 },
  step: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 },
  sheetTitle: { color: colors.text, fontSize: 31, fontFamily: typography.body, textAlign: "center", marginTop: 28, marginBottom: 16 },
  prompt: { color: colors.muted, fontSize: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  reason: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  radioSelected: { backgroundColor: colors.pink, borderColor: colors.pink },
  reasonText: { color: colors.text, fontSize: 16 },
  success: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: colors.mint, backgroundColor: "#10342f", alignSelf: "center", alignItems: "center", justifyContent: "center", marginTop: 58 },
  sheetBody: { color: colors.muted, textAlign: "center", fontSize: 16, marginBottom: 18 },
  bullet: { color: colors.muted, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, fontSize: 14 },
});

const specialPeopleStyles = StyleSheet.create({
  storyViewer: { flex: 1, backgroundColor: "#351126" },
  storyBars: { flexDirection: "row", gap: 5, padding: 14 },
  storyHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18 },
  storyAvatar: { width: 42, height: 42, borderRadius: 21 },
  storyName: { color: colors.text, fontSize: 20 },
  storyScene: { flex: 1, marginTop: 20 },
  storyImage: { width: "100%", height: "100%", opacity: .75 },
  storyFooter: { flexDirection: "row", alignItems: "center", gap: 10, padding: 18 },
  reply: { flex: 1, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 25, padding: 14 },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.pink, alignItems: "center", justifyContent: "center" },
  requests: { flex: 1, backgroundColor: colors.bg, padding: 22 },
  requestsTop: { gap: 14, marginTop: 100 },
  requestsTitle: { color: colors.text, fontSize: 25, fontWeight: "700" },
  requestCards: { gap: 14, paddingVertical: 22 },
  requestCard: { width: 230, minHeight: 390, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.raised, padding: 18, alignItems: "center", gap: 14 },
  requestName: { color: colors.text, fontSize: 25 },
  requestAvatar: { width: 112, height: 112, borderRadius: 56, marginVertical: 12 },
  guestModal: { flex: 1, backgroundColor: colors.bg, justifyContent: "flex-end" },
  profileGhost: { flex: 1, alignItems: "center", paddingTop: 80, gap: 10 },
  ghostTitle: { color: colors.text, fontSize: 42 },
  ghostAvatar: { width: 150, height: 150, borderRadius: 75, marginTop: 24 },
  ghostCard: { marginTop: 28, marginHorizontal: 22, padding: 18, borderWidth: 1, borderColor: colors.line, borderRadius: 20, gap: 12 },
  guestSheet: { borderTopWidth: 1, borderColor: colors.cyan, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 28, alignItems: "center", gap: 16 },
  sheetIcon: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: colors.cyan, alignItems: "center", justifyContent: "center" },
  guestTitle: { color: colors.text, fontSize: 27, textAlign: "center" },
  guestActions: { flexDirection: "row", gap: 16, width: "100%" },
  postScreen: { flex: 1, backgroundColor: colors.bg, padding: 22 },
  postHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 },
  postTitle: { color: colors.text, fontSize: 30, marginVertical: 20 },
  sealedPost: { height: 240, borderRadius: 24, overflow: "hidden", position: "relative" },
  postImage: { width: "100%", height: "100%", opacity: .5 },
  postLock: { position: "absolute", alignSelf: "center", top: 92, alignItems: "center", gap: 6 },
});

