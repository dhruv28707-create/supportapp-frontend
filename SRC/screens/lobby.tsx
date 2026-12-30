import React, { useState, useRef } from "react";
import {
  StyleSheet,
  useWindowDimensions,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  Modal,
  Alert,
} from "react-native";
import { Skeleton } from "../components/LoadingFeedback";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { useToken } from "../context/TokenContext";
import {
  FALLBACK_PERSONALITY,
  TIER_UNLOCKS,
  getRequiredPlan,
  VALID_PERSONALITIES,
  VALID_RELIGIONS,
} from "../constants";
import TrialBanner from "../components/TrialBanner";
import { colors, companionThemes } from "../theme";

type LobbyNavProp = NativeStackNavigationProp<RootStackParamList, "Lobby">;

const RELIGION_COLORS: Record<string, {
  bg: string;
  border: string;
  activeBg: string;
  labelColor: string;
}> = {
  spiritual: { bg: "#FFFDE7", border: "#C8B560", activeBg: "#FFF176", labelColor: "#5C5000" },
  humanity:  { bg: "#FAFAFA", border: "#BDBDBD", activeBg: "#F5F5F5", labelColor: "#333333" },
  General:   { bg: "#F5F0FF", border: "#9575CD", activeBg: "#EDE0FF", labelColor: "#4A007A" },
};

const personalities = [
  { id: "Father",      emoji: "👨", description: "Talk through a tough decision with someone steady who believes in you." },
  { id: "Mother",      emoji: "👩", description: "Tell me about your day, even the parts you kept to yourself. I will listen." },
  { id: "Brother",     emoji: "👦", description: "Vent, joke around or ask for an honest second opinion. I have your back." },
  { id: "Sister",      emoji: "👧", description: "Talk about relationships, little worries or big feelings without being judged." },
  { id: "Best Friend", emoji: "💯", description: "Share the good news, the messy bits and the things only a friend would get." },
  { id: "Mentor",      emoji: "🎓", description: "Untangle a problem, explore your options and find one next step you can take." },
  { id: "Guide",       emoji: "🙏", description: "Explore what matters to you through spiritual reflection or everyday compassion." },
  { id: "Stranger",    emoji: "🎭", description: "Speak freely in an anonymous chat. No conversation history is saved." },
];

const wheel = [personalities[personalities.length - 1], ...personalities, personalities[0]];

const religions = [
  { id: "spiritual", label: "Spiritual", emoji: "✨" },
  { id: "humanity",  label: "Humanity",  emoji: "🌿" },
];

export default function LobbyScreen() {
  const navigation = useNavigation<LobbyNavProp>();
  const {
    plan,
    unlimited,
    accessiblePersonas,
    isTrial,
    loading,
    refreshFailed,
    refreshPlan,
  } = useToken();
  const { width } = useWindowDimensions();
  const step = Math.min(400, Math.round(width * 0.8));
  const carousel = useRef<ScrollView>(null);
  const [index, setIndex] = useState(() => personalities.findIndex(p => p.id === FALLBACK_PERSONALITY));
  const selected = personalities[index].id;
  const theme = companionThemes[selected];
  const moveTo = (page: number, animated = true) =>
    carousel.current?.scrollTo({ x: page * step, animated });
  const [showReligionModal, setShowReligionModal] = useState(false);
  const [selectedReligion, setSelectedReligion] = useState("spiritual");

  const isChecking = loading && accessiblePersonas === null;

  // Which personalities are unlocked is decided by the SERVER: the free ones
  // (Brother and Sister), every one during the 7-day trial, and whichever the
  // user subscribed to. The server sends the final list as
  // `accessiblePersonas`; the old plan-based table below is only a fallback
  // for backends that predate it, or when the plan could not be loaded.
  // Locks are never decided from purchase history or cached client flags.
  const tierList = (TIER_UNLOCKS as Record<string, readonly string[]>)[String(plan)];
  const unlockedPersonalities: readonly string[] =
    unlimited
      ? VALID_PERSONALITIES
      : accessiblePersonas ?? tierList ?? TIER_UNLOCKS.free;
  const locked = !unlockedPersonalities.includes(selected);

  const lockedMessage = (personaId: string) =>
    accessiblePersonas
      ? `${personaId} isn't part of your plan yet. Subscribe to it to unlock!`
      : `${personaId} needs the ${getRequiredPlan(personaId) === 'ultimate' ? 'Ultimate' : 'Pro'} plan. Upgrade to unlock!`;

  const getReligionLabel = (id: string) => {
    const r = religions.find((item) => item.id === id);
    return r ? r.label : id;
  };

  const handleChat = () => {
    if (isChecking) return;
    if (locked) {
      Alert.alert(
        "Locked 🔒",
        lockedMessage(selected),
        [
          { text: "Maybe Later", style: "cancel" },
          { text: isTrial ? "See plans" : "Subscribe ✨", onPress: () => navigation.navigate("Paywall") },
        ]
      );
      return;
    }
    const safeReligion = (VALID_RELIGIONS as readonly string[]).includes(selectedReligion)
      ? selectedReligion
      : "spiritual";
    if (selected === "Guide") {
      navigation.navigate("chat", { personality: "Guide", religionSubType: safeReligion });
    } else {
      navigation.navigate("chat", { personality: selected });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>SafeSpace</Text>
          <Text style={styles.headerSub}>You are not alone 🌿</Text>
        </View>

        <TouchableOpacity
          style={styles.settingsBtn}
          onPress={() => navigation.navigate("Settings")}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
        >
          <Text style={styles.settingsIcon}>⚙</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ paddingHorizontal: 20 }}>
          <TrialBanner compact />

          <Text style={styles.sectionTitle}>Choose Your Companion</Text>
          <Text style={styles.sectionSub}>Swipe to find someone to talk to.</Text>

          {!isChecking && refreshFailed && accessiblePersonas === null && (
            <TouchableOpacity
              style={styles.checkingRow}
              onPress={() => refreshPlan().catch(() => {})}
              activeOpacity={0.7}
            >
              <Text style={styles.checkingText}>Couldn't load your plan. Tap to retry.</Text>
            </TouchableOpacity>
          )}

        </View>
        {isChecking ? <Skeleton screen="companions" /> : (
          <View style={styles.picker}>
            <ScrollView
              key={step}
              ref={carousel}
              horizontal
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: (width - step) / 2 }}
              onContentSizeChange={() => moveTo(index + 1, false)}
              snapToInterval={step}
              disableIntervalMomentum
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={({ nativeEvent }) => {
                const page = Math.round(nativeEvent.contentOffset.x / step);
                setIndex((page + personalities.length - 1) % personalities.length);
              }}
              onMomentumScrollEnd={({ nativeEvent }) => {
                const page = Math.round(nativeEvent.contentOffset.x / step);
                setIndex((page + personalities.length - 1) % personalities.length);
                // The two end cards mirror the opposite end for a continuous swipe.
                if (page === 0) moveTo(personalities.length, false);
                if (page === wheel.length - 1) moveTo(1, false);
              }}
            >
              {wheel.map((p, page) => {
                const palette = companionThemes[p.id];
                const active = page === index + 1;
                const unavailable = !unlockedPersonalities.includes(p.id);
                return (
                  <View key={page} style={{ width: step, padding: 7 }}
                    accessibilityElementsHidden={!active}
                    importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
                    <View style={[styles.card, { backgroundColor: palette.aiBubbleBg, borderColor: palette.headerBg }]}>
                      {unavailable && <Text style={[styles.lock, { color: palette.aiBubbleText }]}>Locked</Text>}
                      <View style={[styles.portrait, { backgroundColor: palette.headerBg }]}>
                        <Text style={styles.cardEmoji} allowFontScaling={false}>{p.emoji}</Text>
                      </View>
                      <Text style={[styles.cardLabel, { color: palette.aiBubbleText }]}>{p.id}</Text>
                      <Text style={[styles.description, { color: palette.aiBubbleText }]}>{p.description}</Text>
                      {p.id === "Guide" && !unavailable && (
                        <TouchableOpacity accessibilityRole="button" style={styles.path}
                          onPress={() => setShowReligionModal(true)}>
                          <Text style={{ color: palette.aiBubbleText, fontWeight: "700" }}>
                            {getReligionLabel(selectedReligion)} · Change path
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.controls}>
              <TouchableOpacity style={styles.arrow} accessibilityRole="button" accessibilityLabel="Previous companion"
                onPress={() => moveTo(index)}>
                <Text style={styles.chevron}>{"\u2039"}</Text>
              </TouchableOpacity>
              <View style={styles.dots} accessible accessibilityLiveRegion="polite"
                accessibilityLabel={selected + ", " + (index + 1) + " of " + personalities.length}>
                {personalities.map((p, i) => (
                  <View key={p.id} style={[styles.dot, i === index && { width: 22, backgroundColor: theme.sendBtn }]} />
                ))}
              </View>
              <TouchableOpacity style={styles.arrow} accessibilityRole="button" accessibilityLabel="Next companion"
                onPress={() => moveTo(index + 2)}>
                <Text style={styles.chevron}>{"\u203a"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.startButton, isChecking && styles.startButtonDisabled]}
          onPress={handleChat}
          disabled={isChecking}
          activeOpacity={0.85}
        >
          <Text style={styles.startButtonText}>
            {isChecking ? "Start Chat" : locked ? "Unlock " + selected : "Chat with " + selected}
          </Text>
          <Text style={styles.startArrow}>→</Text>
        </TouchableOpacity>
        {selected === "Stranger" && (
          <Text style={styles.strangerNote}>No history is kept for Stranger chats.</Text>
        )}
      </View>

      <Modal
        visible={showReligionModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowReligionModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Choose Your Path</Text>
            <Text style={styles.modalSub}>
              Spiritual: inner peace, meaning and stillness. Humanity: compassion, connection and responsibility.
            </Text>

            <ScrollView style={styles.modalScroll}>
              {religions.map((r) => {
                const isActive = selectedReligion === r.id;
                const rc = RELIGION_COLORS[r.id] ?? RELIGION_COLORS.General;
                const rowStyle = {
                  backgroundColor: isActive ? rc.activeBg : rc.bg,
                  borderWidth: isActive ? 1.5 : 0.5,
                  borderColor: isActive ? rc.border : "#E0D0C0",
                };
                const labelStyle = { color: isActive ? rc.labelColor : colors.text };
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[styles.religionRow, rowStyle]}
                    onPress={() => {
                      setSelectedReligion(r.id);
                      setShowReligionModal(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.religionEmoji}>{r.emoji}</Text>
                    <Text style={[
                      styles.religionLabel,
                      labelStyle,
                      isActive && styles.religionLabelActive,
                    ]}>
                      {r.label}
                    </Text>
                    {isActive && (
                      <Text style={[styles.checkmark, { color: rc.border }]}>✓</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setShowReligionModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  checkingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
  },
  checkingText: { fontSize: 13, color: colors.textMuted },
  startButtonDisabled: { opacity: 0.5 },
  safe: { flex: 1, backgroundColor: colors.primary },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: colors.primary,
  },
  headerCopy: { flex: 1 },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.onPrimary,
    letterSpacing: 0.5,
  },
  headerSub: { fontSize: 13, color: colors.onPrimaryMuted, marginTop: 2 },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  settingsIcon: { color: colors.onPrimary, fontSize: 22, fontWeight: "700" },
  content: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 24,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  sectionSub: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 20,
  },
  picker: { flexGrow: 1, justifyContent: "center", paddingBottom: 14 },
  card: {
    flexGrow: 1, borderWidth: 2, borderRadius: 30, paddingHorizontal: 22, paddingVertical: 30,
    alignItems: "center", justifyContent: "center", minHeight: 300,
  },
  portrait: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center" },
  cardEmoji: { fontSize: 56 },
  cardLabel: { fontSize: 26, fontWeight: "800", marginTop: 16, textAlign: "center" },
  description: { fontSize: 16, lineHeight: 24, textAlign: "center", marginTop: 8 },
  lock: { fontSize: 12, fontWeight: "700", marginBottom: 8 },
  path: { marginTop: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 24, backgroundColor: "#FFFFFF" },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, marginTop: 10 },
  arrow: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: 23, backgroundColor: colors.primarySofter },
  chevron: { color: colors.primaryDarker, fontSize: 32, lineHeight: 36 },
  dots: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.borderStrong },
  strangerNote: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 8 },
  footer: {
    backgroundColor: colors.background,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 50,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  startButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    elevation: 4,
  },
  startButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  startArrow: { color: colors.onPrimary, fontSize: 18, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalBox: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,   
    alignItems: "center",
    maxHeight: "80%",
  },
  modalScroll: { width: "100%" },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.text, marginBottom: 4 },
  modalSub: { fontSize: 13, color: colors.textMuted, textAlign: "center", marginBottom: 20 },
  religionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    marginBottom: 8,
    width: "100%",
  },
  religionEmoji: { fontSize: 20, marginRight: 12 },
  religionLabel: { fontSize: 16, flex: 1, fontWeight: "500" },
  religionLabelActive: { fontWeight: "700" },
  checkmark: { fontSize: 16, fontWeight: "700" },
  modalCancel: { marginTop: 8, padding: 14, width: "100%", alignItems: "center" },
  modalCancelText: { color: colors.primaryDark, fontSize: 15, fontWeight: "600" },
});
