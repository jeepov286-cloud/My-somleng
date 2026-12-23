import { useState } from "react";
import {
  sendEmailVerification,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { auth, googleProvider } from "../firebase";
import { getTranslations } from "../i18n/translations";
import type { AppLang, ThemeMode } from "../types";
import { BrandIcon } from "./BrandIcon";

interface AuthGateProps {
  user: User | null;
  lang: AppLang;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onVerifiedRefresh: (user: User) => void;
}

function mapAuthError(err: unknown, lang: AppLang): string {
  const code = (err as { code?: string })?.code || "";
  if (code === "auth/popup-closed-by-user") {
    return lang === "km" ? "ការចូលដោយ Google ត្រូវបានបោះបង់។" : "Google sign-in popup was closed.";
  }
  if (code === "auth/too-many-requests") {
    return lang === "km" ? "មានការព្យាយាមច្រើនដងពេក។ សូមរង់ចាំបន្តិចរួចសាកម្ដងទៀត។" : "Too many attempts. Please wait a moment and try again.";
  }
  return lang === "km"
    ? "មិនអាចផ្ទៀងផ្ទាត់គណនីបានទេ។ សូមពិនិត្យអ៊ីមែល និងការតភ្ជាប់អ៊ីនធឺណិត។"
    : "Authentication failed. Please check your credentials and connection.";
}

export function AuthGate({
  user,
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onVerifiedRefresh,
}: AuthGateProps) {
  const t = getTranslations(lang);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setNoticeMsg(
        lang === "km"
          ? "បានផ្ញើអ៊ីមែលបញ្ជាក់ម្ដងទៀតហើយ។ សូមពិនិត្យប្រអប់សារ (Inbox / Spam)។"
          : "Verification email resent. Please check your inbox or spam folder."
      );
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!user) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        onVerifiedRefresh(auth.currentUser);
      } else {
        setErrorMsg(
          lang === "km"
            ? "អ៊ីមែលមិនទាន់បានបញ្ជាក់នៅឡើយទេ។ សូមចុចតំណនៅក្នុងអ៊ីមែលរួចសាកម្ដងទៀត។"
            : "Email is not verified yet. Please click the verification link in your email first."
        );
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F4F0] dark:bg-[#140E0B] text-[#261A14] dark:text-[#F4ECE4] transition-colors">
      {/* Top Utility Row */}
      <header className="w-full max-w-[1400px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandIcon className="w-8 h-8 rounded-lg" />
          <span className="text-lg font-bold tracking-tight text-[#7C4A2D] dark:text-[#D0A480]">
            {t.brand}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === "km" ? "EN" : "ខ្មែរ"}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "light" ? "Dark mode" : "Light mode"}
            className="p-2 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors cursor-pointer"
          >
            {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split Card */}
      <main className="flex-1 flex items-center justify-center px-5 py-8">
        <div className="w-full max-w-md bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-2xl shadow-xl shadow-[#3A2215]/5 overflow-hidden">
          {user && !user.emailVerified ? (
            /* Email Verification Gate */
            <div className="p-7 space-y-5 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FAF4EF] dark:bg-[#2C1F16] border border-[#E3C8B0] dark:border-[#5C3A23] flex items-center justify-center text-[#7C4A2D] dark:text-[#D0A480]">
                <ShieldCheck className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#261A14] dark:text-[#F4ECE4]">
                  {lang === "km" ? "សូមបញ្ជាក់អ៊ីមែលរបស់អ្នក" : "Verify your email"}
                </h1>
                <p className="text-sm text-[#6B5446] dark:text-[#BFA99A]">
                  {lang === "km"
                    ? `យើងបានផ្ញើតំណបញ្ជាក់ទៅកាន់ ${user.email}។ សូមចុចតំណនោះដើម្បីបើកប្រើ My-Somleng និងទទួល 1,000 ក្រេឌីត។`
                    : `We sent a verification link to ${user.email}. Click it to unlock My-Somleng and claim your 1,000 free credits.`}
                </p>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 text-left px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {noticeMsg && (
                <div className="flex items-start gap-2 text-left px-3.5 py-2.5 rounded-lg bg-[#F0FDF4] dark:bg-[#14301E] border border-[#BBF7D0] dark:border-[#166534] text-xs text-[#166534] dark:text-[#86EFAC]">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{noticeMsg}</span>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCheckVerified()}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  <span>{lang === "km" ? "ខ្ញុំបានបញ្ជាក់រួចហើយ" : "I've verified, continue"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E5DDD5] dark:border-[#3A2B20] hover:bg-[#FAF7F4] dark:hover:bg-[#2C2018] text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{lang === "km" ? "ផ្ញើអ៊ីមែលបញ្ជាក់ម្ដងទៀត" : "Resend verification email"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-[#6B5446] dark:text-[#BFA99A] hover:text-[#DC2626] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === "km" ? "ចាកចេញ / ប្ដូរអ៊ីមែល" : "Sign out / use another email"}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Google Sign-In */
            <div className="p-7 space-y-5">
              <div className="flex flex-col items-center text-center space-y-2.5">
                <BrandIcon className="w-16 h-16 rounded-2xl shadow-md" />
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#261A14] dark:text-[#F4ECE4]">
                    {t.authTitle}
                  </h1>
                  <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-1 max-w-xs mx-auto">
                    {t.authSubtitle}
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {noticeMsg && (
                <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-[#F0FDF4] dark:bg-[#14301E] border border-[#BBF7D0] dark:border-[#166534] text-xs text-[#166534] dark:text-[#86EFAC]">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{noticeMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white dark:bg-[#19110D] border border-[#D8CBBB] dark:border-[#423025] hover:bg-[#FAF7F4] dark:hover:bg-[#2C2018] text-sm font-medium text-[#261A14] dark:text-[#F4ECE4] transition-colors cursor-pointer disabled:opacity-50"
              >
                <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                <span>{t.authGoogle}</span>
              </button>

              <p className="text-[11px] text-center text-[#6B5446] dark:text-[#BFA99A]">
                {t.authFreeBonus}
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
