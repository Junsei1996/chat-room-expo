import i18n from "@/i18n";
import {
    api,
    getMe,
    loginRequest,
    registerRequest,
    setAuthToken,
    User,
} from "@/services/api";
import { disconnectSocket } from "@/services/socket";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";

/** Server error codes that mean the saved session can't be used any more. */
const SESSION_ENDING_CODES = ["ACCOUNT_SUSPENDED", "ACCOUNT_BANNED", "DEVICE_BANNED", "INVALID_TOKEN", "ACCOUNT_NOT_FOUND"];

// Check if AsyncStorage is available
const isAsyncStorageAvailable = async (): Promise<boolean> => {
  try {
    await AsyncStorage.getItem("test");
    return true;
  } catch {
    return false;
  }
};

const TOKEN_KEY = "chatroom_token";
const USER_KEY = "chatroom_user";

type AuthContextValue = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, ageConfirmed: boolean) => Promise<void>;
  logout: () => Promise<void>;
  /** Replaces the signed-in user (e.g. after a profile change) and persists it. */
  updateUser: (user: User) => Promise<void>;
  /** Signs out and explains why (suspension, ban, expired session). */
  signOutWithNotice: (code: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    async function restoreSession() {
      const asyncStorageAvailable = await isAsyncStorageAvailable();
      if (!asyncStorageAvailable) {
        console.warn(
          "AsyncStorage not available, skipping session restoration",
        );
        setLoading(false);
        return;
      }

      try {
        const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
        const storedUser = await AsyncStorage.getItem(USER_KEY);

        if (storedToken) {
          setAuthToken(storedToken);
          setToken(storedToken);
        }

        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }

        if (storedToken) {
          // Refresh the saved profile in the background so new fields (like languages) appear.
          getMe()
            .then(async (freshUser) => {
              setUser(freshUser);
              await AsyncStorage.setItem(USER_KEY, JSON.stringify(freshUser));
            })
            .catch((error) => console.warn("Failed to refresh profile:", error));
        }
      } catch (error) {
        console.warn("Failed to restore auth session:", error);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  const login = async (email: string, password: string) => {
    console.log("Starting login for:", email);
    const { user: loggedUser, token: accessToken } = await loginRequest(
      email,
      password,
    );
    console.log("Login API response received");
    const asyncStorageAvailable = await isAsyncStorageAvailable();
    if (asyncStorageAvailable) {
      try {
        await AsyncStorage.setItem(TOKEN_KEY, accessToken);
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(loggedUser));
        console.log("Auth data saved to AsyncStorage");
      } catch (error) {
        console.warn("Failed to save auth data:", error);
      }
    } else {
      console.warn("AsyncStorage not available, auth data not persisted");
    }
    setAuthToken(accessToken);
    setUser(loggedUser);
    setToken(accessToken);
    console.log("Login completed successfully");
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    ageConfirmed: boolean,
  ) => {
    console.log("Starting registration for:", email);
    try {
      const result = await registerRequest(name, email, password, ageConfirmed);
      const { user: createdUser, token: accessToken } = result;
      const asyncStorageAvailable = await isAsyncStorageAvailable();
      if (asyncStorageAvailable) {
        try {
          await AsyncStorage.setItem(TOKEN_KEY, accessToken);
          await AsyncStorage.setItem(USER_KEY, JSON.stringify(createdUser));
          console.log("Auth data saved to AsyncStorage");
        } catch (error) {
          console.warn("Failed to save auth data:", error);
        }
      } else {
        console.warn("AsyncStorage not available, auth data not persisted");
      }
      setAuthToken(accessToken);
      setUser(createdUser);
      setToken(accessToken);
      console.log("Registration completed successfully");
    } catch (error) {
      console.error("Registration failed:", error);
      throw error;
    }
  };

  const logout = async () => {
    const asyncStorageAvailable = await isAsyncStorageAvailable();
    if (asyncStorageAvailable) {
      try {
        await AsyncStorage.removeItem(TOKEN_KEY);
        await AsyncStorage.removeItem(USER_KEY);
      } catch (error) {
        console.warn("Failed to clear auth data:", error);
      }
    }
    disconnectSocket();
    setAuthToken(null);
    setUser(null);
    setToken(null);
  };

  const updateUser = async (nextUser: User) => {
    setUser(nextUser);
    try {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    } catch (error) {
      console.warn("Failed to save profile:", error);
    }
  };

  const signOutWithNotice = async (code: string) => {
    if (!tokenRef.current) return;
    tokenRef.current = null;
    await logout();
    Alert.alert(i18n.t(`errors.${code}`, { defaultValue: i18n.t("errors.AUTH_REQUIRED") }));
  };

  // Any request that reports a suspended, banned or invalid session signs the user out.
  useEffect(() => {
    const interceptor = api.interceptors.response.use(undefined, (error) => {
      const code = error?.response?.data?.code;
      if (typeof code === "string" && SESSION_ENDING_CODES.includes(code)) {
        signOutWithNotice(code);
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, updateUser, signOutWithNotice }),
    [user, token, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
