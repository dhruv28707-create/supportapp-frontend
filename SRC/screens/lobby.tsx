import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  Modal,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { useToken } from "../context/TokenContext";
import {
  FALLBACK_PERSONALITY,
  TIER_UNLOCKS,
  getRequiredPlan,
  isStrangerPersonality,
  VALID_PERSONALITIES,
  VALID_RELIGIONS,
} from "../constants";
import TrialBanner from "../components/TrialBanner";
import { colors } from "../theme";

type LobbyNavProp = NativeStackNavigationProp<RootStackParamList, "Lobby">;

const PERSONALITY_COLORS: Record<string, {
  bg: string;
  border: string;
  selectedBg: string;
  labelColor: string;
  selectedLabelColor: string;
}> = {
  Father: {
    bg: "#E0EFFF",
    border: "#6CA6D9",
    selectedBg: "#C5DEFA",
    labelColor: "#003366",
    selectedLabelColor: "#002244",
  },
  Mother: {
    bg: "#EDE7F6",
    border: "#B39DDB",
    selectedBg: "#D8C4F0",
    labelColor: "#3D007A",
    selectedLabelColor: "#2A0050",
  },
  Brother: {
    bg: "#E8F5E9",
    border: "#66BB6A",
    selectedBg: "#C8E6C9",
    labelColor: "#1B5E20",
    selectedLabelColor: "#003300",
  },
  Sister: {
    bg: "#FFE4EE",
    border: "#FF69B4",
    selectedBg: "#FFB6C1",
    labelColor: "#7A0020",
    selectedLabelColor: "#5C001A",
  },
  "Best Friend": {
    bg: "#FFF3EC",
    border: "#FFAB8F",
    selectedBg: "#FFDAB9",
    labelColor: "#7A3000",
    selectedLabelColor: "#5C2200",
  },
  Mentor: {
    bg: "#FFFDE7",
    border: "#C8B560",
    selectedBg: "#FFF176",
    labelColor: "#5C5000",
    selectedLabelColor: "#4A4000",
  },
  Guide: {
    bg: "#F5F0FF",
    border: "#9575CD",
    selectedBg: "#EDE0FF",
    labelColor: "#4A007A",
    selectedLabelColor: "#2A0050",
  },
  Stranger: {
    bg: "#ECEFF1",
    border: "#78909C",
    selectedBg: "#CFD8DC",
    labelColor: "#263238",
    selectedLabelColor: "#102027",
  },
  Custom: {
    bg: "#F5F0F0",
    border: colors.primary,
    selectedBg: "#F0E0D0",
    labelColor: colors.text,
    selectedLabelColor: colors.primaryDarker,
  }
};

const RELIGION_COLORS: Record<string, {
  bg: string;
  border: string;
  activeBg: string;
  labelColor: string;
}> = {
  islamic:   { bg: "#E8F5E9", border: "#66BB6A", activeBg: "#C8E6C9", labelColor: "#003300" },
  hindu:     { bg: "#FFF0F0", border: "#FF9999", activeBg: "#FFD6D6", labelColor: "#5C0000" },
  christian: { bg: "#F3E5F5", border: "#CE93D8", activeBg: "#E1BEE7", labelColor: "#2A005C" },
  buddhist:  { bg: "#EFEBE9", border: "#A1887F", activeBg: "#D7CCC8", labelColor: "#3E1E10" },
  jewish:    { bg: "#E8F4FD", border: "#64B5F6", activeBg: "#BBDEFB", labelColor: "#003366" },
  spiritual: { bg: "#FFFDE7", border: "#C8B560", activeBg: "#FFF176", labelColor: "#5C5000" },
  secular:   { bg: "#FAFAFA", border: "#BDBDBD", activeBg: "#F5F5F5", labelColor: "#333333" },
  General:   { bg: "#F5F0FF", border: "#9575CD", activeBg: "#EDE0FF", labelColor: "#4A007A" },
};

const personalities = [
  { id: "Father",      emoji: "👨", label: "Father"      },
  { id: "Mother",      emoji: "👩", label: "Mother"      },
  { id: "Brother",     emoji: "👦", label: "Brother"     },
  { id: "Sister",      emoji: "👧", label: "Sister"      },
  { id: "Best Friend", emoji: "💯", label: "Best Friend" },
  { id: "Mentor",      emoji: "🎓", label: "Mentor"      },
  { id: "Guide",       emoji: "🙏", label: "Guide"       },
  { id: "Stranger",    emoji: "🎭", label: "Stranger" },
];

const religions = [
  { id: "spiritual", label: "Spiritual", emoji: "✨" },
  { id: "secular",   label: "Secular",   emoji: "🌿" },
  { id: "islamic",   label: "Islamic",   emoji: "☪️" },
  { id: "hindu",     label: "Hindu",     emoji: "🕉️" },
  { id: "christian", label: "Christian", emoji: "✝️" },
  { id: "buddhist",  label: "Buddhist",  emoji: "☸️" },
  { id: "jewish",    label: "Jewish",    emoji: "✡️" },
];

export default function LobbyScreen() {
  const navigation = useNavigation<LobbyNavProp>();
  const {
    plan,
    isDeveloper,
    unlimited,
    accessiblePersonas,
    isTrial,
    loading,
    refreshFailed,
    refreshPlan,
  } = useToken();
  const [selected, setSelected] = useState<string>(FALLBACK_PERSONALITY);
  const [showReligionModal, setShowReligionModal] = useState(false);
  const [selectedReligion, setSelectedReligion] = useState("spiritual");

  // Until the server has answered for the first time we do not know what is
  // unlocked. Showing the free personalities as unlocked in that gap is what
  // made every launch flash Father/Mother/Brother/Sister, so the cards wait
  // (dimmed, not tappable) instead of guessing.
  const isChecking = loading && accessiblePersonas === null;

  // Which personalities are unlocked is decided by the SERVER: the free ones
  // (Brother and Sister), every one during the 7-day trial, and whichever the
  // user subscribed to. The server sends the final list as
  // `accessiblePersonas`; the old plan-based table below is only a fallback
  // for backends that predate it, or when the plan could not be loaded.
  // Locks are never decided from purchase history or cached client flags.
  const tierList = (TIER_UNLOCKS as Record<string, readonly string[]>)[String(plan)];
  const unlockedPersonalities: readonly string[] =
    isDeveloper || unlimited
      ? VALID_PERSONALITIES
      : accessiblePersonas ?? tierList ?? TIER_UNLOCKS.free;
  const unlockedKey = unlockedPersonalities.join("|");

  const lockedMessage = (personaId: string) =>
    accessiblePersonas
      ? `${personaId} isn't part of your plan yet. Subscribe to it to unlock!`
      : `${personaId} needs the ${getRequiredPlan(personaId) === 'ultimate' ? 'Ultimate' : 'Pro'} plan. Upgrade to unlock!`;

  // Keep the highlighted card on something the user can actually open.
  useEffect(() => {
    if (isChecking) return;
    if (!unlockedPersonalities.includes(selected)) {
      setSelected(unlockedPersonalities[0] ?? FALLBACK_PERSONALITY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChecking, unlockedKey, selected]);

  const handlePersonalitySelect = (id: string) => {
    if (isChecking) return;
    if (!unlockedPersonalities.includes(id)) {
      Alert.alert(
        "Locked 🔒",
        lockedMessage(id),
        [
          { text: "Maybe Later", style: "cancel" },
          { text: isTrial ? "See plans ✨" : "Subscribe ✨", onPress: () => navigation.navigate("Paywall") },
        ]
      );
      return;
    }
    setSelected(id);
    if (id === "Guide") {
      setShowReligionModal(true);
    }
  };

  const getReligionLabel = (id: string) => {
    const r = religions.find((item) => item.id === id);
    return r ? r.label : id;
  };

  const handleChat = () => {
    if (isChecking) return;
    if (!unlockedPersonalities.includes(selected)) {
      Alert.alert(
        "Locked 🔒",
        lockedMessage(selected),
        [
          { text: "Maybe Later", style: "cancel" },
          { text: "Subscribe ✨", onPress: () => navigation.navigate("Paywall") },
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

  const getCardColors = (id: string, isSelected: boolean) => {
    if (id === "Guide" && isSelected) {
      const rc = RELIGION_COLORS[selectedReligion] ?? RELIGION_COLORS.General;
      return { bg: rc.activeBg, border: rc.border, labelColor: rc.labelColor };
    }
    const cardColors = PERSONALITY_COLORS[id] ?? PERSONALITY_COLORS.Custom;
    return {
      bg: isSelected ? cardColors.selectedBg : cardColors.bg,
      border: isSelected ? cardColors.border : "transparent",
      labelColor: isSelected ? cardColors.selectedLabelColor : cardColors.labelColor,
    };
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

      <View style={styles.content}>
        <TrialBanner compact />

        <Text style={styles.sectionTitle}>Choose Your Companion</Text>
        <Text style={styles.sectionSub}>Who do you want to talk to today?</Text>

        {isChecking && (
          <View style={styles.checkingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.checkingText}>Getting your companions ready…</Text>
          </View>
        )}
        {!isChecking && refreshFailed && accessiblePersonas === null && (
          <TouchableOpacity
            style={styles.checkingRow}
            onPress={() => refreshPlan().catch(() => {})}
            activeOpacity={0.7}
          >
            <Text style={styles.checkingText}>Couldn't load your plan. Tap to retry.</Text>
          </TouchableOpacity>
        )}

        <ScrollView
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
        >

          {personalities.map((p) => {
            const isSelected = selected === p.id;
            const isLocked = !isChecking && !unlockedPersonalities.includes(p.id);
            const cardColors = getCardColors(p.id, isSelected);

            const cardStyle = { backgroundColor: cardColors.bg, borderColor: cardColors.border };
            const isStranger = isStrangerPersonality(p.id);

            return (
              <TouchableOpacity
                key={p.id}
                style={[
                  styles.card,
                  cardStyle,
                  isSelected && styles.cardSelected,
                  isLocked && styles.cardLocked,
                  isChecking && styles.cardChecking,
                ]}
                onPress={() => handlePersonalitySelect(p.id)}
                disabled={isChecking}
                activeOpacity={0.8}
              >
                {isLocked && (
                  <View style={styles.proBadge}>
                    <Text style={styles.proText}>🔒</Text>
                  </View>
                )}
                <Text style={styles.cardEmoji}>{p.emoji}</Text>
                <Text style={[styles.cardLabel, { color: cardColors.labelColor }]}>
                  {p.label}
                </Text>
                {isStranger && (
                  <Text style={styles.strangerSub}>Anonymous · No history</Text>
                )}
                {isSelected && p.id === "Guide" && (
                  <Text style={[styles.religionTag, { color: RELIGION_COLORS[selectedReligion]?.border ?? "#9575CD" }]}>
                    {getReligionLabel(selectedReligion)}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.startButton, isChecking && styles.startButtonDisabled]}
          onPress={handleChat}
          disabled={isChecking}
          activeOpacity={0.85}
        >
          <Text style={styles.startButtonText}>
            Start Chat {selected === "Guide" ? `· ${getReligionLabel(selectedReligion)}` : selected === "Stranger" ? "· Anonymous" : ""}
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
            <Text style={styles.modalTitle}>Select Your Faith</Text>
            <Text style={styles.modalSub}>
              Your Guide will speak with wisdom from your tradition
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
  cardChecking: { opacity: 0.45 },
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
    paddingHorizontal: 20,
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
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingBottom: 120,
  },
  card: {
    width: "47%",
    borderWidth: 1.5,
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: "center",
    marginBottom: 14,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
  },
  cardEmoji: { fontSize: 36, marginBottom: 8 },
  cardSelected: { borderWidth: 2 },
  cardLocked: { opacity: 0.5 },
  cardLabel: { fontSize: 15, fontWeight: "600" },
  religionTag: { fontSize: 11, marginTop: 4, fontWeight: "500" },
  proBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "#E8A84A",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  proText: { fontSize: 10, fontWeight: "800", color: "#FFF", letterSpacing: 0.5 },
  freeBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "#2E7D32",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  freeBadgeText: { fontSize: 10, fontWeight: "800", color: "#FFF", letterSpacing: 0.5 },
  strangerSub: { fontSize: 11, marginTop: 4, fontWeight: "500", color: "#546E7A", textAlign: "center" },
  strangerNote: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 8 },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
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