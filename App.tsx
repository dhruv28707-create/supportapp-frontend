import React, { useEffect, useState } from "react";
import { setupNotifications } from "./SRC/utils/notification";
import { Platform, Text, View, StyleSheet } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AppNavigator from "./SRC/navigation/AppNavigator";
import { initializeAttestation } from "./SRC/api/client";
import SplashScreen from "./SRC/screens/SplashScreen";
import UpdatePrompt from "./SRC/components/UpdatePrompt";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { SupportContext } from "./SRC/services/support";
import { SUPPORT_EMAIL, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "./SRC/constants";

void initializeAttestation().catch(() => {});

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
  ...(GOOGLE_IOS_CLIENT_ID ? { iosClientId: GOOGLE_IOS_CLIENT_ID } : {}),
  offlineAccess: true,
  scopes: ['profile', 'email'],
});

if (__DEV__ && /placeholder|SET_ME_IN_ENV/i.test(GOOGLE_WEB_CLIENT_ID)) {
  console.warn(
    '[GoogleSignin] GOOGLE_WEB_CLIENT_ID is a placeholder. ' +
      'Set it in .env (must be the Web-application client from google-services.json / Firebase console) ' +
      'or every sign-in will fail with DEVELOPER_ERROR.'
  );
}

if (__DEV__ && Platform.OS === 'ios' && !GOOGLE_IOS_CLIENT_ID) {
  console.warn(
    '[GoogleSignin] GOOGLE_IOS_CLIENT_ID is not set. iOS Google sign-in requires the iOS OAuth client ID, ' +
      'a GoogleService-Info.plist added to the Xcode target, and its reversed client ID URL scheme.'
  );
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (__DEV__) console.log("App crash:", error?.message);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.crash}>
          <Text style={styles.crashTitle}>Something went wrong</Text>
          <Text style={styles.crashSub}>Please restart the app and try again.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [supportEmail, setSupportEmail] = useState(SUPPORT_EMAIL);
  const [splashDone, setSplashDone] = useState(false);
  useEffect(() => setupNotifications(), []);

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        {splashDone && <UpdatePrompt onSupportEmail={setSupportEmail} />}
        <SupportContext.Provider value={supportEmail}>
          <NavigationContainer>
            <AppNavigator
              splash={splashDone ? null : <SplashScreen onFinish={() => setSplashDone(true)} />}
            />
          </NavigationContainer>
        </SupportContext.Provider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  crash: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  crashTitle: { fontSize: 20, fontWeight: "700", marginBottom: 8 },
  crashSub: { fontSize: 14, opacity: 0.7, textAlign: "center" },
});
