import { AuthContextProps, UserProps } from "@/types";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "expo-router";
import { loginUser, registerUser, refreshSession } from "@/services/authservices";
import * as SplashScreen from "expo-splash-screen";
import {
  getAccessToken,
  saveAuthSession,
  clearTokens,
  decodeAccessToken,
  isTokenExpired,
} from "@/services/tokenStore";
import { ConnectSocket, disconnectSocket } from "@/socket/sockets";
import { installReceipts, resetReceipts } from "@/socket/receipts";
import { startOutbox, stopOutbox } from "@/services/outbox";
import { releaseVoicePlayer } from "@/services/voice/voicePlayer";
import { setVoiceCacheAccount } from "@/services/voice/voiceCache";
import {
  registerAndSavePushToken,
  setupNotificationsAfterLogin,
  unregisterDevice,
} from "@/services/notificationService";
import NotificationBridge from "@/components/NotificationBridge";

export const AuthContext = createContext<AuthContextProps>({
  token: null,
  user: null,
  signIn: async () => {},
  signOut: async () => {},
  signUp: async () => {},
  updateToken: function (token: string): Promise<void> {
    throw new Error("Function not implemented.");
  },
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProps | null>(null);
  // session restored and the first signed-in screen chosen
  const [ready, setReady] = useState(false);
  const router = useRouter();
  // read by socket listeners, so they always act for the CURRENT account
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    userIdRef.current = user?.id ?? (user as any)?._id ?? null;
  }, [user]);

  useEffect(() => {
    // Any restore failure lands on the welcome screen.
    loadToken().catch((error) => {
      console.log("Failed to restore the session:", error);
      goTOWlecomeScreen();
    });
  }, []);

  /*
   * Boot routing happens as soon as the session is known: no timers.
   * The native splash (held in app/_layout) is hidden only after the
   * first real screen has been chosen, so a logged-in user never sees
   * the welcome/auth screens flash first.
   */
  const finishBoot = (route: "/(main)/home" | "/(auth)/welcome") => {
    router.replace(route);
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
    });
  };
  const goTOHomeScreen = () => {
    finishBoot("/(main)/home");
    setReady(true);
    // registers silently if allowed, or asks once ("Stay Connected")
    void setupNotificationsAfterLogin().catch(() => {});
  };
  const goTOWlecomeScreen = () => finishBoot("/(auth)/welcome");

  /** Persists a token and syncs session state from its claims. */
  const adoptSession = async (token: string) => {
    await saveAuthSession({ token });
    setToken(token);
    setUser(decodeAccessToken(token).user);
  };

  /**
   * Connects the socket and starts what rides on it: delivery receipts
   * and the outbox. Failure is swallowed so login still completes; the
   * socket keeps retrying on its own.
   */
  const connectSocketSafely = async (sessionToken?: string) => {
    try {
      const socket = await ConnectSocket();
      const uid = sessionToken
        ? decodeAccessToken(sessionToken).user?.id ?? null
        : userIdRef.current;
      userIdRef.current = uid ?? userIdRef.current;
      installReceipts(socket, () => userIdRef.current);
      setVoiceCacheAccount(uid ?? userIdRef.current);
      if (uid) await startOutbox(uid, socket);
    } catch (error) {
      console.log("Socket connection failed:", error);
    }
  };

  // Checks whether the user is already logged in on boot.
  const loadToken = async () => {
    const storedToken = await getAccessToken();

    if (!storedToken) {
      goTOWlecomeScreen();
      return;
    }

    if (isTokenExpired(storedToken)) {
      /*
       * Access token expired. Tokens are short-lived (15m) so
       * this is the NORMAL path for a returning user, not an
       * error. Try a silent refresh before giving up.
       */
      const outcome = await refreshSession();

      if (outcome.kind === "ok") {
        await adoptSession(outcome.result.token);
        await connectSocketSafely(outcome.result.token);
        goTOHomeScreen();
        return;
      }

      if (outcome.kind === "unreachable") {
        // Offline / server asleep: keep the session (the refresh token is
        // still stored). The socket retries and refreshes on reconnect.
        setToken(storedToken);
        setUser(decodeAccessToken(storedToken).user);
        await connectSocketSafely(storedToken);
        goTOHomeScreen();
        return;
      }

      // The backend refused the refresh token -> truly logged out.
      await clearTokens();
      goTOWlecomeScreen();
      return;
    }

    // Token still valid — user is logged in.
    setToken(storedToken);
    setUser(decodeAccessToken(storedToken).user);
    await connectSocketSafely(storedToken);
    goTOHomeScreen();
  };

  const updateToken = async (token: string) => {
    await adoptSession(token);
  };

  const completeSignIn = async (session: { token: string; refreshToken?: string }) => {
    await saveAuthSession(session);
    setToken(session.token);
    setUser(decodeAccessToken(session.token).user);
    await connectSocketSafely(session.token);
    router.replace("/(main)/home");
    setReady(true);
    void registerAndSavePushToken(session.token).catch(() => {});
  };

  const signIn = async (email: string, password: string) => {
    await completeSignIn(await loginUser(email, password));
  };

  const signUp = async (
    name: string,
    email: string,
    password: string,
    avatar?: string | null,
  ) => {
    await completeSignIn(
      await registerUser(name, email, password, avatar ?? "")
    );
  };

  const signOut = async () => {
    setReady(false);
    // while the session is still valid: this phone stops getting this
    // account's notifications
    await unregisterDevice();
    // nothing of this account keeps playing or stays readable
    releaseVoicePlayer();
    setVoiceCacheAccount(null);
    stopOutbox();
    resetReceipts();
    await clearTokens();
    await disconnectSocket();
    setToken(null);
    setUser(null);
    router.replace("/(auth)/welcome");
  };
  return (
    <AuthContext.Provider
      value={{ token, user, signIn, signOut, signUp, updateToken }}
    >
      {children}
      <NotificationBridge ready={ready && !!user} />
    </AuthContext.Provider>
  );
};
export const useAuth = () => useContext(AuthContext);
