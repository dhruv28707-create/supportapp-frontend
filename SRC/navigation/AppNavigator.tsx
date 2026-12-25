import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import auth, { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { colors } from "../theme";
import { isAuthGateHeld, subscribeAuthGate } from "../utils/authGate";
import { hasRecordedAdultAge } from "../services/ageEligibilityApi";

import EmailCodeScreen from "../screens/EmailCodeScreen";
import { TokenProvider } from "../context/TokenContext";
import AuthScreen from "../screens/auth-screen";
import LoginScreen from "../screens/LoginScreen";
import firestore from "@react-native-firebase/firestore";
import RegisterScreen, { RegistrationForm } from "../screens/RegisterScreen";
import Lobby from "../screens/lobby";
import Chat from "../screens/chat";
import PaywallScreen from "../screens/paywall";
import ConversationHistoryScreen from "../screens/ConversationHistoryScreen";
import SettingsScreen from "../screens/Settingsscreen";
import PolicyScreen from "../screens/Policyscreen";
import UsageScreen from "../screens/UsageScreen";
import AgeEligibilityScreen from "../screens/AgeEligibilityScreen";
import AdminNotifyScreen from "../screens/AdminNotifyScreen";

export type RootStackParamList = {
  Auth: undefined;
  Login: undefined;
  Register: undefined;
  Lobby: undefined;
  chat: { personality: string; religionSubType?: string; conversationId?: string };
  Paywall: undefined;
  Policy: { tab: string };
  ConversationHistory: { filterPersonality? : string} | undefined;
  Settings: { initialPolicyTab?: string } | undefined;
  Usage: undefined;
  AgeVerification: undefined;
  AdminNotify: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.background,
  },
});

export default function AppNavigator({ splash }: { splash: React.ReactElement | null }) {
  const [user, setUser] = useState<FirebaseAuthTypes.User | null>(null);
  const [loading, setLoading] = useState(true);
  // While LoginScreen is still verifying a Google account, stay on the guest
  // stack even though Firebase already has a session.
  const [gateHeld, setGateHeld] = useState(isAuthGateHeld());
  const [verified, setVerified] = useState(false);
  const [resumeSignup, setResumeSignup] = useState(false);
  const [ageEligible, setAgeEligible] = useState<boolean | null>(null);

  useEffect(() => subscribeAuthGate(() => setGateHeld(isAuthGateHeld())), []);

  useEffect(() => {
    const unsubscribe = auth().onAuthStateChanged((currentUser) => {
      setVerified(false);
      setResumeSignup(false);
      setAgeEligible(null);
      setUser(currentUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || gateHeld || !verified) {
      setAgeEligible(null);
      return;
    }
    let active = true;
    hasRecordedAdultAge()
      .then(async eligible => {
        if (!active) return;
        // A terminated signup may leave only the Firebase identity. Collect the
        // missing details again without requesting or storing another password.
        if (!eligible) {
          const profile = await firestore().collection('users').doc(user.uid).get({ source: 'server' });
          if (active) setResumeSignup(!profile.exists());
        }
        if (active) setAgeEligible(eligible);
      })
      .catch(() => active && setAgeEligible(false));
    return () => {
      active = false;
    };
  }, [user, gateHeld, verified]);

  // Check the session and age during the animation, before exposing any routes.
  const effectiveUser = gateHeld ? null : user;
  if (splash || (effectiveUser && !verified)) {
    return (
      <>
        {splash}
        {effectiveUser && !verified && (
          <EmailCodeScreen key={effectiveUser.uid} user={effectiveUser}
            hidden={!!splash} onComplete={() => setVerified(true)} />
        )}
      </>
    );
  }
  if (loading || (effectiveUser && ageEligible === null)) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const stack = (
    // Key forces a full nav-state reset on sign-in/out. Without this, routes
    // that exist in both stacks (Policy) are preserved across the auth flip,
    // so logging out from Settings could leave you stranded on Policy
    // instead of landing on Auth/Login.
    <Stack.Navigator key={effectiveUser ? 'authed' : 'guest'} screenOptions={{ headerShown: false }}>
      {effectiveUser && ageEligible ? (
        <>
          <Stack.Screen name="Lobby" component={Lobby} />
          <Stack.Screen name="chat" component={Chat} />
          <Stack.Screen name="Paywall" component={PaywallScreen} />
          <Stack.Screen name="ConversationHistory" component={ConversationHistoryScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Usage" component={UsageScreen} />
          <Stack.Screen name="AdminNotify" component={AdminNotifyScreen} />
          <Stack.Screen name="Policy" component={PolicyScreen} />
        </>
      ) : effectiveUser ? (
        <>
          <Stack.Screen name="AgeVerification">
            {() => resumeSignup
              ? <RegistrationForm onResume={() => setAgeEligible(true)} />
              : <AgeEligibilityScreen onVerified={() => setAgeEligible(true)} />}
          </Stack.Screen>
          <Stack.Screen name="Policy" component={PolicyScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Auth" component={AuthScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          {/* Policy stays in the guest stack so Login/Register "Read Terms"
              links work. Settings/Usage are auth-only and intentionally
              omitted here so a sign-out can never retain them. */}
          <Stack.Screen name="Policy" component={PolicyScreen} />
        </>
      )}
    </Stack.Navigator>
  );
  return effectiveUser && ageEligible ? <TokenProvider>{stack}</TokenProvider> : stack;
}
