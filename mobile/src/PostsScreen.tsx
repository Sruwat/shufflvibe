import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, typography } from "./theme";
import { useApp } from "./store";
import { getService, PostComment, PostRecord } from "./services";
import { auditReferenceFromUrl } from "./auditHarness";

type PostView = "gallery" | "composer" | "sealed" | "post" | "comments" | "own" | "older1" | "older2";

export function PostsScreen() {
  const { set } = useApp();
  const auditId = auditReferenceFromUrl();
  const [view, setView] = useState<PostView>(() => {
    const initial: Record<string, PostView> = {
      "27.01": "gallery", "27.02": "gallery", "27.03": "composer",
      "27.04": "sealed", "27.06": "post", "27.07": "post", "27.08": "comments",
      "27.09": "own", "27.10": "own", "27.11": "gallery", "27.12": "older1",
      "27.13": "older2", "27.14": "sealed",
    };
    return initial[auditId] ?? "gallery";
  });
  const [liked, setLiked] = useState(false);
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<string[]>([]);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [postComments, setPostComments] = useState<PostComment[]>([]);
  const [caption, setCaption] = useState("");
  const service = getService();
  useEffect(() => { void service.listPosts().then(setPosts).catch(() => undefined); }, [service]);
  const activePost = posts[0];
  const title = view === "gallery" ? "YOUR NIGHT GALLERY" : view === "composer" ? "POST THIS NIGHT" : view === "comments" ? "COMMENTS" : view === "older1" ? "POSTS · 1–3 DAYS AGO" : view === "older2" ? "POSTS · 11–15 DAYS AGO" : "THE LONG WAY ROUND";
  const addComment = async () => { if (!comment.trim()) return; const body = comment.trim(); setComments((items) => [...items, body]); if (activePost) { const saved = await service.addPostComment(activePost.id, body); setPostComments((items) => [...items, saved]); } setComment(""); };
  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={() => set({ screen: "people" })}><Text style={styles.back}>‹</Text></Pressable>
      <Text style={styles.eyebrow}>PEOPLE · POSTS</Text>
      <Text style={styles.title}>{title}</Text>
      {view === "gallery" ? <>
        <View testID="reference-screen-27.02" style={styles.gallery}><Text style={styles.galleryTitle}>SUPPER AT NINE</Text><Text style={styles.body}>Four people · one night · sealed memories</Text><Pressable style={styles.primary} onPress={() => setView("composer")}><Text style={styles.primaryText}>POST THIS NIGHT</Text></Pressable></View>
        <Pressable testID="reference-screen-27.03" style={styles.route} onPress={() => setView("composer")}><Text style={styles.routeTitle}>POST THIS NIGHT</Text><Text style={styles.body}>Choose what this night means before you share it.</Text></Pressable>
      </> : null}
      {view === "composer" ? <View testID="reference-screen-27.03" style={styles.panel}><Text style={styles.eyebrow}>SEALED NIGHT</Text><TextInput value={caption} onChangeText={setCaption} placeholder="Give this night a title" placeholderTextColor={colors.muted} style={styles.input} /><Pressable style={styles.primary} onPress={() => void service.createPost({ title: caption || "THE LONG WAY ROUND", caption, sealed: true }).then((post) => { setPosts((items) => [post, ...items]); setView("post"); })}><Text style={styles.primaryText}>PUBLISH POST</Text></Pressable></View> : null}
      {view === "sealed" ? <Pressable testID="reference-screen-27.04" style={styles.sealed} onPress={() => setView("post")}><Text style={styles.lock}>🔒</Text><Text style={styles.routeTitle}>CLICK TO SEE THIS NIGHT</Text><Text style={styles.body}>Only friends can see this sealed gallery.</Text></Pressable> : null}
      {view === "post" || view === "own" ? <View testID={view === "own" ? "reference-screen-27.10" : "reference-screen-27.06"} style={styles.post}><Text style={styles.eyebrow}>YOU · LOUD GIVER · TONIGHT</Text><Text style={styles.postTitle}>{caption || "THE LONG WAY ROUND"}</Text><View style={styles.art}><Text style={styles.artText}>NIGHT PHOTO 1 / 3</Text></View><View style={styles.actions}><Pressable testID="reference-screen-27.07" onPress={() => setLiked((value) => !value)}><Text style={styles.action}>{liked ? "♥ LIKED" : "♡ LIKE"}</Text></Pressable><Pressable testID="reference-screen-27.08" onPress={() => setView("comments")}><Text style={styles.action}>○ {comments.length} COMMENTS</Text></Pressable><Pressable testID="reference-screen-27.09" onPress={() => setView("own")}><Text style={styles.action}>⋯</Text></Pressable></View></View> : null}
      {view === "comments" ? <View testID="reference-screen-27.08" style={styles.panel}>{comments.map((item, index) => <Text key={`${item}-${index}`} style={styles.body}>YOU · {item}</Text>)}<View style={styles.commentRow}><TextInput value={comment} onChangeText={setComment} placeholder="Add a comment" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1 }]} /><Pressable style={styles.button} onPress={addComment}><Text style={styles.buttonText}>SEND</Text></Pressable></View></View> : null}
      {(view === "older1" || view === "older2") ? <View style={styles.panel}><Text style={styles.routeTitle}>{view === "older1" ? "SUPPER AT NINE" : "DESSERT RUN"}</Text><Text style={styles.body}>A sealed night from your people. Tap to open the post.</Text><Pressable testID={view === "older1" ? "reference-screen-27.14" : "reference-screen-27.13"} style={styles.sealed} onPress={() => setView("sealed")}><Text style={styles.lock}>🔒</Text><Text style={styles.body}>CLICK TO SEE THE NIGHT</Text></Pressable></View> : null}
      <View style={styles.footer}><Pressable testID="reference-screen-27.12" style={styles.button} onPress={() => setView(view === "older1" ? "older2" : "older1")}><Text style={styles.buttonText}>VIEW OLDER</Text></Pressable><Pressable style={styles.button} onPress={() => set({ screen: "people" })}><Text style={styles.buttonText}>DONE</Text></Pressable></View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg }, content: { padding: 24, gap: 16 }, back: { color: colors.text, fontSize: 34 }, eyebrow: { color: colors.muted, fontFamily: typography.mono, fontSize: 10, letterSpacing: 1.6 }, title: { color: colors.text, fontFamily: typography.display, fontSize: 42 }, body: { color: colors.muted, fontFamily: typography.body, fontSize: 15, lineHeight: 22 }, gallery: { padding: 22, minHeight: 260, borderRadius: radius.card, backgroundColor: "#5E1738", justifyContent: "flex-end", gap: 12 }, galleryTitle: { color: colors.text, fontFamily: typography.display, fontSize: 34 }, panel: { padding: 18, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 14 }, route: { padding: 18, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 8 }, routeTitle: { color: colors.text, fontFamily: typography.display, fontSize: 27 }, sealed: { padding: 32, minHeight: 190, alignItems: "center", justifyContent: "center", gap: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: "#291421" }, lock: { fontSize: 38 }, post: { padding: 18, borderRadius: radius.card, borderWidth: 1, borderColor: colors.pinkBorder, backgroundColor: "#2D0B1D", gap: 16 }, postTitle: { color: colors.text, fontFamily: typography.display, fontSize: 36 }, art: { height: 260, borderRadius: radius.card, backgroundColor: "#7A284D", alignItems: "center", justifyContent: "center" }, artText: { color: colors.text, fontFamily: typography.mono }, actions: { flexDirection: "row", justifyContent: "space-between" }, action: { color: colors.pink, fontFamily: typography.mono, fontSize: 11 }, input: { minHeight: 52, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: radius.button, color: colors.text, backgroundColor: colors.bg }, primary: { padding: 16, borderRadius: radius.button, alignItems: "center", backgroundColor: colors.pink }, primaryText: { color: colors.bg, fontFamily: typography.button }, button: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.button, borderWidth: 1, borderColor: colors.borderStrong }, buttonText: { color: colors.text, fontFamily: typography.mono, fontSize: 10 }, commentRow: { flexDirection: "row", alignItems: "center", gap: 8 }, footer: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
});
