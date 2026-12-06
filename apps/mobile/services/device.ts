import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import { Platform } from "react-native";

/**
 * A per-install device id, sent with api requests and the socket handshake so the server
 * can enforce device bans (it stores only a hash). Android ID survives reinstalls on the
 * same device; iOS identifierForVendor resets once every app from us is uninstalled. Web,
 * or an OS that returns nothing, falls back to a random id kept in AsyncStorage.
 */
export type DeviceIdentity = { deviceId: string; platform: "ios" | "android" | "web" };

const FALLBACK_KEY = "chatflow_device_id";

function randomId() {
  const uuid = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.();
  if (uuid) return uuid;
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

async function fallbackId() {
  try {
    const stored = await AsyncStorage.getItem(FALLBACK_KEY);
    if (stored) return stored;
    const created = randomId();
    await AsyncStorage.setItem(FALLBACK_KEY, created);
    return created;
  } catch {
    return randomId();
  }
}

async function readIdentity(): Promise<DeviceIdentity> {
  const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
  let id: string | null = null;
  try {
    if (platform === "android") id = Application.getAndroidId();
    else if (platform === "ios") id = await Application.getIosIdForVendorAsync();
  } catch {
    id = null;
  }
  return { deviceId: id || (await fallbackId()), platform };
}

let identity: Promise<DeviceIdentity> | null = null;

/** Read once per launch, then cached. */
export function getDeviceIdentity() {
  identity ??= readIdentity();
  return identity;
}
