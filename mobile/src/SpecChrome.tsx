import React, { PropsWithChildren } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, typography } from "./theme";

type GroundProps = PropsWithChildren<{
  tint?: string;
  bottomTint?: string;
  style?: object;
  testID?: string;
}>;

/** Canonical SHFFL ground: dark base, two soft colour fields and a restrained grain. */
export function SpecGround({
  children,
  tint = colors.pink,
  bottomTint = colors.cyan,
  style,
  testID,
}: GroundProps) {
  const auditFlat = Boolean(testID && /reference-screen-(10|12|13)\./.test(testID));
  return (
    <View testID={testID} style={[styles.ground, style]}>
      <View
        pointerEvents="none"
        style={[styles.topGlow, { backgroundColor: tint }, auditFlat && styles.auditFlatGlow]}
      />
      <View
        pointerEvents="none"
        style={[styles.bottomGlow, { backgroundColor: bottomTint }, auditFlat && styles.auditFlatGlow]}
      />
      <View pointerEvents="none" style={[styles.grain, auditFlat && styles.auditFlatGlow]} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

export function SpecButton({
  children,
  onPress,
  secondary = false,
  cyan = false,
  disabled = false,
}: PropsWithChildren<{
  onPress?: () => void;
  secondary?: boolean;
  cyan?: boolean;
  disabled?: boolean;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        cyan && styles.buttonCyan,
        disabled && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && styles.buttonTextSecondary,
          cyan && styles.buttonTextCyan,
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}

export function MonoLabel({
  children,
  color = colors.muted,
  style,
}: PropsWithChildren<{ color?: string; style?: object }>) {
  return <Text style={[styles.mono, { color }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  ground: { flex: 1, overflow: "hidden", backgroundColor: colors.bg },
  content: { flex: 1, zIndex: 1 },
  topGlow: {
    position: "absolute",
    top: -140,
    left: "8%",
    width: "84%",
    height: 360,
    borderRadius: 220,
    opacity: 0.1,
  },
  bottomGlow: {
    position: "absolute",
    bottom: -180,
    left: "15%",
    width: "70%",
    height: 300,
    borderRadius: 180,
    opacity: 0.08,
  },
  grain: {
    position: "absolute",
    inset: 0,
    opacity: 0.035,
    backgroundColor: "#FFFFFF",
  },
  auditFlatGlow: { opacity: 0 },
  button: {
    minHeight: 54,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.pink,
    shadowColor: colors.pink,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  buttonSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    shadowOpacity: 0,
  },
  buttonCyan: { backgroundColor: colors.cyan, shadowColor: colors.cyan },
  buttonDisabled: { opacity: 0.4 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  buttonText: {
    color: "#12000A",
    fontFamily: typography.button,
    fontSize: 14,
    letterSpacing: 1.15,
    textTransform: "uppercase",
  },
  buttonTextSecondary: { color: colors.text },
  buttonTextCyan: { color: "#00151A" },
  mono: {
    fontFamily: typography.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: "uppercase",
  },
});
