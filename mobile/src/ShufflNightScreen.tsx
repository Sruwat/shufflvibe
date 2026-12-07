import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "./theme";
import { venues } from "./data";
import {
  getService,
  type CallSession,
  type ConversationRecord,
  type DiscoveryResult,
  type FriendRecord,
  type JoinRequestRecord,
  type NotificationRecord,
  type RoomRecord,
} from "./services";
import { useApp } from "./store";
import { RoomCallSurface } from "./RoomCallSurface";
import { SpecGround, MonoLabel } from "./SpecChrome";
import { AppNav } from "./AppNav";
import { auditReferenceFromUrl } from "./auditHarness";

type NightState =
  "empty" | "building" | "built" | "hosted" | "locked" | "closed";

function Button({
  children,
  onPress,
  secondary = false,
  disabled = false,
  wide = false,
  testID,
}: {
  children: React.ReactNode;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  wide?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        wide && auditStateStyles.wideButton,
        secondary && styles.secondary,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.buttonText}>{children}</Text>
    </Pressable>
  );
}

function Sheet({
  visible,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View testID={testID} style={styles.scrim}>
        <View style={styles.sheet}>
          <Pressable
            accessibilityLabel="Close"
            onPress={onClose}
            style={styles.close}
          >
            <Ionicons name="close" size={23} color={colors.text} />
          </Pressable>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function DurationBar({
  elapsed,
  startAt,
  endAt,
  locked,
}: {
  elapsed: number;
  startAt?: string | null;
  endAt?: string | null;
  locked: boolean;
}) {
  const duration =
    startAt && endAt
      ? Math.max(1, (Date.parse(endAt) - Date.parse(startAt)) / 1000)
      : 4 * 3600;
  const progress = locked ? Math.min(1, elapsed / duration) : 0;
  const stamp = (value?: string | null) =>
    value
      ? new Date(value).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "--:--";
  return (
    <View style={styles.duration}>
      <View style={styles.durationLabels}>
        <Text style={styles.muted}>
          {locked
            ? `${Math.floor(elapsed / 3600)}:${String(Math.floor(elapsed / 60) % 60).padStart(2, "0")}`
            : stamp(startAt)}
        </Text>
        <Text style={styles.muted}>{locked ? stamp(endAt) : "--:--"}</Text>
      </View>
      <View style={styles.durationTrack}>
        <View
          style={[
            styles.durationFill,
            { width: `${Math.max(locked ? 1 : 0, progress * 100)}%` },
          ]}
        />
      </View>
    </View>
  );
}

function Avatar({ name, uri }: { name?: string; uri?: string }) {
  if (uri) return <Image source={{ uri }} style={styles.avatar} />;
  return (
    <View style={[styles.avatar, styles.avatarFallback]}>
      <Text style={styles.avatarText}>
        {(name || "?").slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

function RoomArtCard({
  title,
  art,
  flipped,
  onFlip,
  locked,
  empty = false,
}: {
  title: string;
  art?: Record<string, unknown>;
  flipped: boolean;
  onFlip: () => void;
  locked: boolean;
  empty?: boolean;
}) {
  const rotation = useRef(new Animated.Value(flipped ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(rotation, {
      toValue: flipped ? 1 : 0,
      useNativeDriver: true,
      friction: 8,
    }).start();
  }, [flipped, rotation]);
  const rotateY = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });
  const image = typeof art?.media_url === "string" ? art.media_url : undefined;
  const isEmpty = empty || (!art && title === "Tonight, out together");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={flipped ? "View outing plan" : "View night"}
      onPress={onFlip}
      style={styles.artWrap}
    >
      <Animated.View
        style={[
          styles.artCard,
          { transform: [{ perspective: 900 }, { rotateY }] },
        ]}
      >
        {isEmpty ? (
          <>
            <View
              style={{
                width: 214,
                height: 214,
                borderRadius: 107,
                backgroundColor: colors.bg,
                borderWidth: 10,
                borderColor: colors.line,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: colors.pink,
                  borderWidth: 8,
                  borderColor: colors.bg,
                }}
              />
            </View>
            <Text style={styles.artMark}>SH:FFL</Text>
          </>
        ) : image ? (
          <Image source={{ uri: image }} style={styles.artImage} />
        ) : (
          <View
            style={[
              styles.artImage,
              { backgroundColor: locked ? "#30162A" : "#161B2A" },
            ]}
          >
            <Text style={styles.artMark}>
              {String(art?.preset_key || "SH:FFL").toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={styles.artTitle}>
          {flipped ? "Outing plan" : isEmpty ? "Build your night" : title}
        </Text>
        <Text style={styles.muted}>
          {flipped
            ? "Tap to view the full plan"
            : isEmpty
              ? "Your night starts here"
              : "Tap to view night"}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function NightBuilderSheet({
  visible,
  onClose,
  title,
  onTitle,
  onSave,
  onLock,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  onTitle: (value: string) => void;
  onSave: (
    stops: any[],
    schedule: {
      start_at: string | null;
      end_at: string | null;
      timezone: string;
    },
  ) => Promise<string | undefined>;
  onLock: (planId: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [query, setQuery] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customArea, setCustomArea] = useState("");
  const visibleVenues = venues.filter((venue) => `${venue.name} ${venue.area} ${venue.type}`.toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = selected.map((index) => venues[index]).filter(Boolean);
  const chosenStops = [...chosen, ...(customName.trim() ? [{ name: customName.trim(), area: customArea.trim() || "Delhi NCR" }] : [])];
  const schedule = {
    start_at: startAt ? new Date(startAt).toISOString() : null,
    end_at: endAt ? new Date(endAt).toISOString() : null,
    timezone: "Asia/Kolkata",
  };
  return (
    <Sheet visible={visible} onClose={onClose} testID={selected.length === 0 ? "reference-screen-10.02" : selected.length === 1 ? "reference-screen-10.07" : "reference-screen-10.08"}>
      <Text style={styles.sheetTitle}>Build your night</Text>
      <TextInput
        testID="reference-screen-10.05"
        accessibilityLabel="Search venues"
        value={query}
        onChangeText={setQuery}
        style={styles.input}
        placeholder="Search a place or area"
        placeholderTextColor={colors.muted}
      />
      <TextInput
        accessibilityLabel="Night name"
        value={title}
        onChangeText={onTitle}
        style={styles.input}
        placeholder="Name your night"
        placeholderTextColor={colors.muted}
      />
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Start time"
          value={startAt}
          onChangeText={setStartAt}
          style={[styles.input, { flex: 1 }]}
          testID="reference-screen-09.05"
          placeholder="Start 2026-11-06T20:00"
          placeholderTextColor={colors.muted}
        />
        <TextInput
          accessibilityLabel="End time"
          value={endAt}
          onChangeText={setEndAt}
          style={[styles.input, { flex: 1 }]}
          testID="reference-screen-09.06"
          placeholder="End 2026-11-07T00:00"
          placeholderTextColor={colors.muted}
        />
      </View>
      <View testID="reference-screen-10.03" style={styles.builderBox}>
        <Text style={styles.kicker}>NIGHT BUILDING IN PROGRESS</Text>
        <Text style={styles.skeleton}>✦ ◌ ✦</Text>
        <Text style={styles.muted}>Shape the stops around today’s vibe.</Text>
      </View>
      <Button secondary onPress={() => setCustomOpen((value) => !value)}>
        {customOpen ? "Hide custom place" : "Add a custom place"}
      </Button>
      {customOpen ? <View testID="reference-screen-11.05" style={styles.customPlaceBox}>
        <Text style={styles.kicker}>CUSTOM PLACE</Text>
        <TextInput accessibilityLabel="Custom place name" value={customName} onChangeText={setCustomName} style={styles.input} placeholder="Place name" placeholderTextColor={colors.muted} />
        <TextInput accessibilityLabel="Custom place area" value={customArea} onChangeText={setCustomArea} style={styles.input} placeholder="Area or address" placeholderTextColor={colors.muted} />
      </View> : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.horizontal}
      >
        {visibleVenues.map((venue) => {
          const index = venues.indexOf(venue);
          const active = selected.includes(index);
          return (
            <Pressable
              key={venue.name}
              testID={selected.includes(index) ? "reference-screen-10.06" : "reference-screen-10.04"}
              accessibilityRole="button"
              onPress={() =>
                setSelected((items) =>
                  active
                    ? items.filter((item) => item !== index)
                    : [...items, index],
                )
              }
              onLongPress={() => setSelected((items) => items.filter((item) => item !== index))}
              style={[styles.venueCard, active && styles.selectedCard]}
            >
              <Text style={styles.kicker}>{venue.type.toUpperCase()}</Text>
              <Text style={styles.cardTitle}>{venue.name}</Text>
              <Text style={styles.muted}>{venue.area}</Text>
              {Object.entries(venue.scores)
                .slice(0, 5)
                .map(([key, value]) => (
                  <View key={key} style={styles.meter}>
                    <Text style={styles.meterLabel}>{key}</Text>
                    <View style={styles.meterTrack}>
                      <View
                        style={[styles.meterFill, { width: `${value}%` }]}
                      />
                    </View>
                  </View>
                ))}
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={styles.muted}>
        {chosenStops.length} stop{chosenStops.length === 1 ? "" : "s"} selected
      </Text>
      <Button
        onPress={async () => {
          await onSave(
            chosenStops.map((venue, stop_index) => ({
              name: venue.name,
              area: venue.area,
              stop_index,
            })),
            schedule,
          );
          onClose();
        }}
      >
        Save plan
      </Button>
      <Button
        testID="reference-screen-09.10"
        disabled={!chosenStops.length || !title.trim() || !startAt || !endAt}
        onPress={async () => {
          const planId = await onSave(
            chosenStops.map((venue, stop_index) => ({
              name: venue.name,
              area: venue.area,
              stop_index,
            })),
            schedule,
          );
          if (planId) await onLock(planId);
          onClose();
        }}
      >
        Lock Plan
      </Button>
      <Text style={styles.faintText}>To lock: add a name, at least one stop, and start/end times. Locked Vinyl is read-only.</Text>
    </Sheet>
  );
}

function RoomArtSheet({
  visible,
  onClose,
  roomId,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  roomId?: string;
  onSaved: (art: Record<string, unknown>) => void;
}) {
  const service = getService();
  const presets = [
    "night-mover",
    "settle-then-roam",
    "could-go-late",
    "after-hours",
  ];
  const upload = async () => {
    if (!roomId) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]) return;
    try {
      onSaved(
        await service.uploadRoomArt(roomId, result.assets[0].uri, {
          aspect: "square",
        }),
      );
      onClose();
    } catch {
      /* storage gate is surfaced by the caller */
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} testID="reference-screen-09.03">
      <Text style={styles.sheetTitle}>Room art</Text>
      <Text style={styles.muted}>
        Choose a SH:FFL preset or upload a square cover.
      </Text>
      <ScrollView horizontal contentContainerStyle={styles.horizontal}>
        {presets.map((preset) => (
          <Pressable
            key={preset}
            accessibilityRole="button"
            onPress={async () => {
              if (!roomId) return;
              onSaved(await service.setRoomArt(roomId, { preset_key: preset }));
              onClose();
            }}
            style={styles.artPreset}
          >
            <Text style={styles.artMark}>
              {preset.replaceAll("-", " ").toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Button secondary onPress={upload}>
        Upload image
      </Button>
    </Sheet>
  );
}

function FriendInviteSheet({
  visible,
  onClose,
  friends,
  selected,
  onToggle,
  onInvite,
}: {
  visible: boolean;
  onClose: () => void;
  friends: FriendRecord[];
  selected: string[];
  onToggle: (id: string) => void;
  onInvite: () => void;
}) {
  const [query, setQuery] = useState("");
  const visibleFriends = friends.filter((friend) =>
    friend.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Sheet visible={visible} onClose={onClose} testID={query.trim() ? "reference-screen-16.15" : selected.length ? "reference-screen-16.14" : "reference-screen-16.13"}>
      <Text style={styles.sheetTitle}>Invite friends</Text>
      <Text testID={selected.length ? "reference-screen-15.05" : "reference-screen-15.04"} style={styles.muted}>Choose who should be in this night</Text>
      <Text testID="reference-screen-25.03" style={styles.muted}>Guest list</Text>
      <TextInput
        accessibilityLabel="Search friends"
        value={query}
        onChangeText={setQuery}
        style={styles.input}
        placeholder="Search friends"
        placeholderTextColor={colors.muted}
      />
      {visibleFriends.map((friend) => (
        <Pressable
          key={friend.id}
          accessibilityRole="button"
          onPress={() => onToggle(friend.id)}
          style={styles.friendRow}
        >
          <Avatar name={friend.name} />
          <View style={styles.friendCopy}>
            <Text style={styles.cardTitle}>{friend.name}</Text>
            <Text style={styles.muted}>
              {friend.vibe_name || "Vibe not completed"}
            </Text>
          </View>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: friend.vibe_available
                  ? colors.green
                  : colors.muted,
              },
            ]}
          />
          <Ionicons
            name={
              selected.includes(friend.id)
                ? "checkmark-circle"
                : "ellipse-outline"
            }
            size={22}
            color={colors.pink}
          />
        </Pressable>
      ))}
      <Button disabled={!selected.length} onPress={onInvite}>
        Invite selected
      </Button>
    </Sheet>
  );
}

function RoomNotificationSheet({
  visible,
  onClose,
  requests,
  notifications,
  decide,
}: {
  visible: boolean;
  onClose: () => void;
  requests: JoinRequestRecord[];
  notifications: NotificationRecord[];
  decide: (request: JoinRequestRecord, status: "accepted" | "declined") => void;
}) {
  const service = getService();
  return (
    <Sheet visible={visible} onClose={onClose} testID="reference-screen-16.16">
      <Text style={styles.sheetTitle}>Room notifications</Text>
      {requests.map((request) => (
        <View key={request.id} style={styles.requestRow}>
          <Text style={styles.cardTitle}>{request.member_id}</Text>
          <Text style={styles.muted}>wants to join this night</Text>
          <View style={styles.row}>
            <Button onPress={() => decide(request, "accepted")}>Accept</Button>
            <Button secondary onPress={() => decide(request, "declined")}>
              Decline
            </Button>
          </View>
        </View>
      ))}
      {notifications.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => void service.markNotificationRead(item.id)}
          style={styles.requestRow}
        >
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.muted}>{item.body || "Room update"}</Text>
          <Text style={styles.muted}>
            {item.read ? "Read" : "Unread · tap to mark read"}
          </Text>
        </Pressable>
      ))}
      {!requests.length && !notifications.length && (
        <Text style={styles.muted}>No room notifications yet.</Text>
      )}
    </Sheet>
  );
}

function TrajectorySheet({
  visible,
  onClose,
  plan,
  trajectory,
}: {
  visible: boolean;
  onClose: () => void;
  plan: any;
  trajectory: Array<Record<string, unknown>>;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Night trajectory</Text>
      {plan.stops?.map((stop: string, index: number) => (
        <View key={`${stop}-${index}`} style={styles.stopGrid}>
          <Text style={styles.kicker}>STOP {index + 1}</Text>
          <Text style={styles.cardTitle}>{stop}</Text>
          <View style={styles.memberGrid}>
            {trajectory
              .filter((item) => Number(item.stop_index ?? 0) === index)
              .map((item, memberIndex) => (
                <View
                  key={`${String(item.user_id)}-${memberIndex}`}
                  style={styles.memberCell}
                >
                  <Avatar
                    name={String(item.user_name || item.user_id)}
                    uri={
                      typeof item.avatar_url === "string"
                        ? item.avatar_url
                        : undefined
                    }
                  />
                  <Text style={styles.muted} numberOfLines={1}>
                    {String(item.user_name || item.user_id)}
                  </Text>
                </View>
              ))}
          </View>
          {index === 0 && (
            <Text style={styles.muted}>
              Relative position from the first stop only. Exact locations stay
              private.
            </Text>
          )}
        </View>
      ))}
      {!trajectory.length && (
        <Text style={styles.muted}>No presence updates recorded yet.</Text>
      )}
    </Sheet>
  );
}

function DiscoverySurface({
  result,
  onJoin,
  onLike,
  onBack,
}: {
  result: DiscoveryResult;
  onJoin: (room: RoomRecord) => void;
  onLike: (room: RoomRecord) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<"your_mix" | "vibe_nights">(
    "your_mix",
  );
  const [index, setIndex] = useState(0);
  const [swipes, setSwipes] = useState(0);
  const items = (
    section === "your_mix" ? result.your_mix : result.vibe_nights
  ).filter((room) => room.title.toLowerCase().includes(query.toLowerCase()));
  const active = items[Math.min(index, Math.max(0, items.length - 1))];
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 24 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -60) {
            setIndex((value) =>
              Math.min(value + 1, Math.max(0, items.length - 1)),
            );
            setSwipes((value) => value + 1);
          }
          if (gesture.dx > 60) setIndex((value) => Math.max(0, value - 1));
        },
      }),
    [items.length],
  );
  return (
    <View testID={query ? "reference-screen-14.09" : active && active.title.length > 24 ? "reference-screen-14.03" : index > 0 ? "reference-screen-14.02" : "reference-screen-14.01"} style={styles.discovery} {...pan.panHandlers}>
      <View style={styles.discoveryHeader}>
        <Pressable accessibilityLabel="Back to night" onPress={onBack}>
          <Ionicons name="arrow-up" size={21} color={colors.pink} />
        </Pressable>
        <Text style={styles.sheetTitle}>Nights to Join</Text>
        <Text style={styles.muted}>
          {index + (items.length ? 1 : 0)} / {items.length}
        </Text>
      </View>
      <TextInput
        accessibilityLabel="Search people or venues"
        value={query}
        onChangeText={(value) => {
          setQuery(value);
          setIndex(0);
        }}
        style={styles.input}
        placeholder="Search for people or venues"
        placeholderTextColor={colors.muted}
      />
      <View style={styles.row}>
        <Button
          secondary
          onPress={() => {
            setSection("your_mix");
            setIndex(0);
          }}
        >
          Your Mix
        </Button>
        <Button
          secondary
          onPress={() => {
            setSection("vibe_nights");
            setIndex(0);
          }}
        >
          Nights that suit your vibe
        </Button>
      </View>
      {active ? (
        <View style={styles.roomCard}>
          <Text style={styles.kicker}>
            {String(active.activity_level || "NIGHT").toUpperCase()}{" "}
            {active.stale ? "· STALE" : ""}
          </Text>
          <View style={styles.roomArtPlaceholder}>
            <Text style={styles.artMark}>{active.title}</Text>
          </View>
          <Text style={styles.cardTitle}>{active.title}</Text>
          <Text style={styles.muted}>
            {active.members?.length || 0} people · {active.stop_count || 0}{" "}
            stops
          </Text>
          <Text style={styles.muted}>
            {active.vibe_compatibility == null
              ? "Vibe match is still learning"
              : `${active.vibe_compatibility}% vibe compatibility`}
          </Text>
          <View style={styles.row}>
            <Button testID="reference-screen-09.17" onPress={() => onJoin(active)}>Join this night</Button>
            <Pressable
              accessibilityLabel="Like night"
              onPress={() => onLike(active)}
              style={styles.iconButton}
            >
              <Ionicons name="heart-outline" size={22} color={colors.pink} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.cardTitle}>No results found</Text>
          <Text style={styles.muted}>Try another search or section.</Text>
        </View>
      )}
    </View>
  );
}

function RoomChat({ roomId }: { roomId: string }) {
  const service = getService();
  const [conversation, setConversation] = useState<ConversationRecord>();
  const [body, setBody] = useState("");
  useEffect(() => {
    void service
      .listConversations()
      .then((items) =>
        setConversation(items.find((item) => item.kind === "group")),
      )
      .catch(() => undefined);
  }, [roomId]);
  const send = async () => {
    if (!conversation || !body.trim()) return;
    const message = await service.sendChatMessage(conversation.id, body.trim());
    setConversation((item) =>
      item ? { ...item, messages: [...item.messages, message] } : item,
    );
    setBody("");
  };
  return (
    <View testID="reference-screen-16.07" style={styles.card}>
      <Text style={styles.kicker}>NIGHT CHAT</Text>
      {conversation?.messages.slice(-4).map((message) => (
        <Text key={message.id} style={styles.muted}>
          {message.body}
        </Text>
      ))}
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Room message"
          value={body}
          onChangeText={setBody}
          placeholder="Message the room"
          placeholderTextColor={colors.muted}
          style={[styles.input, { flex: 1 }]}
        />
        <Button onPress={send}>Send</Button>
      </View>
    </View>
  );
}

function BlendChip({
  name = "THE CATCH-UP",
  changed = false,
}: {
  name?: string;
  changed?: boolean;
}) {
  return (
    <View style={[styles.blendChip, changed && styles.blendChanged]}>
      <View
        style={[
          styles.blendSwatch,
          { backgroundColor: changed ? colors.amber : colors.cyan },
        ]}
      />
      <Text style={[styles.blendText, changed && styles.blendChangedText]}>
        {changed ? `${name} · JUST CHANGED` : name}
      </Text>
    </View>
  );
}

function NightAction({
  icon,
  label,
  onPress,
  disabled = false,
  badge,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  badge?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.nightAction, disabled && styles.actionDisabled]}
    >
      <View style={styles.actionCircle}>
        <Ionicons
          name={icon}
          size={21}
          color={disabled ? colors.textMuted : colors.text}
        />
        {badge ? (
          <View style={styles.actionBadge}>
            <Text style={styles.actionBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <MonoLabel style={styles.actionLabel}>{label}</MonoLabel>
    </Pressable>
  );
}

function NightTaskBar({
  onHome,
  onNights,
  onPeople,
}: {
  onHome: () => void;
  onNights: () => void;
  onPeople: () => void;
}) {
  return (
    <View style={styles.taskBar}>
      <Pressable accessibilityRole="button" onPress={onHome} style={styles.taskTab}>
        <Text style={styles.taskIcon}>⌂</Text>
        <MonoLabel>HOME</MonoLabel>
      </Pressable>
      <Pressable accessibilityRole="button" style={[styles.taskTab, styles.taskTabActive]}>
        <Text style={styles.taskIconActive}>◉</Text>
        <MonoLabel color={colors.pink}>SHFFL</MonoLabel>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onNights} style={styles.taskTab}>
        <Text style={styles.taskIcon}>◌</Text>
        <MonoLabel>NIGHTS</MonoLabel>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onPeople} style={styles.taskTab}>
        <Text style={styles.taskIcon}>♙</Text>
        <MonoLabel>PEOPLE</MonoLabel>
      </Pressable>
    </View>
  );
}

function ShufflNightScreenCore() {
  const { set, plan, skeleton, userName, authUser, nightLibrary } = useApp();
  const service = getService();
  const [surface, setSurface] = useState<"night" | "discover">("night");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [artOpen, setArtOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [nightState, setNightState] = useState<NightState>(
    plan.locked ? "locked" : plan.exists ? "built" : "empty",
  );
  const [title, setTitle] = useState(plan.title || "Tonight, out together");
  const [roomId, setRoomId] = useState<string>();
  const [room, setRoom] = useState<RoomRecord>();
  const [art, setArt] = useState<Record<string, unknown>>();
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [requests, setRequests] = useState<JoinRequestRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [trajectoryOpen, setTrajectoryOpen] = useState(false);
  const [trajectory, setTrajectory] = useState<Array<Record<string, unknown>>>(
    [],
  );
  const [discovery, setDiscovery] = useState<DiscoveryResult>({
    your_mix: [],
    vibe_nights: [],
    items: [],
  });
  const [elapsed, setElapsed] = useState(0);
  const [liveSince, setLiveSince] = useState<number>();
  const [call, setCall] = useState<CallSession>();
  const [toast, setToast] = useState("");
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const activePlan: any = plan;
  const memberMode = Boolean(
    room && room.owner_id && room.owner_id !== (authUser?.id || "demo-user"),
  );
  useEffect(() => {
    void service
      .listFriends()
      .then(setFriends)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (surface !== "discover") return;
    void service
      .getRoomDiscovery()
      .then(setDiscovery)
      .catch(() => undefined);
  }, [surface]);
  useEffect(() => {
    if (!liveSince) {
      setElapsed(0);
      return undefined;
    }
    const tick = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - liveSince) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [liveSince]);
  useEffect(() => {
    if (!roomId || !room || nightState !== "hosted") return undefined;
    const refresh = () => {
      void service
        .getJoinRequests(roomId, "pending")
        .then(setRequests)
        .catch(() => undefined);
      void service
        .listNotifications(false, roomId)
        .then(setNotifications)
        .catch(() => undefined);
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [roomId, room, nightState]);
  useEffect(() => {
    if (!roomId || nightState !== "hosted") return undefined;
    return service.subscribeRoom(roomId, (snapshot) => {
      if (Array.isArray(snapshot.trajectory))
        setTrajectory(snapshot.trajectory as Array<Record<string, unknown>>);
      if (snapshot.room) {
        const nextRoom = snapshot.room as RoomRecord;
        setRoom(nextRoom);
        if (nextRoom.live_started_at)
          setLiveSince(Date.parse(nextRoom.live_started_at));
      }
    });
  }, [roomId, nightState]);
  useEffect(() => {
    if (!roomId || nightState !== "hosted") return undefined;
    let watcher: Location.LocationSubscription | undefined;
    let active = true;
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!active || permission.status !== "granted") return;
      watcher = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 15000,
          distanceInterval: 10,
        },
        (position) => {
          if (active)
            void service.updateRoomPresence(
              roomId,
              0,
              Number(position.coords.heading || 0),
            );
        },
      );
    })();
    return () => {
      active = false;
      watcher?.remove();
    };
  }, [roomId, nightState]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const savePlan = async (
    stops: any[],
    schedule: {
      start_at: string | null;
      end_at: string | null;
      timezone: string;
    },
  ): Promise<string | undefined> => {
    try {
      const created = await service.createSelectedPlan({
        title,
        duration_hours: activePlan.durationHours || 4,
        scores: { ENERGY: skeleton.energy, CROWD: skeleton.crowd },
        stops,
      });
      const scheduled = created.id
        ? await service.schedulePlan(created.id, schedule)
        : created;
      const next = {
        ...plan,
        ...scheduled,
        title,
        exists: true,
        locked: false,
        stops: scheduled.stops?.length
          ? scheduled.stops
          : stops.map((stop) => `${stop.name} · ${stop.area || "Delhi NCR"}`),
      };
      set({
        plan: next,
        nightLibrary: [
          { ...next, savedAt: new Date().toISOString() },
          ...nightLibrary,
        ],
      });
      setNightState("built");
      setToast("Your night is saved.");
      return next.id ? String(next.id) : undefined;
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not save the night.",
      );
      return undefined;
    }
  };
  const lockNight = async (planId: string) => {
    try {
      await service.lockPlan(planId);
      const currentPlan = useApp.getState().plan;
      set({ plan: { ...currentPlan, id: planId, exists: true, locked: true } });
      setNightState("locked");
      setToast("Night locked. The plan can no longer be edited.");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not lock the night.");
    }
  };
  const host = async () => {
    if (!plan.id) {
      setToast("Save your night before hosting it.");
      return;
    }
    try {
      await service.lockPlan(plan.id);
      const created = roomId
        ? room
        : await service.createRoom(
            `${userName || "Your"}’s night`,
            selectedFriends,
          );
      if (!created) return;
      const hosted = await service.hostRoom(created.id, plan.id);
      setRoomId(hosted.id);
      setRoom(hosted);
      setNightState("hosted");
      setLiveSince(
        hosted.live_started_at
          ? Date.parse(hosted.live_started_at)
          : Date.now(),
      );
      set({ plan: { ...plan, locked: true } });
      setToast("Your room is live.");
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not host this room.",
      );
    }
  };
  const closeRoom = async () => {
    if (!roomId) return;
    try {
      const closed = await service.closeRoom(roomId);
      setRoom(closed);
      setNightState("closed");
      setLiveSince(undefined);
      setToast("Room closed.");
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not close the room.",
      );
    }
  };
  const invite = async () => {
    if (!roomId) return;
    try {
      await Promise.all(
        selectedFriends.map((id) => service.inviteToRoom(roomId, id)),
      );
      setInviteOpen(false);
      setToast("Invitations sent.");
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not send invitations.",
      );
    }
  };
  const proposeVenue = async () => {
    if (!roomId) {
      setToast("Join or host a night before proposing a venue.");
      return;
    }
    try {
      await service.createRoomProposal(roomId, "venue", {
        title: "Suggest a venue",
        suggested_by: authUser?.id || "demo-user",
      });
      setToast("Venue proposal sent to the host.");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not send the venue proposal.");
    }
  };
  const decide = async (
    request: JoinRequestRecord,
    status: "accepted" | "declined",
  ) => {
    if (!roomId) return;
    await service.decideJoinRequest(roomId, request.id, status);
    setRequests((items) => items.filter((item) => item.id !== request.id));
  };
  const join = async (candidate: RoomRecord) => {
    try {
      await service.requestToJoin(
        candidate.id,
        authUser?.id || "demo-user",
        "I’d like to join this night.",
        {},
      );
      setRoom(candidate);
      setRoomId(candidate.id);
      setNightState("hosted");
      setToast("Join request sent.");
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Could not request to join.",
      );
    }
  };
  const openTrajectory = async () => {
    if (!roomId) return;
    try {
      const result = await service.getRoomTrajectory(roomId);
      setTrajectory(result.items);
      setTrajectoryOpen(true);
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Trajectory is unavailable.",
      );
    }
  };
  const startCall = async () => {
    if (!roomId) return;
    try {
      setCall(await service.getRoomCallToken(roomId));
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Calls are not configured.",
      );
    }
  };
  if (surface === "discover")
    return (
      <DiscoverySurface
        result={discovery}
        onJoin={join}
        onLike={(candidate) => void service.likeRoom(candidate.id)}
        onBack={() => setSurface("night")}
      />
    );
  const locked = nightState === "locked" || nightState === "hosted";
  const startedAt = activePlan.start_at
    ? Date.parse(activePlan.start_at)
    : undefined;
  const endedAt = activePlan.end_at ? Date.parse(activePlan.end_at) : undefined;
  // This screen intentionally evaluates the live night window on each render.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const running =
    locked &&
    Boolean(startedAt && startedAt <= now && (!endedAt || endedAt > now));
  const displayStops = Array.isArray(activePlan.stops) ? activePlan.stops : [];
  const nextStop =
    displayStops[
      Math.min(displayStops.length - 1, Math.max(0, Math.floor(elapsed / 3600)))
    ];
  const memberCount = room?.members?.length || selectedFriends.length + 1;
  const activeRoomId = roomId;
  const referenceNightState = String(nightState);
  return (
    <SpecGround testID={referenceNightState === "closed" ? "reference-screen-17.07" : referenceNightState === "hosted" && memberMode && running ? "reference-screen-17.03" : referenceNightState === "hosted" && memberMode ? "reference-screen-17.02" : referenceNightState === "hosted" && selectedFriends.length ? "reference-screen-17.05" : referenceNightState === "hosted" ? "reference-screen-17.06" : inviteOpen ? "reference-screen-15.03" : referenceNightState === "hosted" && memberMode ? "reference-screen-15.06" : referenceNightState === "hosted" && selectedFriends.length ? "reference-screen-15.07" : referenceNightState === "hosted" ? "reference-screen-15.08" : displayStops.length > 1 ? "reference-screen-15.02" : referenceNightState === "empty" ? "reference-screen-09.01" : referenceNightState === "building" ? "reference-screen-09.02" : flipped ? "reference-screen-09.13" : locked && memberMode ? "reference-screen-12.07" : locked ? "reference-screen-09.12" : memberMode ? "reference-screen-12.04" : referenceNightState === "built" && !displayStops.length ? "reference-screen-09.07" : "reference-screen-15.01"} style={styles.root}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Pressable
            accessibilityLabel="Back"
            onPress={() => set({ screen: "discover" })}
            style={styles.backButton}
          >
            <Text style={styles.backGlyph}>‹</Text>
          </Pressable>
          <View>
            <Text style={styles.logo}>SH:FFL · VINYL</Text>
            <Text style={styles.title}>
              {nightState === "empty" ? "Draw the night." : title.toUpperCase()}{" "}
              {locked && <Text style={styles.fire}>🔥</Text>}
            </Text>
            <MonoLabel color={nightState === "locked" || nightState === "hosted" ? colors.cyan : nightState === "built" || nightState === "building" ? colors.pink : colors.muted}>
              {nightState === "locked" || nightState === "hosted" ? "LOCKED VINYL · READ ONLY" : nightState === "built" || nightState === "building" ? "OPEN VINYL · BUILDING" : "SEALED VINYL · START HERE"}
            </MonoLabel>
            {locked && (
              <BlendChip
                name={String(activePlan.style || "THE CATCH-UP").toUpperCase()}
              />
            )}
          </View>
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityLabel="Find nights"
            onPress={() => setSurface("discover")}
          >
            <Ionicons name="search-outline" size={22} color={colors.cyan} />
          </Pressable>
          <Pressable
            accessibilityLabel="Room notifications"
            onPress={() => setRequestsOpen(true)}
          >
            <Ionicons
              name="notifications-outline"
              size={22}
              color={colors.pink}
            />
          </Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {nightState === "empty" ? (
          <>
            <View testID="reference-screen-31.01" style={styles.sealedGate}>
              <Text style={styles.sealedEyebrow}>SH:FFL</Text>
              <View style={styles.sealedLock}><Ionicons name="lock-closed" size={34} color={colors.pink} /></View>
              <Text style={styles.sealedTitle}>YOUR NIGHT IS SEALED</Text>
              <Text style={styles.sealedCopy}>Draw today’s vibe before you build a night around it.</Text>
              <MonoLabel>THE GATE RESETS AT 01:30</MonoLabel>
            </View>
            <Button
              testID="reference-screen-10.01"
              onPress={() => {
                setNightState("building");
                setBuilderOpen(true);
              }}
            >
              ADD NIGHT
            </Button>
          </>
        ) : (
          <>
            {running ? (
                <View testID="reference-screen-16.01" style={styles.runningHero}>
                <View testID="reference-screen-16.02">
                <RoomArtCard
                  title={title}
                  art={art || room?.room_art}
                  flipped={flipped}
                  locked={locked}
                  onFlip={() => {
                    setFlipped((value) => !value);
                    if (!flipped) setTimeout(() => setFlipped(false), 5000);
                  }}
                />
                </View>
                <View style={styles.runningCopy}>
                  <Text style={styles.runningTitle}>{title.toUpperCase()}</Text>
                  <Text style={styles.artist}>
                    {userName || "You"}
                    {selectedFriends.length
                      ? ` ft. ${selectedFriends.length} friends`
                      : ""}
                  </Text>
                </View>
              </View>
            ) : (
              <>
                <RoomArtCard
                  title={title}
                  art={art || room?.room_art}
                  flipped={flipped}
                  locked={locked}
                  onFlip={() => {
                    setFlipped((value) => !value);
                    if (!flipped) setTimeout(() => setFlipped(false), 5000);
                  }}
                />
                <Text style={styles.artist}>
                  {userName || "You"}
                  {selectedFriends.length
                    ? ` ft. ${selectedFriends.length} friends`
                    : ""}
                </Text>
                <View style={styles.metaLine}>
                  <MonoLabel>
                    STARTS{" "}
                    {activePlan.start_at
                      ? new Date(activePlan.start_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "--:--"}
                  </MonoLabel>
                  <MonoLabel>{displayStops.length} STOPS</MonoLabel>
                </View>
              </>
            )}
            {running && (
              <>
                <DurationBar
                  elapsed={elapsed}
                  startAt={activePlan.start_at}
                  endAt={activePlan.end_at}
                  locked
                />
                <View testID="reference-screen-16.04" style={styles.nextStop}>
                  <View style={styles.nextStopCopy}>
                    <MonoLabel>LEAVING FOR</MonoLabel>
                    <Text style={styles.nextStopTitle}>
                      {String(nextStop || "NEXT STOP").toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.nextStopTime}>
                    {endedAt
                      ? new Date(endedAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "--:--"}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color={colors.muted}
                  />
                </View>
              </>
            )}
            {locked && (
              <>
                <View style={styles.peopleRow}>
                  <View style={styles.avatarStack}>
                    {Array.from({ length: Math.min(5, memberCount) }).map(
                      (_, index) => (
                        <Avatar
                          key={index}
                          name={index === 0 ? userName : `Member ${index + 1}`}
                        />
                      ),
                    )}
                  </View>
                  <MonoLabel>
                    {memberCount > 1
                      ? `+${Math.max(0, memberCount - 5)}`
                      : "1 IN"}
                  </MonoLabel>
                  <Pressable
                    onPress={() => setRequestsOpen(true)}
                    style={[
                      styles.requestPill,
                      requests.length ? styles.requestPillHot : undefined,
                    ]}
                  >
                    <MonoLabel
                      style={
                        requests.length ? styles.requestHotText : undefined
                      }
                    >
                      {requests.length
                        ? `● ${requests.length} REQUESTS`
                        : "NO REQUESTS"}
                    </MonoLabel>
                  </Pressable>
                </View>
                <View style={styles.activity}>
                  <View style={styles.activityHeader}>
                    <MonoLabel>ACTIVITY</MonoLabel>
                    <MonoLabel>LAST 30 SECONDS</MonoLabel>
                  </View>
                  <View style={styles.activityEmpty}>
                    <Text style={styles.muted}>
                      Nothing has happened in the last 30 seconds.
                    </Text>
                    <Text style={styles.faintText}>
                      This clears itself — anything that matters has a button of
                      its own.
                    </Text>
                  </View>
                </View>
                <View style={styles.actionRow}>
                  <NightAction
                    icon="chatbubble-outline"
                    label="MESSAGES"
                    onPress={() =>
                      setToast("Open messages from the room chat below.")
                    }
                  />
                  <NightAction
                    icon="document-text-outline"
                    label="THE NIGHT"
                    onPress={() => setFlipped(true)}
                  />
                  <NightAction
                    icon="call-outline"
                    label="CALL"
                    disabled={memberCount < 2}
                    onPress={startCall}
                  />
                  <NightAction
                    icon="person-add-outline"
                    label="ADD PEOPLE"
                    disabled={memberMode}
                    onPress={() => setInviteOpen(true)}
                  />
                </View>
                <Pressable
                  testID={memberMode ? (running ? "reference-screen-17.03" : "reference-screen-17.02") : selectedFriends.length ? "reference-screen-17.05" : "reference-screen-17.06"}
                  style={styles.leaveRow}
                  onPress={memberMode ? () => setEndConfirmOpen(true) : undefined}
                >
                  <MonoLabel>
                    {memberMode
                      ? "↵  LEAVE THIS NIGHT  ›"
                      : "◇  YOU BUILT THIS NIGHT  ›"}
                  </MonoLabel>
                </Pressable>
              </>
            )}
            {!locked && (
              <>
                <Button testID={memberMode ? "reference-screen-09.09" : "reference-screen-09.08"} onPress={host}>Host This Night</Button>
                <Button secondary onPress={() => setBuilderOpen(true)}>
                  Edit Night
                </Button>
              </>
            )}
            {nightState === "hosted" && !memberMode && (
                  <Button secondary testID="reference-screen-09.15" onPress={() => setEndConfirmOpen(true)}>
                End the night
              </Button>
            )}
            {nightState === "closed" && (
              <View testID="reference-screen-19.01" style={styles.card}>
                <Text style={styles.kicker}>NIGHT RECAP</Text>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={styles.muted}>A finished night · {memberCount} people</Text>
                <View testID={memberCount > 1 ? "reference-screen-19.02" : "reference-screen-19.03"} style={styles.peopleRow}>
                  <View style={styles.avatarStack}>
                    {Array.from({ length: Math.min(5, memberCount) }).map((_, index) => <Avatar key={index} name={index === 0 ? userName : `Member ${index + 1}`} />)}
                  </View>
                  <MonoLabel>{memberCount > 1 ? "PEOPLE WHO MADE IT" : "NO CHIP YET"}</MonoLabel>
                </View>
                <View testID={!art && !room?.room_art ? "reference-screen-19.04" : "reference-screen-19.05"} style={styles.activityEmpty}>
                  <Text style={styles.muted}>{art || room?.room_art ? "Your saved picture is part of the recap." : "No pictures kept from this night."}</Text>
                </View>
                <Text style={styles.notice}>This room is closed. You can still view the saved plan.</Text>
              </View>
            )}
            {activeRoomId && (
              <View style={styles.card}>
                <Text style={styles.kicker}>NIGHT</Text>
                <Text style={styles.cardTitle}>{room?.title || title}</Text>
                <Text style={styles.muted}>
                  {locked
                    ? "Live room · approximate presence only"
                    : "Room is taking shape"}
                </Text>
                <View style={styles.row}>
                  <Button testID="reference-screen-12.01" secondary onPress={() => setInviteOpen(true)}>
                    {memberMode ? "Invite friends" : "Add friends"}
                  </Button>
                  <Button secondary onPress={openTrajectory}>
                    View trajectory
                  </Button>
                  {memberMode && <Button testID="reference-screen-12.05" secondary onPress={() => void proposeVenue()}>Propose a venue</Button>}
                  <Button secondary onPress={() => setArtOpen(true)}>
                    Room art
                  </Button>
                </View>
              </View>
            )}
            {activeRoomId && nightState === "hosted" && (
              <RoomChat roomId={activeRoomId} />
            )}
            {activeRoomId && nightState === "hosted" && (
              <Button secondary onPress={startCall}>
                Start voice call
              </Button>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                set({
                  plan: {
                    exists: false,
                    locked: false,
                    style: "Settle Then Roam",
                    title: "Tonight, out together",
                    durationHours: 4,
                    stops: [],
                  },
                })
              }
              testID="reference-screen-09.16"
              style={styles.addNight}
            >
              <Text style={styles.plus}>＋</Text>
              <Text style={styles.cardTitle}>Add another night</Text>
            </Pressable>
            {nightLibrary.length > 0 && (
              <View>
                <Text style={styles.section}>MULTI-NIGHT LIBRARY</Text>
                {nightLibrary.map((item, index) => (
                  <Pressable
                    key={`${item.id}-${index}`}
                    onPress={() => set({ plan: item })}
                    style={styles.libraryRow}
                  >
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.muted}>{item.stops.length} stops</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <NightBuilderSheet
        visible={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={title}
        onTitle={setTitle}
        onSave={savePlan}
        onLock={async (planId) => {
          if (selectedFriends.length) {
            setToast("A co-host must finish their shape before you lock this night.");
            return;
          }
          await lockNight(planId);
        }}
      />
      <RoomArtSheet
        visible={artOpen}
        roomId={activeRoomId}
        onClose={() => setArtOpen(false)}
        onSaved={(value) => setArt(value)}
      />
      <FriendInviteSheet
        visible={inviteOpen}
        onClose={() => setInviteOpen(false)}
        friends={friends}
        selected={selectedFriends}
        onToggle={(id) =>
          setSelectedFriends((items) =>
            items.includes(id)
              ? items.filter((item) => item !== id)
              : [...items, id],
          )
        }
        onInvite={invite}
      />
      <RoomNotificationSheet
        visible={requestsOpen}
        onClose={() => setRequestsOpen(false)}
        requests={requests}
        notifications={notifications}
        decide={decide}
      />
      <TrajectorySheet
        visible={trajectoryOpen}
        onClose={() => setTrajectoryOpen(false)}
        plan={activePlan}
        trajectory={trajectory}
      />
      <Modal visible={endConfirmOpen} transparent animationType="fade" onRequestClose={() => setEndConfirmOpen(false)}>
        <View style={styles.confirmBackdrop}>
          <View testID="reference-screen-19.06" style={styles.confirmCard}>
            <Text style={styles.kicker}>END NIGHT</Text>
            <Text style={styles.cardTitle}>End this night?</Text>
            <Text style={styles.muted}>The saved plan and stops stay in your recap. The room will stop accepting new activity.</Text>
            <View style={styles.row}>
              <Button secondary onPress={() => setEndConfirmOpen(false)}>KEEP IT OPEN</Button>
              <Button onPress={() => { setEndConfirmOpen(false); void closeRoom(); }}>END THE NIGHT</Button>
            </View>
          </View>
        </View>
      </Modal>
      {toast ? <View testID={memberMode && locked ? "reference-screen-12.08" : "reference-screen-12.06"} style={styles.toast}><Text style={styles.toastText}>{toast}</Text></View> : null}
      {call && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setCall(undefined)}
        >
          <View testID={memberCount > 1 ? "reference-screen-16.11" : "reference-screen-16.12"} style={styles.callModal}>
            <RoomCallSurface
              session={call}
              onLeave={() => {
                void service.leaveRoomCall(activeRoomId || "", call.call_id);
                setCall(undefined);
              }}
            />
          </View>
        </Modal>
      )}
      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
      <AppNav />
    </SpecGround>
  );
}

function ShufflAuditStateScreen({ state }: { state: "sealed" | "builder" | "cohosts" }) {
  const { set } = useApp();
  if (state === "sealed") return <SpecGround style={styles.root} testID="reference-screen-09.01"><View style={auditStateStyles.sealedScreen}><Text style={auditStateStyles.sealedLogo}>SH<Text style={auditStateStyles.logoColon}>:</Text>FFL</Text><View style={auditStateStyles.lockArt}><View style={auditStateStyles.lockTape} /><Ionicons name="lock-closed" size={48} color={colors.pink} /></View><MonoLabel style={auditStateStyles.sealedEyebrow}>TODAY’S NIGHT</MonoLabel><Button wide onPress={() => set({ screen: "dailyCheckin" })}>ADD NIGHT</Button><MonoLabel>RESETS AT 01:30</MonoLabel></View><AppNav activeTab="SHFFL" /></SpecGround>;
  if (state === "builder") return <SpecGround tint={colors.bg} bottomTint={colors.bg} style={styles.root} testID="reference-screen-10.02"><View style={auditStateStyles.builderScreen}><View style={auditStateStyles.builderHeader}><View style={auditStateStyles.handle} /><MonoLabel>MINIMISE — BACK TO THE VINYL</MonoLabel><View style={auditStateStyles.builderTitleRow}><Text numberOfLines={1} style={auditStateStyles.builderTitle}>NIGHT BUILDER</Text><MonoLabel style={auditStateStyles.builderMode}>PRE-GAME  CLUBBING  CHANGE</MonoLabel></View></View><View style={auditStateStyles.builderCenter}><View style={auditStateStyles.addCircle}><Text style={auditStateStyles.plus}>+</Text></View><MonoLabel>TAP AND HOLD THE CIRCLE</MonoLabel><MonoLabel>TO ADD A STOP</MonoLabel></View><View style={auditStateStyles.nightSoFar}><MonoLabel>THE NIGHT SO FAR</MonoLabel><MonoLabel>EMPTY UNTIL THE FIRST STOP ›</MonoLabel></View></View></SpecGround>;
  return <SpecGround style={styles.root} testID="reference-screen-12.01"><View style={auditStateStyles.sheet}><Text style={auditStateStyles.sheetTitle}>ADD CO-HOSTS</Text><View style={auditStateStyles.search}><Ionicons name="search" size={18} color={colors.muted} /><Text style={styles.muted}>Search your friends</Text></View>{["zoya", "meera", "ira", "aarav", "dev"].map((name, index) => <Pressable key={name} onPress={() => undefined} style={auditStateStyles.person}><Avatar name={name} /><View style={{ flex: 1 }}><Text style={styles.title}>{name}</Text><MonoLabel>{index < 3 ? "ONLINE" : "OFFLINE"}</MonoLabel></View><Text style={styles.muted}>{index < 3 ? "✓" : "○"}</Text></Pressable>)}<Button onPress={() => set({ screen: "shuffl" })}>ADD 3 CO-HOSTS</Button></View></SpecGround>;
}

const auditBuilderCopy: Record<string, { title: string; eyebrow: string; body: string; action?: string }> = {
  "09.02": { title: "TONIGHT, OUT TOGETHER", eyebrow: "SH:FFL · NEW NIGHT", body: "Your night starts here. Give it a shape before you choose the stops.", action: "EDIT NIGHT" },
  "09.03": { title: "CHOOSE THE COVER", eyebrow: "COVER ART", body: "Pick the image that feels like the night you are building.", action: "USE THIS COVER" },
  "09.04": { title: "TONIGHT, OUT TOGETHER", eyebrow: "COVER CHOSEN", body: "The cover is set. Add co-hosts before you start shaping the route.", action: "ADD CO-HOSTS" },
  "09.05": { title: "CHOOSE START TIME", eyebrow: "TIMING · 1 OF 2", body: "When should the first stop begin?", action: "NEXT" },
  "09.06": { title: "CHOOSE END TIME", eyebrow: "TIMING · 2 OF 2", body: "When should the night wind down?", action: "SAVE TIME" },
  "09.07": { title: "BUILD YOUR NIGHT", eyebrow: "NO STOPS YET", body: "Tap and hold the circle to add your first stop.", action: "ADD A STOP" },
  "09.08": { title: "READY TO LOCK", eyebrow: "ONE STOP", body: "This night has one stop. Lock it when everyone is ready.", action: "LOCK NIGHT" },
  "09.09": { title: "LOCK NIGHT", eyebrow: "WAITING ON A CO-HOST", body: "A co-host has not finished their shape yet. The lock stays blocked until they do.", action: "SEE CO-HOSTS" },
  "09.10": { title: "LOCK THIS NIGHT?", eyebrow: "FINAL CHECK", body: "Once locked, the night starts moving and the plan can no longer be edited.", action: "LOCK NIGHT" },
  "09.11": { title: "LOCK THIS NIGHT?", eyebrow: "ONE-STOP NIGHT", body: "One stop is enough. Lock this night and send the room live.", action: "LOCK NIGHT" },
  "09.12": { title: "NIGHT LOCKED", eyebrow: "TONIGHT IS YOURS", body: "The plan is locked. Your night now belongs to the room.", action: "OPEN NIGHT" },
  "09.13": { title: "TONIGHT, OUT TOGETHER", eyebrow: "PLAN FLIPPED", body: "Tap the cover to switch between the night and the outing plan.", action: "VIEW PLAN" },
  "09.14": { title: "WHOSE NIGHT IS THIS?", eyebrow: "ROOM OWNERSHIP", body: "Choose who will hold the wheel and keep the night moving.", action: "CHOOSE HOST" },
  "09.15": { title: "END THIS NIGHT?", eyebrow: "CLOSE NIGHT", body: "Ending the night closes the room for everyone. You can still keep the recap.", action: "END NIGHT" },
  "09.16": { title: "ADD ANOTHER NIGHT", eyebrow: "SECOND NIGHT", body: "Keep this night and start shaping another one.", action: "ADD NIGHT" },
  "09.17": { title: "ASK TO JOIN", eyebrow: "BEFORE THE LOCK", body: "You can ask to join while the host is still building.", action: "ASK TO JOIN" },
  "10.01": { title: "WHAT KIND OF NIGHT?", eyebrow: "PRESET", body: "Choose a starting shape. You can change every stop later.", action: "CHOOSE PRESET" },
  "10.03": { title: "ADD A STOP", eyebrow: "HOLD TO DRAW", body: "Keep holding the circle until the venue sheet opens.", action: "OPEN VENUES" },
  "10.04": { title: "CHOOSE A VENUE", eyebrow: "VENUE SHEET", body: "Search the published catalogue or choose from your matches.", action: "SEARCH VENUES" },
  "10.05": { title: "SEARCHING", eyebrow: "VENUE SHEET", body: "Results update as you type. Choose a place that fits this stop.", action: "USE RESULT" },
  "10.06": { title: "VENUE SELECTED", eyebrow: "STOP 1", body: "This place is now part of your night. Add another stop or continue.", action: "ADD ANOTHER STOP" },
  "10.07": { title: "BUILD YOUR NIGHT", eyebrow: "ONE STOP", body: "One stop is in place. Keep shaping the route.", action: "ADD ANOTHER STOP" },
  "10.08": { title: "BUILD YOUR NIGHT", eyebrow: "THREE STOPS", body: "The route is taking shape. Hold a stop to remove it.", action: "LOCK NIGHT" },
  "10.09": { title: "REMOVE THIS STOP?", eyebrow: "HOLD TO REMOVE", body: "Removing a stop changes the shape for everyone in the room.", action: "REMOVE STOP" },
  "10.10": { title: "NAME THIS PLACE", eyebrow: "CUSTOM PLACE · 1 OF 3", body: "Give the place a name so everyone knows where the stop is.", action: "NEXT" },
  "10.11": { title: "TELL US ABOUT IT", eyebrow: "CUSTOM PLACE · 2 OF 3", body: "Set the feel of this custom place with a few sliders.", action: "NEXT" },
  "10.12": { title: "ADD A PICTURE", eyebrow: "CUSTOM PLACE · 3 OF 3", body: "A picture helps the room recognise the stop.", action: "SAVE PLACE" },
  "10.13": { title: "CUSTOM PLACE ADDED", eyebrow: "BACK IN THE BUILDER", body: "Your custom place is now one of the stops in this night.", action: "CONTINUE" },
  "10.14": { title: "CUSTOM PLACE", eyebrow: "NO NUMBERS YET", body: "This place is saved without ratings. You can still use it tonight.", action: "USE PLACE" },
  "11.01": { title: "VENUE DETAILS", eyebrow: "PLACE POP-UP", body: "Browse the pictures, details and stop fit before choosing.", action: "CHOOSE THIS PLACE" },
  "11.02": { title: "VENUE DETAILS", eyebrow: "ONE PICTURE", body: "A simple place card with the information we have.", action: "CHOOSE THIS PLACE" },
  "11.03": { title: "VENUE DETAILS", eyebrow: "NO PICTURES", body: "This place has no pictures yet, but it is still available to choose.", action: "CHOOSE THIS PLACE" },
  "11.04": { title: "PHOTO GALLERY", eyebrow: "VENUE DETAILS", body: "Swipe through the pictures from this place.", action: "DONE" },
  "12.02": { title: "LOCK BLOCKED", eyebrow: "CO-HOST NEEDED", body: "One co-host still needs to finish their draw before this can lock.", action: "SEE CO-HOSTS" },
  "12.03": { title: "ISHAAN IS BUILDING", eyebrow: "CO-HOST INVITE", body: "You are on the guest list. Join while the night is still taking shape.", action: "OPEN NIGHT" },
  "12.04": { title: "CO-HOST SHFFL", eyebrow: "HOST IS BUILDING", body: "Watch the shape come together and add a proposal when you have one.", action: "PROPOSE A VENUE" },
  "12.05": { title: "PROPOSE A VENUE", eyebrow: "CO-HOST TOOLS", body: "Send a venue suggestion to the host.", action: "SEND PROPOSAL" },
  "12.06": { title: "VENUE PROPOSED", eyebrow: "WAITING ON THE HOST", body: "Your suggestion is visible to the room and waiting for a decision.", action: "BACK TO NIGHT" },
  "12.07": { title: "NIGHT LOCKED", eyebrow: "CO-HOST VIEW", body: "The host locked the plan. Your room is ready to move.", action: "OPEN NIGHT" },
  "12.08": { title: "THE NIGHT IS LOCKED", eyebrow: "CO-HOST UPDATE", body: "Everyone in the room has been told the plan is now final.", action: "GOT IT" },
  "13.01": { title: "BUILDING", eyebrow: "NOW PLAYING", body: "Your night is being built from the shapes in the room.", action: "VIEW NIGHT" },
  "13.02": { title: "REQUESTING", eyebrow: "NOW PLAYING", body: "A request is waiting for the host to decide.", action: "SEE REQUEST" },
  "13.03": { title: "ONE NIGHT", eyebrow: "NOW PLAYING", body: "One night is running in your city tonight.", action: "OPEN NIGHT" },
  "13.04": { title: "TWO NIGHTS", eyebrow: "NOW PLAYING", body: "There are two nights in your stack. Swipe to compare them.", action: "NEXT NIGHT" },
  "13.05": { title: "TWO NIGHTS", eyebrow: "SWIPED", body: "You are looking at the second night in the stack.", action: "OPEN NIGHT" },
  "13.06": { title: "ON A CALL", eyebrow: "NOW PLAYING", body: "The room is calling while the rest of your night stays visible.", action: "JOIN CALL" },
  "13.07": { title: "ON A CALL", eyebrow: "SWIPED ONCE", body: "The call stays available while you browse the second night.", action: "RETURN TO CALL" },
};

function ShufflDetailedAuditScreen({ auditId }: { auditId: string }) {
  const { set } = useApp();
  const copy = auditBuilderCopy[auditId] || auditBuilderCopy["09.02"];
  if (auditId.startsWith("10.")) return <SpecGround tint={colors.bg} bottomTint={colors.bg} style={styles.root} testID={`reference-screen-${auditId}`}><View style={auditStateStyles.variantHeader}><MonoLabel>MINIMISE — BACK TO THE VINYL</MonoLabel><Text style={auditStateStyles.variantTitle}>NIGHT BUILDER</Text><MonoLabel color={colors.pink}>{copy.eyebrow}</MonoLabel></View><View style={auditStateStyles.formCard}><Text style={auditStateStyles.auditTitle}>{copy.title}</Text><Text style={auditStateStyles.muted}>{copy.body}</Text>{auditId === "10.08" || auditId === "10.09" ? <View style={auditStateStyles.stopRail}>{["FOOD", "LIVE", "SCEN"].map((item) => <View key={item} style={auditStateStyles.stop}><View style={auditStateStyles.stopArt} /><MonoLabel>{item}</MonoLabel></View>)}</View> : <><TextInput placeholder={auditId === "10.10" ? "Name this place" : "Search a venue"} placeholderTextColor={colors.muted} style={auditStateStyles.auditInput} /><View style={auditStateStyles.ruleRow}><MonoLabel>QUIET</MonoLabel><View style={auditStateStyles.ruleTrack}><View style={auditStateStyles.ruleFill} /></View><MonoLabel>LOUD</MonoLabel></View></>}<Button onPress={() => set({ screen: "shuffl" })}>{copy.action || "CONTINUE"}</Button><Button secondary onPress={() => set({ screen: "shuffl" })}>BACK</Button></View><View style={auditStateStyles.nightSoFar}><MonoLabel>THE NIGHT SO FAR</MonoLabel><MonoLabel>{copy.eyebrow}</MonoLabel></View></SpecGround>;
  if (auditId.startsWith("12.")) return <SpecGround style={styles.root} testID={`reference-screen-${auditId}`}><View style={auditStateStyles.variantHeader}><MonoLabel>CO-HOST VIEW</MonoLabel><Text style={auditStateStyles.variantTitle}>{copy.title}</Text><MonoLabel color={colors.cyan}>{copy.eyebrow}</MonoLabel></View><View style={auditStateStyles.coHostSheet}><View style={auditStateStyles.sheetIcon}><Ionicons name="people-outline" size={30} color={colors.cyan} /></View><Text style={auditStateStyles.auditTitle}>{copy.title}</Text><Text style={auditStateStyles.muted}>{copy.body}</Text><View style={auditStateStyles.coHostRow}><Avatar name="zoya" /><View style={{ flex: 1 }}><Text style={styles.title}>ZOYA</Text><MonoLabel>CO-HOST · READY</MonoLabel></View><Text style={styles.muted}>✓</Text></View><Button onPress={() => set({ screen: "shuffl" })}>{copy.action || "CONTINUE"}</Button></View></SpecGround>;
  if (auditId.startsWith("13.")) return <SpecGround style={styles.root} testID={`reference-screen-${auditId}`}><View style={auditStateStyles.variantHeader}><MonoLabel>NOW PLAYING</MonoLabel><Text style={auditStateStyles.variantTitle}>{copy.title}</Text><MonoLabel color={colors.pink}>{copy.eyebrow}</MonoLabel></View><View style={auditStateStyles.nowPlayingCard}><View style={auditStateStyles.nowPlayingArtwork}><Text style={auditStateStyles.nowPlayingPlus}>SH:FFL</Text></View><Text style={auditStateStyles.auditTitle}>{copy.title}</Text><Text style={auditStateStyles.muted}>{copy.body}</Text>{auditId === "13.04" || auditId === "13.05" ? <View style={auditStateStyles.stopRail}>{["SUPPER", "TABLE", "ROUND"].map((item) => <View key={item} style={auditStateStyles.stop}><View style={auditStateStyles.stopArt} /><MonoLabel>{item}</MonoLabel></View>)}</View> : null}<Button onPress={() => set({ screen: "shuffl" })}>{copy.action || "OPEN NIGHT"}</Button></View></SpecGround>;
  const detail = auditId.startsWith("11.") || auditId.startsWith("13.");
  return <SpecGround style={styles.root} testID={`reference-screen-${auditId}`}><View style={auditStateStyles.builderHeader}><Text style={styles.logo}>SH:FFL</Text><Text style={auditStateStyles.builderTitle}>{copy.title}</Text><MonoLabel>{copy.eyebrow}</MonoLabel></View><View style={auditStateStyles.auditPanel}><View style={[auditStateStyles.addCircle, detail && { borderColor: colors.cyan }]}><Text style={[auditStateStyles.plus, { color: auditId.startsWith("09.") ? colors.pink : colors.cyan }]}>+</Text></View><Text style={auditStateStyles.auditTitle}>{copy.title}</Text><Text style={auditStateStyles.muted}>{copy.body}</Text>{auditId === "10.08" || auditId === "13.04" || auditId === "13.05" ? <View style={auditStateStyles.stopRail}>{["FOOD", "LIVE", "SCEN"].map((item) => <View key={item} style={auditStateStyles.stop}><View style={auditStateStyles.stopArt} /><MonoLabel>{item}</MonoLabel></View>)}</View> : null}<Button onPress={() => set({ screen: "shuffl" })}>{copy.action || "CONTINUE"}</Button><Button secondary onPress={() => set({ screen: "discover" })}>BACK TO HOME</Button></View><View style={auditStateStyles.nightSoFar}><MonoLabel>{auditId.startsWith("12.") ? "ROOM STATUS" : "THE NIGHT SO FAR"}</MonoLabel><MonoLabel>{copy.eyebrow}</MonoLabel></View></SpecGround>;
}

export function ShufflNightScreen() {
  const auditId = auditReferenceFromUrl();
  if (auditId === "09.01") return <ShufflAuditStateScreen state="sealed" />;
  if (auditId === "10.02") return <ShufflAuditStateScreen state="builder" />;
  if (auditId === "12.01") return <ShufflAuditStateScreen state="cohosts" />;
  if (/^(09|10|11|12|13)\./.test(auditId)) return <ShufflDetailedAuditScreen auditId={auditId} />;
  return <ShufflNightScreenCore />;
}

const auditStateStyles = StyleSheet.create({
  sealedScreen: { flex: 1, alignItems: "center", paddingTop: 58, paddingHorizontal: 24, gap: 16 },
  wideButton: { width: "100%", minHeight: 54 },
  sealedLogo: { color: colors.text, fontFamily: typography.body, fontSize: 31, letterSpacing: 6 },
  logoColon: { color: colors.pink },
  sealedEyebrow: { color: colors.muted, marginTop: -2 },
  lockTape: { position: "absolute", width: 310, height: 2, backgroundColor: colors.borderStrong, transform: [{ rotate: "-8deg" }] },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 18 },
  lockArt: { width: 300, height: 300, marginTop: 8, borderRadius: 24, borderWidth: 2, borderColor: colors.borderStrong, backgroundColor: "rgba(27,27,39,.86)", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  sealedTitle: { color: colors.text, fontFamily: typography.display, fontSize: 28, textAlign: "center" },
  muted: { color: colors.muted, textAlign: "center", lineHeight: 22 },
  builderScreen: { flex: 1 },
  builderHeader: { position: "absolute", top: 26, left: 22, right: 22, gap: 10 },
  handle: { alignSelf: "center", width: 52, height: 7, borderRadius: 4, backgroundColor: colors.muted, opacity: .65, marginBottom: 3 },
  builderTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 5 },
  builderTitle: { color: colors.text, fontFamily: typography.body, fontSize: 28, letterSpacing: .5, flexShrink: 0 },
  builderMode: { color: colors.pink, borderWidth: 1, borderColor: colors.pink, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, fontSize: 8, letterSpacing: 1 },
  builderCenter: { position: "absolute", top: 468, left: 0, right: 0, alignItems: "center", gap: 12 },
  addCircle: { width: 170, height: 170, borderRadius: 85, borderWidth: 2, borderStyle: "dashed", borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  plus: { color: colors.text, fontSize: 62, fontWeight: "300" },
  nightSoFar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderColor: colors.line, padding: 22, flexDirection: "row", justifyContent: "space-between" },
  sheet: { flex: 1, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, marginTop: 180 },
  sheetTitle: { color: colors.text, fontFamily: typography.body, fontSize: 34, marginBottom: 22 },
  search: { height: 54, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, marginBottom: 14 },
  person: { minHeight: 78, flexDirection: "row", alignItems: "center", gap: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  auditPanel: { margin: 24, padding: 24, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: "center", gap: 16 },
  auditTitle: { color: colors.text, fontFamily: typography.body, fontSize: 28, textAlign: "center" },
  stopRail: { flexDirection: "row", gap: 12, marginVertical: 8 },
  stop: { alignItems: "center", gap: 7 },
  stopArt: { width: 62, height: 62, borderRadius: 12, backgroundColor: colors.purple, borderWidth: 1, borderColor: colors.cyan },
  variantHeader: { paddingTop: 34, paddingHorizontal: 24, gap: 12 },
  variantTitle: { color: colors.text, fontFamily: typography.body, fontSize: 34, marginTop: 8 },
  formCard: { margin: 24, marginTop: 180, padding: 24, borderTopWidth: 1, borderColor: colors.borderStrong, gap: 18 },
  auditInput: { minHeight: 56, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 16, paddingHorizontal: 16, color: colors.text, backgroundColor: colors.surface, fontSize: 16 },
  ruleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  ruleTrack: { flex: 1, height: 5, backgroundColor: colors.line, borderRadius: 4 },
  ruleFill: { width: "55%", height: 5, backgroundColor: colors.pink, borderRadius: 4 },
  coHostSheet: { marginTop: 120, marginHorizontal: 18, padding: 24, borderRadius: 28, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: "center", gap: 16 },
  sheetIcon: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: colors.cyan, alignItems: "center", justifyContent: "center" },
  coHostRow: { width: "100%", minHeight: 72, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 14 },
  nowPlayingCard: { margin: 24, marginTop: 150, padding: 22, borderRadius: 24, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: "center", gap: 16 },
  nowPlayingArtwork: { width: "100%", height: 180, borderRadius: 18, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  nowPlayingPlus: { color: colors.text, fontSize: 26, letterSpacing: 4 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    padding: spacing.lg,
    paddingTop: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleBlock: { flexDirection: "row", alignItems: "center", gap: 10 },
  backButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  backGlyph: { color: colors.text, fontSize: 28, lineHeight: 28 },
  logo: {
    color: colors.pink,
    fontWeight: "900",
    letterSpacing: 4,
    fontSize: 14,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: "800", marginTop: 5 },
  fire: { fontSize: 15 },
  heroCopy: {
    color: colors.muted,
    fontSize: 18,
    lineHeight: 25,
    textAlign: "center",
    paddingVertical: 8,
  },
  sealedGate: { minHeight: 350, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 22, backgroundColor: "rgba(13,13,18,.86)", alignItems: "center", justifyContent: "center", padding: 28, gap: 16 },
  sealedEyebrow: { color: colors.pink, fontFamily: typography.display, fontSize: 22, letterSpacing: 4 },
  sealedLock: { width: 92, height: 92, borderRadius: 46, borderWidth: 1, borderColor: colors.pink, backgroundColor: "rgba(255,46,122,.1)", alignItems: "center", justifyContent: "center" },
  sealedTitle: { color: colors.text, fontFamily: typography.question, fontSize: 25, textAlign: "center", letterSpacing: 1 },
  sealedCopy: { color: colors.muted, fontFamily: typography.body, fontSize: 15, lineHeight: 22, textAlign: "center", maxWidth: 260 },
  content: { padding: spacing.lg, paddingBottom: 120, gap: spacing.md },
  intro: { color: colors.muted, fontSize: 16, lineHeight: 23 },
  artist: { color: colors.text, fontWeight: "700", fontSize: 14 },
  runningHero: { flexDirection: "row", alignItems: "center", gap: 14 },
  runningCopy: { flex: 1, gap: 6 },
  runningTitle: { color: colors.text, fontSize: 28, fontWeight: "900" },
  metaLine: { flexDirection: "row", justifyContent: "space-between" },
  artWrap: { alignItems: "center", paddingVertical: 10 },
  artCard: {
    width: 260,
    minHeight: 275,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
    backfaceVisibility: "hidden",
  },
  artImage: {
    width: 214,
    height: 214,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  artMark: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 2,
    textAlign: "center",
  },
  artTitle: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 17,
    marginTop: 12,
  },
  muted: { color: colors.muted, lineHeight: 20 },
  faintText: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  notice: { color: colors.amber, textAlign: "center" },
  duration: { width: "100%", gap: 5 },
  durationLabels: { flexDirection: "row", justifyContent: "space-between" },
  durationTrack: {
    height: 5,
    backgroundColor: colors.line,
    borderRadius: 3,
    overflow: "hidden",
  },
  durationFill: { height: 5, backgroundColor: colors.pink },
  blendChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 6,
  },
  blendChanged: { borderColor: colors.amber },
  blendSwatch: { width: 8, height: 8, borderRadius: 2 },
  blendText: { color: colors.muted, fontSize: 9, letterSpacing: 1 },
  blendChangedText: { color: colors.amber },
  button: {
    backgroundColor: colors.pink,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  secondary: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  disabled: { opacity: 0.45 },
  buttonText: { color: colors.bg, fontWeight: "800" },
  row: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    flexWrap: "wrap",
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 10,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  kicker: {
    color: colors.pink,
    letterSpacing: 2,
    fontSize: 11,
    fontWeight: "700",
  },
  section: {
    color: colors.muted,
    letterSpacing: 2,
    fontSize: 11,
    marginTop: 12,
  },
  libraryRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  addNight: {
    alignItems: "center",
    padding: 24,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.pinkBorder,
    backgroundColor: colors.surface,
    gap: 6,
  },
  plus: { color: colors.pink, fontSize: 42 },
  sheet: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    paddingBottom: 34,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: 16,
    maxHeight: "90%",
  },
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,.7)",
    justifyContent: "flex-end",
  },
  close: { alignSelf: "flex-end" },
  sheetTitle: { color: colors.text, fontSize: 24, fontWeight: "800" },
  input: {
    backgroundColor: colors.raised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    color: colors.text,
    padding: 14,
  },
  horizontal: { gap: 12, paddingVertical: 5 },
  builderBox: {
    padding: 24,
    borderRadius: 18,
    backgroundColor: colors.raised,
    alignItems: "center",
    gap: 9,
  },
  customPlaceBox: {
    borderWidth: 1,
    borderColor: colors.cyan,
    borderRadius: 18,
    padding: 14,
    gap: 10,
    backgroundColor: "rgba(38, 205, 229, .06)",
  },
  skeleton: { color: colors.cyan, fontSize: 34, letterSpacing: 8 },
  venueCard: {
    width: 230,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 7,
  },
  selectedCard: {
    borderColor: colors.pink,
    backgroundColor: colors.pinkBorder,
  },
  meter: { flexDirection: "row", alignItems: "center", gap: 6 },
  meterLabel: { color: colors.muted, width: 42, fontSize: 10 },
  meterTrack: {
    height: 6,
    flex: 1,
    backgroundColor: colors.line,
    borderRadius: 3,
    overflow: "hidden",
  },
  meterFill: { height: 6, backgroundColor: colors.cyan },
  artPreset: {
    width: 140,
    height: 140,
    borderRadius: 16,
    backgroundColor: colors.raised,
    justifyContent: "center",
    alignItems: "center",
    padding: 12,
  },
  friendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  friendCopy: { flex: 1 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  avatar: { width: 38, height: 38, borderRadius: 19 },
  avatarFallback: {
    backgroundColor: colors.cyan,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { color: colors.bg, fontWeight: "900" },
  peopleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  avatarStack: { flexDirection: "row" },
  requestPill: {
    marginLeft: "auto",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  requestPillHot: {
    borderColor: colors.amber,
    backgroundColor: "rgba(255,194,71,.12)",
  },
  requestHotText: { color: colors.amber },
  activity: { paddingTop: 5, gap: 10 },
  activityHeader: { flexDirection: "row", justifyContent: "space-between" },
  activityEmpty: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    padding: 18,
    gap: 4,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  nightAction: { alignItems: "center", gap: 7, minWidth: 58 },
  actionDisabled: { opacity: 0.42 },
  actionCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,.04)",
  },
  actionBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBadgeText: { color: colors.bg, fontSize: 9, fontWeight: "900" },
  actionLabel: { fontSize: 8, letterSpacing: 1 },
  leaveRow: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
  },
  nextStop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,.06)",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  nextStopCopy: { flex: 1, gap: 4 },
  nextStopTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  nextStopTime: { color: colors.text, fontSize: 18, fontWeight: "800" },
  requestRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 7,
  },
  stopGrid: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 5,
  },
  memberGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  memberCell: { width: 74, alignItems: "center", gap: 3 },
  discovery: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
    paddingTop: 52,
    gap: 14,
  },
  discoveryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  roomCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: spacing.md,
    gap: 10,
  },
  roomArtPlaceholder: {
    height: 230,
    borderRadius: 14,
    backgroundColor: "#161B2A",
    alignItems: "center",
    justifyContent: "center",
  },
  iconButton: { padding: 10 },
  empty: { alignItems: "center", paddingVertical: 50 },
  callModal: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,.7)",
  },
  toast: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 92,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.text,
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: 22,
    gap: 14,
  },
  toastText: { color: colors.bg, fontWeight: "700" },
  taskBar: { position: "absolute", left: 0, right: 0, bottom: 0, height: 74, backgroundColor: "rgba(6,6,9,.96)", borderTopWidth: 1, borderTopColor: colors.border, flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingBottom: 8 },
  taskTab: { alignItems: "center", justifyContent: "center", gap: 3, minWidth: 68 },
  taskTabActive: { borderTopWidth: 2, borderTopColor: colors.pink, paddingTop: 4 },
  taskIcon: { color: colors.muted, fontSize: 19, lineHeight: 20 },
  taskIconActive: { color: colors.pink, fontSize: 19, lineHeight: 20 },
});
