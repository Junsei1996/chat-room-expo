import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { getMetadata, type Ad, type AdPlacement, type AppMetadata } from "@/services/api";

const CACHE_KEY = "chatroom_meta";
/** Refetch when the app returns to the foreground if the copy is older than this. */
const STALE_MS = 15 * 60 * 1000;

/** Used until the first fetch (or cache) arrives, and when the server can't be reached. Matches the server defaults. */
export const DEFAULT_METADATA: AppMetadata = {
  minSupportedVersion: "1.0.0",
  updateUrl: { ios: null, android: null },
  maintenance: { enabled: false, message: null },
  features: { imageMessages: true, aiTranslate: false, aiCorrect: false, aiExplain: false },
  moderation: { strikeLimit: 5, strikeExpiryDays: 90, muteAt: 3, muteHours: 24, suspendAt: 4, suspendDays: 7, newAccountDays: 3 },
  showAds: false,
  aiQuotas: { translate: 30, correct: 20, explain: 20 },
  aiHost: { enabled: false, quietHours: 6 },
  ads: [],
};

export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

/** Compares dotted versions numerically: -1, 0 or 1. Missing parts count as 0. */
export function compareVersions(a: string, b: string) {
  const left = a.split(".").map((part) => parseInt(part, 10) || 0);
  const right = b.split(".").map((part) => parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

type MetaContextValue = {
  meta: AppMetadata;
  /** This app version is older than `minSupportedVersion`. */
  updateRequired: boolean;
  refresh: () => Promise<void>;
};

const MetaContext = createContext<MetaContextValue | undefined>(undefined);

export function MetaProvider({ children }: { children: React.ReactNode }) {
  const [meta, setMeta] = useState<AppMetadata>(DEFAULT_METADATA);
  const fetchedAt = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const fresh = await getMetadata();
      fetchedAt.current = Date.now();
      setMeta(fresh);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
    } catch {
      // Offline or server down: keep the cached or default copy.
    }
  }, []);

  // Start from the cached copy so the app works offline, then fetch a fresh one.
  useEffect(() => {
    AsyncStorage.getItem(CACHE_KEY)
      .then((cached) => {
        if (cached && fetchedAt.current === 0) setMeta({ ...DEFAULT_METADATA, ...JSON.parse(cached) });
      })
      .catch(() => {})
      .finally(() => refresh());
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - fetchedAt.current > STALE_MS) refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const value = useMemo(
    () => ({
      meta,
      updateRequired: compareVersions(APP_VERSION, meta.minSupportedVersion) < 0,
      refresh,
    }),
    [meta, refresh],
  );

  return <MetaContext.Provider value={value}>{children}</MetaContext.Provider>;
}

export function useAppMeta() {
  const context = useContext(MetaContext);
  if (!context) {
    throw new Error("useAppMeta must be used inside MetaProvider");
  }
  return context;
}

/**
 * Ads for a placement that the user should see: ads switched on, still inside their
 * dates on this device's clock, and targeting one of the user's languages (or everyone).
 */
export function useAds(placement: AdPlacement, userLanguages: string[] = []) {
  const { meta } = useAppMeta();
  return useMemo(() => {
    if (!meta.showAds) return [] as Ad[];
    const now = Date.now();
    return meta.ads.filter(
      (ad) =>
        ad.placement === placement &&
        new Date(ad.startsAt).getTime() <= now &&
        new Date(ad.endsAt).getTime() >= now &&
        (ad.targetLanguages.length === 0 || ad.targetLanguages.some((code) => userLanguages.includes(code))),
    );
    // userLanguages is compared by content so callers can pass a fresh array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, placement, userLanguages.join(",")]);
}
