import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type {
  CreditAction,
  CreditsState,
  CustomVoiceProfile,
  PlanId,
  SiteSettings,
  UserAccountRecord,
} from "../types";
import { FREE_STARTING_CREDITS } from "../utils/creditsStorage";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  defaultCredits: FREE_STARTING_CREDITS,
  announcementKm: "",
  announcementEn: "",
  announcementEnabled: false,
  maintenanceMode: false,
  allowClone: true,
  allowTranscribe: true,
  allowAgent: true,
};

const SITE_SETTINGS_LOCAL_KEY = "my_somleng_site_settings_v1";

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("missing or insufficient");
}

function toMillis(val: unknown): number {
  if (val && typeof (val as { toMillis?: unknown }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function loadCachedSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(SITE_SETTINGS_LOCAL_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    return {
      defaultCredits:
        typeof parsed.defaultCredits === "number" && Number.isFinite(parsed.defaultCredits)
          ? Math.max(0, Math.min(10000, Math.round(parsed.defaultCredits)))
          : FREE_STARTING_CREDITS,
      announcementKm: typeof parsed.announcementKm === "string" ? parsed.announcementKm : "",
      announcementEn: typeof parsed.announcementEn === "string" ? parsed.announcementEn : "",
      announcementEnabled: Boolean(parsed.announcementEnabled),
      maintenanceMode: Boolean(parsed.maintenanceMode),
      allowClone: parsed.allowClone !== false,
      allowTranscribe: parsed.allowTranscribe !== false,
      allowAgent: parsed.allowAgent !== false,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export function saveCachedSiteSettings(settings: SiteSettings): void {
  try {
    localStorage.setItem(SITE_SETTINGS_LOCAL_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export async function ensureAndLoadUserCredits(
  user: User,
  defaultStartingCredits = FREE_STARTING_CREDITS
): Promise<{ credits: CreditsState; disabled: boolean } | null> {
  if (!user.uid) return null;
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      if (!user.emailVerified || !user.email) {
        return null;
      }
      const startingCredits = Math.max(0, Math.min(1000, Math.round(defaultStartingCredits)));
      const displayName = (user.displayName || user.email.split("@")[0] || "Member").slice(0, 80);
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName,
        plan: "free",
        creditsBalance: startingCredits,
        totalCreditsUsed: 0,
        disabled: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        credits: {
          plan: "free",
          balance: startingCredits,
          totalUsed: 0,
          history: [],
        },
        disabled: false,
      };
    }

    const data = snap.data();
    const plan: PlanId =
      data.plan === "creator" || data.plan === "pro" ? data.plan : "free";
    const balance =
      typeof data.creditsBalance === "number" && Number.isFinite(data.creditsBalance)
        ? Math.max(0, data.creditsBalance)
        : FREE_STARTING_CREDITS;
    const totalUsed =
      typeof data.totalCreditsUsed === "number" && Number.isFinite(data.totalCreditsUsed)
        ? Math.max(0, data.totalCreditsUsed)
        : 0;
    const disabled = Boolean(data.disabled);

    let history: CreditsState["history"] = [];
    try {
      const logsRef = collection(db, "users", user.uid, "creditLogs");
      const logsSnap = await getDocs(query(logsRef, orderBy("createdAt", "desc"), limit(20)));
      history = logsSnap.docs.map((d) => {
        const ld = d.data();
        return {
          id: d.id,
          action: (ld.action as CreditAction) || "agent_chat",
          delta: typeof ld.delta === "number" ? ld.delta : 0,
          label: typeof ld.label === "string" ? ld.label : "Activity",
          createdAt: toMillis(ld.createdAt),
        };
      });
    } catch {
      // logs read failure should not break balance display
    }

    return { credits: { plan, balance, totalUsed, history }, disabled };
  } catch (error) {
    if (isPermissionError(error)) {
      console.warn("Firestore rules not yet published or email unverified:", userPath);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function syncCreditsToFirestore(
  user: User,
  nextState: CreditsState,
  logEntry?: { action: CreditAction; delta: number; label: string }
): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, "users", user.uid);
    await updateDoc(userRef, {
      plan: nextState.plan,
      creditsBalance: nextState.balance,
      totalCreditsUsed: nextState.totalUsed,
      updatedAt: serverTimestamp(),
    });

    if (logEntry) {
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const logRef = doc(db, "users", user.uid, "creditLogs", logId);
      await setDoc(logRef, {
        uid: user.uid,
        action: logEntry.action,
        delta: Math.max(-500, Math.min(100000, logEntry.delta)),
        label: logEntry.label.slice(0, 120) || "Studio action",
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isPermissionError(error)) {
      console.warn("Skipping Firestore credit sync (rules pending or permission denied).");
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function loadCustomVoicesFromFirestore(user: User): Promise<CustomVoiceProfile[] | null> {
  if (!user.uid) return null;
  const path = `users/${user.uid}/customVoices`;
  try {
    const ref = collection(db, "users", user.uid, "customVoices");
    const snap = await getDocs(query(ref, orderBy("createdAt", "desc"), limit(30)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || "Voice"),
        baseVoice: data.baseVoice,
        language: String(data.language || "km-KH"),
        stylePrompt: String(data.stylePrompt || ""),
        descriptionKm: String(data.descriptionKm || ""),
        source: data.source || "designed",
        sourceFileName: typeof data.sourceFileName === "string" ? data.sourceFileName : undefined,
        sampleTranscript: typeof data.sampleTranscript === "string" ? data.sampleTranscript : undefined,
        traits: data.traits || {
          pitch: 0,
          pace: 0,
          warmth: 60,
          energy: 55,
          expressiveness: 60,
          clarity: 80,
          emotion: "neutral",
          ageImpression: "adult",
          accentNote: "",
        },
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    if (isPermissionError(error)) return null;
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomVoiceToFirestore(user: User, profile: CustomVoiceProfile): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = profile.id.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 100);
  const path = `users/${user.uid}/customVoices/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      uid: user.uid,
      name: profile.name.slice(0, 80),
      baseVoice: profile.baseVoice,
      language: profile.language.slice(0, 20),
      stylePrompt: profile.stylePrompt.slice(0, 600),
      descriptionKm: profile.descriptionKm.slice(0, 500),
      source: profile.source,
      traits: profile.traits,
      createdAt: serverTimestamp(),
    };
    if (profile.sourceFileName) {
      payload.sourceFileName = profile.sourceFileName.slice(0, 160);
    }
    if (profile.sampleTranscript) {
      payload.sampleTranscript = profile.sampleTranscript.slice(0, 1000);
    }
    await setDoc(doc(db, "users", user.uid, "customVoices", safeId), payload);
  } catch (error) {
    if (isPermissionError(error)) return;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomVoiceFromFirestore(user: User, voiceId: string): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const safeId = voiceId.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 100);
  const path = `users/${user.uid}/customVoices/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "customVoices", safeId));
  } catch (error) {
    if (isPermissionError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Admin Management Helpers ---

export async function listAllUsersForAdmin(): Promise<{
  users: UserAccountRecord[];
  rulesPending: boolean;
}> {
  const path = "users";
  try {
    const snap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(100)));
    const users: UserAccountRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        email: String(data.email || ""),
        displayName: String(data.displayName || "Member"),
        plan: data.plan === "creator" || data.plan === "pro" ? data.plan : "free",
        creditsBalance:
          typeof data.creditsBalance === "number" && Number.isFinite(data.creditsBalance)
            ? data.creditsBalance
            : 0,
        totalCreditsUsed:
          typeof data.totalCreditsUsed === "number" && Number.isFinite(data.totalCreditsUsed)
            ? data.totalCreditsUsed
            : 0,
        disabled: Boolean(data.disabled),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
    return { users, rulesPending: false };
  } catch (error) {
    if (isPermissionError(error)) {
      return { users: [], rulesPending: true };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserAccount(
  targetUid: string,
  patch: {
    plan?: PlanId;
    creditsBalance?: number;
    disabled?: boolean;
    creditDeltaLog?: number;
    logLabel?: string;
  }
): Promise<{ ok: boolean; rulesPending?: boolean }> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.plan) payload.plan = patch.plan;
    if (typeof patch.creditsBalance === "number") {
      payload.creditsBalance = Math.max(0, Math.min(1000000, Math.round(patch.creditsBalance)));
    }
    if (typeof patch.disabled === "boolean") {
      payload.disabled = patch.disabled;
    }

    await updateDoc(doc(db, "users", targetUid), payload);

    if (typeof patch.creditDeltaLog === "number" && patch.creditDeltaLog !== 0) {
      const logId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, "users", targetUid, "creditLogs", logId), {
        uid: targetUid,
        action: "plan_topup",
        delta: Math.max(-500, Math.min(100000, Math.round(patch.creditDeltaLog))),
        label: (patch.logLabel || "Admin credit adjustment").slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (error) {
    if (isPermissionError(error)) {
      return { ok: false, rulesPending: true };
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadSiteSettingsFromFirestore(): Promise<SiteSettings | null> {
  const path = "appSettings/config";
  try {
    const snap = await getDoc(doc(db, "appSettings", "config"));
    if (!snap.exists()) return null;
    const data = snap.data();
    const settings: SiteSettings = {
      defaultCredits:
        typeof data.defaultCredits === "number" && Number.isFinite(data.defaultCredits)
          ? Math.max(0, Math.min(10000, Math.round(data.defaultCredits)))
          : FREE_STARTING_CREDITS,
      announcementKm: typeof data.announcementKm === "string" ? data.announcementKm : "",
      announcementEn: typeof data.announcementEn === "string" ? data.announcementEn : "",
      announcementEnabled: Boolean(data.announcementEnabled),
      maintenanceMode: Boolean(data.maintenanceMode),
      allowClone: data.allowClone !== false,
      allowTranscribe: data.allowTranscribe !== false,
      allowAgent: data.allowAgent !== false,
      updatedAt: toMillis(data.updatedAt),
    };
    saveCachedSiteSettings(settings);
    return settings;
  } catch (error) {
    if (isPermissionError(error)) return null;
    console.warn("Could not read appSettings/config:", error);
    return null;
  }
}

export async function saveSiteSettingsToFirestore(
  settings: SiteSettings
): Promise<{ ok: boolean; rulesPending?: boolean }> {
  saveCachedSiteSettings(settings);
  const path = "appSettings/config";
  try {
    await setDoc(doc(db, "appSettings", "config"), {
      defaultCredits: Math.max(0, Math.min(10000, Math.round(settings.defaultCredits))),
      announcementKm: settings.announcementKm.slice(0, 300),
      announcementEn: settings.announcementEn.slice(0, 300),
      announcementEnabled: Boolean(settings.announcementEnabled),
      maintenanceMode: Boolean(settings.maintenanceMode),
      allowClone: Boolean(settings.allowClone),
      allowTranscribe: Boolean(settings.allowTranscribe),
      allowAgent: Boolean(settings.allowAgent),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (error) {
    if (isPermissionError(error)) {
      return { ok: false, rulesPending: true };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
