import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import auth, { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { colors } from "../theme";
import { isAuthGateHeld, subscribeAuthGate } from "../utils/authGate";

import AuthScreen from "../screens/auth-screen";
import LoginScreen from "../screens/LoginScreen";
import RegisterScreen from "../screens/RegisterScreen";
import Lobby from "../screens/lobby";
import Chat from "../screens/chat";
import PaywallScreen from "../screens/paywall";
import ConversationHistoryScreen from "../screens/ConversationHistoryScreen";
import SettingsScreen from "../screens/Settingsscreen";
import PolicyScreen from "../screens/Policyscreen";
import UsageScreen from "../screens/UsageScreen";
import DeveloperScreen from "../screens/DeveloperScreen";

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
  Developer: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});

export default function AppNavigator() {
  const [user, setUser] = useState<FirebaseAuthTypes.User | null>(null);
  const [loading, setLoading] = useState(true);
  // While LoginScreen is still verifying a Google account, stay on the guest
  // stack even though Firebase already has a session.
  const [gateHeld, setGateHeld] = useState(isAuthGateHeld());

  useEffect(() => subscribeAuthGate(() => setGateHeld(isAuthGateHeld())), []);

  useEffect(() => {
    const unsubscribe = auth().onAuthStateChanged((currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const effectiveUser = gateHeld ? null : user;

  return (
    // Key forces a full nav-state reset on sign-in/out. Without this, routes
    // that exist in both stacks (Policy) are preserved across the auth flip,
    // so logging out from Settings could leave you stranded on Policy
    // instead of landing on Auth/Login.
    <Stack.Navigator key={effectiveUser ? 'authed' : 'guest'} screenOptions={{ headerShown: false }}>
      {effectiveUser ? (
        <>
          <Stack.Screen name="Lobby" component={Lobby} />
          <Stack.Screen name="chat" component={Chat} />
          <Stack.Screen name="Paywall" component={PaywallScreen} />
          <Stack.Screen name="ConversationHistory" component={ConversationHistoryScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Usage" component={UsageScreen} />
          <Stack.Screen name="Developer" component={DeveloperScreen} />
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
}