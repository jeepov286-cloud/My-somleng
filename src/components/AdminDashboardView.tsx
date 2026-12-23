import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Coins,
  Cpu,
  Crown,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import type { AppLang, PlanId, SiteSettings, UserAccountRecord } from "../types";
import {
  adminUpdateUserAccount,
  listAllUsersForAdmin,
  saveSiteSettingsToFirestore,
} from "../services/firestoreSync";

interface AdminDashboardViewProps {
  lang: AppLang;
  adminEmail: string;
  siteSettings: SiteSettings;
  onSiteSettingsChange: (next: SiteSettings) => void;
  onAdminCreditsChanged?: (newBalance: number, newPlan: PlanId) => void;
}

interface AudioEngineItem {
  id: string;
  model: string;
  label: string;
  sampleRate: number;
}

export function AdminDashboardView({
  lang,
  adminEmail,
  siteSettings,
  onSiteSettingsChange,
  onAdminCreditsChanged,
}: AdminDashboardViewProps) {
  const [users, setUsers] = useState<UserAccountRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [rulesPending, setRulesPending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "warn"; text: string } | null>(null);
  const [engines, setEngines] = useState<AudioEngineItem[]>([]);
  const [customCreditInputs, setCustomCreditInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  const fetchUsers = async () => {
    setLoadingUsers(true);
    setNotice(null);
    try {
      const res = await listAllUsersForAdmin();
      setUsers(res.users);
      setRulesPending(res.rulesPending);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    void fetchUsers();
    void fetch("/api/audio/engines")
      .then((r) => r.json())
      .then((data: { engines?: AudioEngineItem[] }) => {
        if (Array.isArray(data.engines)) setEngines(data.engines);
      })
      .catch(() => {});
  }, []);

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      u.plan.toLowerCase().includes(q)
    );
  });

  const totalCreditsPool = users.reduce((sum, u) => sum + u.creditsBalance, 0);
  const totalCreditsSpent = users.reduce((sum, u) => sum + u.totalCreditsUsed, 0);
  const paidUsersCount = users.filter((u) => u.plan !== "free").length;

  const handleAdjustCredits = async (target: UserAccountRecord, delta: number) => {
    setBusyUid(target.uid);
    setNotice(null);
    const nextBalance = Math.max(0, target.creditsBalance + delta);
    try {
      const res = await adminUpdateUserAccount(target.uid, {
        creditsBalance: nextBalance,
        creditDeltaLog: delta,
        logLabel: `Admin ${delta > 0 ? `+${delta}` : delta} credits`,
      });
      if (res.rulesPending) {
        setRulesPending(true);
        setNotice({
          type: "warn",
          text:
            lang === "km"
              ? "សូម Publish ឯកសារ firestore.rules ក្នុង Firebase Console ដើម្បីឱ្យ Admin អាចកែប្រែទិន្នន័យលើ Cloud បាន។"
              : "Please publish firestore.rules in Firebase Console to enable Admin cloud writes.",
        });
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, creditsBalance: nextBalance } : u))
      );
      if (target.email.toLowerCase() === adminEmail.toLowerCase() && onAdminCreditsChanged) {
        onAdminCreditsChanged(nextBalance, target.plan);
      }
      setNotice({
        type: "ok",
        text:
          lang === "km"
            ? `បានកែក្រេឌីត ${target.email} ទៅ ${nextBalance.toLocaleString()}។`
            : `Updated ${target.email} balance to ${nextBalance.toLocaleString()}.`,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleSetCustomCredits = async (target: UserAccountRecord) => {
    const raw = customCreditInputs[target.uid];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextBalance = Math.round(parsed);
    const delta = nextBalance - target.creditsBalance;
    await handleAdjustCredits(target, delta);
    setCustomCreditInputs((prev) => ({ ...prev, [target.uid]: "" }));
  };

  const handleChangePlan = async (target: UserAccountRecord, nextPlan: PlanId) => {
    setBusyUid(target.uid);
    setNotice(null);
    try {
      const res = await adminUpdateUserAccount(target.uid, { plan: nextPlan });
      if (res.rulesPending) {
        setRulesPending(true);
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, plan: nextPlan } : u))
      );
      if (target.email.toLowerCase() === adminEmail.toLowerCase() && onAdminCreditsChanged) {
        onAdminCreditsChanged(target.creditsBalance, nextPlan);
      }
      setNotice({
        type: "ok",
        text:
          lang === "km"
            ? `បានប្ដូរគម្រោង ${target.email} ទៅ ${nextPlan.toUpperCase()}។`
            : `Changed ${target.email} plan to ${nextPlan.toUpperCase()}.`,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSuspend = async (target: UserAccountRecord) => {
    if (target.email.toLowerCase() === adminEmail.toLowerCase()) {
      setNotice({
        type: "warn",
        text:
          lang === "km"
            ? "មិនអាចផ្អាកគណនី Admin ផ្ទាល់ខ្លួនបានទេ។"
            : "You cannot suspend your own Admin account.",
      });
      return;
    }
    setBusyUid(target.uid);
    setNotice(null);
    const nextDisabled = !target.disabled;
    try {
      const res = await adminUpdateUserAccount(target.uid, { disabled: nextDisabled });
      if (res.rulesPending) {
        setRulesPending(true);
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, disabled: nextDisabled } : u))
      );
      setNotice({
        type: "ok",
        text: nextDisabled
          ? lang === "km"
            ? `បានផ្អាកគណនី ${target.email}។`
            : `Suspended ${target.email}.`
          : lang === "km"
            ? `បានបើកដំណើរការគណនី ${target.email} ឡើងវិញ។`
            : `Reactivated ${target.email}.`,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setNotice(null);
    try {
      const res = await saveSiteSettingsToFirestore(draftSettings);
      onSiteSettingsChange(draftSettings);
      if (res.rulesPending) {
        setRulesPending(true);
        setNotice({
          type: "warn",
          text:
            lang === "km"
              ? "បានរក្សាទុកក្នុងឧបករណ៍បណ្ដោះអាសន្ន។ សូម Publish firestore.rules ក្នុង Firebase Console ដើម្បី Sync ទៅអ្នកប្រើទាំងអស់។"
              : "Saved locally on this device. Publish firestore.rules in Firebase Console to sync globally.",
        });
      } else {
        setNotice({
          type: "ok",
          text:
            lang === "km"
              ? "បានរក្សាទុកការកំណត់គេហទំព័រជោគជ័យ!"
              : "Website settings saved successfully!",
        });
      }
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Badge Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#261A14] dark:bg-[#2C1F16] text-[#F4ECE4] border border-[#3A281E]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#C28758]/20 text-[#D8A473] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">
              {lang === "km" ? "គណនី Admin បានផ្ទៀងផ្ទាត់" : "Verified Admin Account"}
            </p>
            <p className="text-xs text-[#D0B8A7] font-mono truncate">{adminEmail}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void fetchUsers()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-[#F4ECE4] transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? "animate-spin" : ""}`} />
          <span>{lang === "km" ? "ផ្ទុកឡើងវិញ" : "Refresh"}</span>
        </button>
      </div>

      {/* Rules Pending Notice */}
      {rulesPending && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[#FAF4EF] dark:bg-[#2B1D14] border border-[#D8A473] dark:border-[#7C4A2D] text-xs text-[#633A22] dark:text-[#E3C8B0]">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">
              {lang === "km"
                ? "ត្រូវការ Publish ច្បាប់ Firestore ក្នុង Firebase Console"
                : "Firestore Rules Publish Required"}
            </p>
            <p>
              {lang === "km"
                ? "សូមចម្លងមាតិកាពីឯកសារ firestore.rules ទៅបិទភ្ជាប់ក្នុង Firebase Console → Firestore Database → Rules → Publish ដើម្បីបើកសិទ្ធិគ្រប់គ្រងអ្នកប្រើប្រាស់ទាំងអស់ និងការកំណត់គេហទំព័រ។"
                : "Copy firestore.rules into Firebase Console → Firestore Database → Rules → Publish to enable full Admin user listing and global settings sync."}
            </p>
          </div>
        </div>
      )}

      {/* Status Notice */}
      {notice && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border ${
            notice.type === "ok"
              ? "bg-[#F0FDF4] dark:bg-[#14301E] border-[#BBF7D0] dark:border-[#166534] text-[#166534] dark:text-[#86EFAC]"
              : "bg-[#FFFBEB] dark:bg-[#33240F] border-[#FDE68A] dark:border-[#78350F] text-[#92400E] dark:text-[#FCD34D]"
          }`}
        >
          {notice.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D]">
          <div className="flex items-center justify-between text-xs text-[#6B5446] dark:text-[#BFA99A]">
            <span>{lang === "km" ? "សមាជិកសរុប" : "Total Users"}</span>
            <Users className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums">{users.length}</p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D]">
          <div className="flex items-center justify-between text-xs text-[#6B5446] dark:text-[#BFA99A]">
            <span>{lang === "km" ? "គម្រោង Creator/Pro" : "Paid Plans"}</span>
            <Crown className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums">{paidUsersCount}</p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D]">
          <div className="flex items-center justify-between text-xs text-[#6B5446] dark:text-[#BFA99A]">
            <span>{lang === "km" ? "ក្រេឌីតនៅសល់សរុប" : "Credits Pool"}</span>
            <Coins className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
            {totalCreditsPool.toLocaleString()}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D]">
          <div className="flex items-center justify-between text-xs text-[#6B5446] dark:text-[#BFA99A]">
            <span>{lang === "km" ? "ក្រេឌីតបានប្រើ" : "Credits Used"}</span>
            <Cpu className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
            {totalCreditsSpent.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Main Split: Users Management + Global Site Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Users Table / Mobile Cards */}
        <section className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#E5DDD5] dark:border-[#33251D] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Users className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
              <span>{lang === "km" ? "គ្រប់គ្រងអ្នកប្រើប្រាស់" : "User Management"}</span>
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#9C8576] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === "km" ? "ស្វែងរកអ៊ីមែល ឬឈ្មោះ..." : "Search email or name..."}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30"
              />
            </div>
          </div>

          {loadingUsers ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#6B5446] dark:text-[#BFA99A]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{lang === "km" ? "កំពុងទាញទិន្នន័យ..." : "Loading accounts..."}</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-10 px-6 text-center text-xs text-[#6B5446] dark:text-[#BFA99A]">
              {rulesPending
                ? lang === "km"
                  ? "មិនទាន់អាចអានបញ្ជីសមាជិកបានទេ រហូតដល់ Publish firestore.rules។"
                  : "Cannot list users until firestore.rules is published."
                : lang === "km"
                  ? "រកមិនឃើញគណនីអ្នកប្រើប្រាស់ទេ។"
                  : "No matching accounts found."}
            </div>
          ) : (
            <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
              {filteredUsers.map((u) => {
                const isSelf = u.email.toLowerCase() === adminEmail.toLowerCase();
                const isBusy = busyUid === u.uid;
                return (
                  <div
                    key={u.uid}
                    className={`p-4 space-y-3 ${u.disabled ? "bg-[#FEF2F2]/40 dark:bg-[#3A1717]/20" : ""}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate">{u.displayName}</span>
                          {isSelf && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#7C4A2D]/15 text-[#7C4A2D] dark:text-[#E3C8B0]">
                              ADMIN
                            </span>
                          )}
                          {u.disabled && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] dark:bg-[#521F1F] dark:text-[#FCA5A5]">
                              {lang === "km" ? "បានផ្អាក" : "SUSPENDED"}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] font-mono truncate">
                          {u.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Plan for ${u.email}`}
                          value={u.plan}
                          disabled={isBusy}
                          onChange={(e) => void handleChangePlan(u, e.target.value as PlanId)}
                          className="px-2.5 py-1 text-xs font-medium bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg cursor-pointer"
                        >
                          <option value="free">Free</option>
                          <option value="creator">Creator</option>
                          <option value="pro">Pro</option>
                        </select>

                        {!isSelf && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleSuspend(u)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              u.disabled
                                ? "border-[#166534] text-[#166534] dark:text-[#86EFAC] hover:bg-[#F0FDF4]"
                                : "border-[#FECACA] text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#3A1717]"
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>
                              {u.disabled
                                ? lang === "km"
                                  ? "បើកវិញ"
                                  : "Restore"
                                : lang === "km"
                                  ? "ផ្អាក"
                                  : "Suspend"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[#7C4A2D] dark:text-[#D0A480]">
                          <Coins className="w-3.5 h-3.5" />
                          {u.creditsBalance.toLocaleString()}
                        </span>
                        <span className="text-[#6B5446] dark:text-[#BFA99A]">
                          {lang === "km" ? "ប្រើសរុប" : "Used"}: {u.totalCreditsUsed.toLocaleString()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[100, 500, 1000].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAdjustCredits(u, amt)}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-[#F2E9E1] dark:bg-[#2C2018] hover:bg-[#E5DDD5] dark:hover:bg-[#3A2B20] text-[11px] font-mono font-semibold text-[#4C3A30] dark:text-[#E3C8B0] cursor-pointer disabled:opacity-40"
                          >
                            <Plus className="w-3 h-3" />
                            {amt}
                          </button>
                        ))}
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={1000000}
                            value={customCreditInputs[u.uid] ?? ""}
                            onChange={(e) =>
                              setCustomCreditInputs((prev) => ({ ...prev, [u.uid]: e.target.value }))
                            }
                            placeholder={lang === "km" ? "កំណត់..." : "Set..."}
                            className="w-20 px-2 py-1 text-[11px] font-mono bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-md"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !customCreditInputs[u.uid]}
                            onClick={() => void handleSetCustomCredits(u)}
                            className="px-2 py-1 rounded-md bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] text-white dark:text-[#1F1611] text-[11px] font-medium cursor-pointer disabled:opacity-40"
                          >
                            OK
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Website Settings & Audio Engines */}
        <div className="space-y-5">
          <section className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
              <span>{lang === "km" ? "ការកំណត់គេហទំព័រ" : "Website Controls"}</span>
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1">
                  {lang === "km" ? "ក្រេឌីតចាប់ផ្ដើមសម្រាប់សមាជិកថ្មី" : "Default Starter Credits"}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={draftSettings.defaultCredits}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultCredits: Math.max(0, Math.min(10000, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg"
                />
              </div>

              {/* Announcement Banner */}
              <div className="pt-2 border-t border-[#EFE8E1] dark:border-[#2C2018] space-y-2">
                <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-[#7C4A2D] dark:text-[#D0A480]" />
                    {lang === "km" ? "បង្ហាញសារជូនដំណឹងលើគេហទំព័រ" : "Show Announcement Banner"}
                  </span>
                  <input
                    type="checkbox"
                    checked={draftSettings.announcementEnabled}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        announcementEnabled: e.target.checked,
                      }))
                    }
                    className="accent-[#7C4A2D] w-4 h-4 cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  value={draftSettings.announcementKm}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, announcementKm: e.target.value }))
                  }
                  placeholder={lang === "km" ? "សារជូនដំណឹងភាសាខ្មែរ..." : "Khmer banner message..."}
                  maxLength={300}
                  className="w-full px-3 py-1.5 text-xs bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg"
                />
                <input
                  type="text"
                  value={draftSettings.announcementEn}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, announcementEn: e.target.value }))
                  }
                  placeholder="English banner message..."
                  maxLength={300}
                  className="w-full px-3 py-1.5 text-xs bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg"
                />
              </div>

              {/* Feature Switches */}
              <div className="pt-2 border-t border-[#EFE8E1] dark:border-[#2C2018] space-y-2 text-xs">
                <p className="font-semibold text-[#4C3A30] dark:text-[#D8C6B8]">
                  {lang === "km" ? "បើក / បិទមុខងារ" : "Studio Modules"}
                </p>
                {[
                  { key: "allowClone" as const, label: lang === "km" ? "Voice Clone Lab" : "Voice Clone Lab" },
                  { key: "allowTranscribe" as const, label: lang === "km" ? "Audio Transcribe HD" : "Audio Transcribe HD" },
                  { key: "allowAgent" as const, label: lang === "km" ? "AI Voice Agent" : "AI Voice Agent" },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between cursor-pointer">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={draftSettings[item.key]}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="accent-[#7C4A2D] w-4 h-4 cursor-pointer"
                    />
                  </label>
                ))}

                <label className="flex items-center justify-between pt-2 border-t border-[#EFE8E1] dark:border-[#2C2018] text-[#DC2626] dark:text-[#FCA5A5] font-medium cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" />
                    {lang === "km" ? "បិទថែទាំ (Maintenance Mode)" : "Maintenance Mode"}
                  </span>
                  <input
                    type="checkbox"
                    checked={draftSettings.maintenanceMode}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({ ...prev, maintenanceMode: e.target.checked }))
                    }
                    className="accent-[#DC2626] w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSaveSettings()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{lang === "km" ? "រក្សាទុកការកំណត់" : "Save Settings"}</span>
            </button>
          </section>

          {/* Active Audio Engines */}
          <section className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
              <span>{lang === "km" ? "API សំឡេងដែលកំពុងដំណើរការ" : "Active Voice Engines"}</span>
            </h2>
            <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
              {engines.map((eng) => (
                <div key={eng.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{eng.label}</p>
                    <p className="text-[11px] font-mono text-[#6B5446] dark:text-[#BFA99A] truncate">
                      {eng.model}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FAF4EF] dark:bg-[#2C1F16] text-[#7C4A2D] dark:text-[#E3C8B0] shrink-0">
                    {eng.sampleRate / 1000} kHz
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
