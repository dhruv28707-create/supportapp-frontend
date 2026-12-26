import { withAuthLimit } from "../services/authAttempts";
import { contactSupport, useSupportEmail } from "../services/support";
import React, { useState, useRef } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import auth from "@react-native-firebase/auth";
import { deferProfile, finishSignIn } from "../services/finishSignIn";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { useNavigation } from "@react-navigation/native";
import { colors, radius, spacing, shadow, typography } from "../theme";
import { normalizeEmail, isValidEmail, validProfileName, extractGoogleIdToken, friendlyAuthError } from "../utils/auth";
import { PASSWORD_RULES, failedPasswordRules } from "../utils/password";
import { assessDateOfBirth, DateOfBirthError, UnderageError, UNDERAGE_MESSAGE } from "../utils/age";
import { holdAuthGate, releaseAuthGate } from "../utils/authGate";
import DateOfBirthPicker, { formatDateOfBirth } from "../components/DateOfBirthPicker";

export default function RegisterScreen() {
  return <RegistrationForm />;
}

export function RegistrationForm({ onResume }: { onResume?: () => void }) {
  const supportEmail = useSupportEmail();
  const nav = useNavigation<any>();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [emergencyContact, setEmergencyContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const contactHintShown = useRef(false);

  const genders = ["Male", "Female", "Other", "Prefer not to say"];

  const getAdultDateOfBirth = (): string | null => {
    try {
      if (!dateOfBirth) throw new DateOfBirthError('Select your date of birth.');
      return assessDateOfBirth(formatDateOfBirth(dateOfBirth)).dateOfBirth;
    } catch (error) {
      Alert.alert(
        error instanceof UnderageError ? "SafeSpace is for adults" : "Date of birth",
        error instanceof UnderageError ? UNDERAGE_MESSAGE : error instanceof DateOfBirthError ? error.message : "Enter a valid date of birth."
      );
      return null;
    }
  };

  const handleEmergencyContactFocus = () => {
    if (contactHintShown.current) return;
    contactHintShown.current = true;
    Alert.alert(
      "Your Number is Safe",
      "Your emergency contact number is stored securely and will NEVER be misused, shared, or contacted by us without your consent.\n\nIt is only shown to you during a crisis moment inside the app — nothing else.\n\nIf you ever find this violated, email us immediately with proof:\n\n" + supportEmail,
      [
        { text: "Contact Us", onPress: () => contactSupport(supportEmail) },
        { text: "Got It", style: "default" },
      ]
    );
  };

  const handleRegister = async () => {
    const cleanEmail = normalizeEmail(email);
    if (!firstName.trim() || !lastName.trim() || (!onResume && (!cleanEmail || !password)) || !gender || !dateOfBirth) {
      Alert.alert("Missing Fields", "Please fill all required fields.");
      return;
    }
    if (!validProfileName(firstName.trim()) || !validProfileName(lastName.trim())) {
      Alert.alert("Check your name", "Use up to 80 characters per name. Letters, spaces, apostrophes, periods and hyphens are allowed.");
      return;
    }
    const adultDateOfBirth = getAdultDateOfBirth();
    if (!adultDateOfBirth) return;
    if (!onResume && !isValidEmail(cleanEmail)) {
      Alert.alert("Invalid Email", "That email address looks invalid. Please check it and try again.");
      return;
    }
    const failedRules = failedPasswordRules(password);
    if (!onResume && failedRules.length) {
      Alert.alert("Weak Password", "Password needs:\n• " + failedRules.join("\n• "));
      return;
    }
    const digitsOnly = emergencyContact.replace(/[ ()+-]/g, "");
    if (emergencyContact && (!/^\+?[0-9 ()-]+$/.test(emergencyContact) || !/^[0-9]{7,15}$/.test(digitsOnly))) {
      Alert.alert("Invalid Contact", "Emergency contact must be a valid phone number (7–15 digits).");
      return;
    }
    if (!agreedToTerms) {
      Alert.alert(
        "Please Accept Terms",
        "You must agree to our Terms & Conditions and Privacy Policy to create an account.",
        [
          { text: "Read Terms", onPress: () => nav.navigate("Policy", { tab: "terms" }) },
          { text: "OK", style: "cancel" },
        ]
      );
      return;
    }

    setLoading(true);
    let gateHeld = false;
    try {
      let uid = auth().currentUser?.uid;
      if (!onResume) {
        holdAuthGate();
        gateHeld = true;
        const credential = await withAuthLimit('register', () => auth().createUserWithEmailAndPassword(cleanEmail, password), cleanEmail);
        uid = credential.user.uid;
      }
      if (!uid) throw new Error("Please sign in again.");
      deferProfile(uid, adultDateOfBirth, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        gender,
        emergencyContact: digitsOnly || null,
      });
      if (onResume) {
        await finishSignIn(uid);
        onResume();
      }
    } catch (error: any) {
      Alert.alert("Registration Failed", friendlyAuthError(error, "Could not create your account. Please try again."));
    } finally {
      if (gateHeld) releaseAuthGate();
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    const adultDateOfBirth = getAdultDateOfBirth();
    if (!adultDateOfBirth) return;
    if (!agreedToTerms) {
      Alert.alert(
        "Please Accept Terms",
        "You must agree to our Terms & Conditions and Privacy Policy before continuing.",
        [
          { text: "Read Terms", onPress: () => nav.navigate("Policy", { tab: "terms" }) },
          { text: "OK", style: "cancel" },
        ]
      );
      return;
    }

    let gateHeld = false;
    try {
      setLoading(true);
      holdAuthGate();
      gateHeld = true;
      await GoogleSignin.hasPlayServices();
      const userInfo = await GoogleSignin.signIn();
      const idToken = extractGoogleIdToken(userInfo);
      if (!idToken) {
        Alert.alert("Google Sign-In Failed", "Could not retrieve account token. Please try again.");
        return;
      }
      const googleCredential = auth.GoogleAuthProvider.credential(idToken);
      const userCredential = await withAuthLimit('register', () => auth().signInWithCredential(googleCredential));
      const uid = userCredential.user.uid;
      deferProfile(uid, adultDateOfBirth);
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        // user cancelled, do nothing
      } else {
        Alert.alert("Google Sign-In Failed", friendlyAuthError(error, "Could not sign in with Google. Please try again."));
      }
    } finally {
      if (gateHeld) releaseAuthGate();
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.appName}>SafeSpace</Text>
        <Text style={styles.appTagline}>You are not alone</Text>
      </View>

      <ScrollView
        style={styles.formWrapper}
        contentContainerStyle={styles.formContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.welcomeText}>{onResume ? "Finish registration" : "Create Account"}</Text>
        <Text style={styles.welcomeSub}>Tell us a little about yourself</Text>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>First Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="Your first name"
            placeholderTextColor={colors.textFaint}
            value={firstName}
            onChangeText={setFirstName}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Last Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="Your last name"
            placeholderTextColor={colors.textFaint}
            value={lastName}
            onChangeText={setLastName}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Gender *</Text>
          <View style={styles.genderRow}>
            {genders.map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.genderBtn, gender === g && styles.genderBtnSelected]}
                onPress={() => setGender(g)}
                activeOpacity={0.8}
              >
                <Text style={[styles.genderText, gender === g && styles.genderTextSelected]}>
                  {g}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {!onResume && <>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Email *</Text>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor={colors.textFaint}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Password *</Text>
          <TextInput
            style={styles.input}
            placeholder="Create a strong password"
            placeholderTextColor={colors.textFaint}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {password.length > 0 &&
            PASSWORD_RULES.map((r) => (
              <Text
                key={r.label}
                style={[styles.hint, { color: r.test(password) ? "#2e7d32" : colors.textFaint }]}
              >
                {r.test(password) ? "✓" : "○"} {r.label}
              </Text>
            ))}
        </View>

        </>}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Date of Birth *</Text>
          <DateOfBirthPicker value={dateOfBirth} onChange={setDateOfBirth} />
          <Text style={styles.hint}>SafeSpace is available only to people aged 18 or older.</Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>
            Emergency Contact <Text style={styles.optional}>(optional)</Text>
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Phone number (7-15 digits)"
            placeholderTextColor={colors.textFaint}
            keyboardType="phone-pad"
            maxLength={32}
            value={emergencyContact}
            onChangeText={setEmergencyContact}
            onFocus={handleEmergencyContactFocus}
          />
          <Text style={styles.hint}>Only shown to you during a crisis moment — never shared</Text>
        </View>

        <View style={styles.termsRow}>
          <TouchableOpacity
            style={[styles.checkbox, agreedToTerms && styles.checkboxChecked]}
            onPress={() => setAgreedToTerms((prev) => !prev)}
            activeOpacity={0.8}
          >
            {agreedToTerms && <Text style={styles.checkboxTick}>✓</Text>}
          </TouchableOpacity>
          <Text
            style={styles.termsText}
            onPress={() => setAgreedToTerms((prev) => !prev)}
            suppressHighlighting
          >
            I agree to the{" "}
            <Text
              style={styles.termsLink}
              onPress={() => nav.navigate("Policy", { tab: "terms" })}
            >
              Terms & Conditions
            </Text>
            {" "}and{" "}
            <Text
              style={styles.termsLink}
              onPress={() => nav.navigate("Policy", { tab: "privacy" })}
            >
              Privacy Policy
            </Text>
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.primaryButton,
            (loading || !agreedToTerms) && styles.primaryButtonDisabled,
          ]}
          onPress={handleRegister}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryButtonText}>
            {loading ? "Saving..." : onResume ? "Finish registration" : "Create Account"}
          </Text>
        </TouchableOpacity>

        {onResume ? (
          <TouchableOpacity disabled={loading} onPress={() => auth().signOut()}>
            <Text style={styles.bottomLink}>Sign out</Text>
          </TouchableOpacity>
        ) : <>
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.googleBtn}
          onPress={handleGoogleSignIn}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.googleIcon}>G</Text>
          <Text style={styles.googleBtnText}>Continue with Google</Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          <Text style={styles.bottomPrompt}>Already have an account? </Text>
          <TouchableOpacity onPress={() => nav.navigate("Login")}>
            <Text style={styles.bottomLink}>Sign In</Text>
          </TouchableOpacity>
        </View>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  header: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
    backgroundColor: "transparent",
  },
  appName: {
    fontSize: typography.heading,
    fontWeight: "800",
    color: colors.onPrimary,
    letterSpacing: 0.5,
  },
  appTagline: { fontSize: 14, color: colors.onPrimaryMuted, marginTop: 4 },
  formWrapper: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  formContent: { padding: spacing.xxl, paddingBottom: 60 },
  welcomeText: {
    fontSize: typography.subsection,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  welcomeSub: { fontSize: typography.body, color: colors.textMuted, marginBottom: spacing.xl },
  inputGroup: { marginBottom: spacing.lg },
  inputLabel: {
    fontSize: typography.label,
    fontWeight: "600",
    color: colors.primaryDarker,
    marginBottom: spacing.sm,
    letterSpacing: 0.3,
  },
  optional: { fontWeight: "400", color: colors.textFaint },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    fontSize: typography.body,
    color: colors.text,
  },
  hint: { fontSize: typography.caption, color: colors.textFaint, marginTop: spacing.sm },
  genderRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  genderBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySofter,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  genderBtnSelected: { backgroundColor: colors.surfaceAlt, borderColor: colors.primary },
  genderText: { fontSize: typography.label, color: colors.primaryDarker, fontWeight: "500" },
  genderTextSelected: { color: colors.primary, fontWeight: "700" },
  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    marginBottom: spacing.lg,
    marginTop: spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxTick: { color: colors.onPrimary, fontSize: 13, fontWeight: "700" },
  termsText: { flex: 1, fontSize: typography.label, color: colors.primaryDarker, lineHeight: 20 },
  termsLink: { color: colors.primary, fontWeight: "700", textDecorationLine: "underline" },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    alignItems: "center",
    marginTop: spacing.sm,
    ...shadow.press,
  },
  primaryButtonDisabled: { backgroundColor: colors.primarySoft },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: typography.body,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: spacing.xl,
    gap: spacing.md,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.borderStrong },
  dividerText: { fontSize: typography.label, color: colors.textFaint, fontWeight: "500" },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    marginBottom: spacing.sm,
  },
  googleIcon: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.primary,
    width: 22,
    textAlign: "center",
  },
  googleBtnText: { color: colors.text, fontSize: typography.body, fontWeight: "600" },
  bottomRow: { flexDirection: "row", justifyContent: "center", marginTop: spacing.xl },
  bottomPrompt: { fontSize: typography.body, color: colors.textMuted },
  bottomLink: { fontSize: typography.body, color: colors.primary, fontWeight: "700" },
});
