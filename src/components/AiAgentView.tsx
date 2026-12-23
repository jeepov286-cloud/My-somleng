import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  Trash2,
  Volume2,
} from "lucide-react";
import { AGENT_PERSONAS } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AgentMessage, AppLang, CustomVoiceProfile, VoiceId } from "../types";
import { CREDIT_COSTS } from "../utils/creditsStorage";
import { apiFetch, readJsonResponse } from "../utils/apiClient";

interface AiAgentViewProps {
  lang: AppLang;
  selectedVoice: VoiceId;
  activeCustomVoice: CustomVoiceProfile | null;
  onSendToSingleEditor: (text: string) => void;
  onSpeakText: (text: string) => Promise<void>;
  canAfford: (cost: number) => boolean;
  onChargeCredits: (action: "agent_chat" | "single_studio", label: string) => void;
  onOpenPricing: (reason?: string) => void;
}

export function AiAgentView({
  lang,
  selectedVoice,
  activeCustomVoice,
  onSendToSingleEditor,
  onSpeakText,
  canAfford,
  onChargeCredits,
  onOpenPricing,
}: AiAgentViewProps) {
  const t = getTranslations(lang);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [personaId, setPersonaId] = useState(AGENT_PERSONAS[0].id);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: t.agentWelcome,
      createdAt: Date.now(),
    },
  ]);

  const activePersona = AGENT_PERSONAS.find((p) => p.id === personaId) || AGENT_PERSONAS[0];

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if (!textToSend || isSending) return;

    if (!canAfford(CREDIT_COSTS.agent_chat)) {
      onOpenPricing(t.outOfCredits);
      return;
    }

    setErrorMsg(null);
    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: textToSend,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages.filter((m) => m.id !== "welcome"), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInput("");
    setIsSending(true);

    try {
      const res = await apiFetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          systemInstruction: activePersona.instruction,
          lang,
        }),
      });
      const data = await readJsonResponse<{ reply?: string }>(res);
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "AI Agent error");
      }

      onChargeCredits(
        "agent_chat",
        lang === "km" ? "សន្ទនា AI Agent" : "AI Agent Chat"
      );

      const botMsg: AgentMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: data.reply,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, botMsg]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 60);

      if (autoSpeak && canAfford(CREDIT_COSTS.single_studio)) {
        setSpeakingMsgId(botMsg.id);
        try {
          await onSpeakText(data.reply);
        } finally {
          setSpeakingMsgId(null);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error contacting AI Agent");
    } finally {
      setIsSending(false);
    }
  };

  const handleListen = async (msg: AgentMessage) => {
    if (speakingMsgId) return;
    if (!canAfford(CREDIT_COSTS.single_studio)) {
      onOpenPricing(t.outOfCredits);
      return;
    }
    setSpeakingMsgId(msg.id);
    setErrorMsg(null);
    try {
      await onSpeakText(msg.text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to speak reply");
    } finally {
      setSpeakingMsgId(null);
    }
  };

  const handleCopy = async (msg: AgentMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore
    }
  };

  const quickPrompts =
    lang === "km"
      ? [
          "សរសេរស្គ្រីបផ្សាយពាណិជ្ជកម្មហាងកាហ្វេខ្លីមួយ",
          "និទានរឿងខ្លីអប់រំ ១ នាទី",
          "បកប្រែប្រយោគ «សូមស្វាគមន៍មកកាន់ស្ទូឌីយោរបស់យើង» ជាភាសាអង់គ្លេស",
        ]
      : [
          "Write a short 20-second coffee shop promo script",
          "Tell a warm one-minute bedtime fable",
          "Translate 'Welcome to our recording studio' into natural Khmer",
        ];

  return (
    <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl overflow-hidden flex flex-col">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#6B5446] dark:text-[#BFA99A]">
            {t.agentPersona}:
          </span>
          {AGENT_PERSONAS.map((p) => {
            const active = p.id === personaId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonaId(p.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#7C4A2D] dark:bg-[#C28758] text-white dark:text-[#1F1611]"
                    : "bg-[#EFE8E1] dark:bg-[#2C2018] text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#E5DDD5] dark:hover:bg-[#3A2B20]"
                }`}
              >
                {lang === "km" ? p.labelKm : p.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-[#4C3A30] dark:text-[#D8C6B8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="rounded accent-[#7C4A2D] dark:accent-[#C28758]"
            />
            <span>{t.agentAutoSpeak}</span>
          </label>

          <button
            type="button"
            onClick={() =>
              setMessages([
                { id: "welcome", role: "assistant", text: t.agentWelcome, createdAt: Date.now() },
              ])
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#DC2626] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.agentClear}</span>
          </button>
        </div>
      </div>

      {/* Voice Info Line */}
      <div className="px-5 py-2 border-b border-[#EFE8E1] dark:border-[#2C2018] text-[11px] text-[#6B5446] dark:text-[#BFA99A] flex flex-wrap items-center justify-between gap-2">
        <span>
          {lang === "km" ? "សំឡេងឆ្លើយតប៖" : "Reply voice:"}{" "}
          <strong className="text-[#261A14] dark:text-[#F4ECE4]">
            {activeCustomVoice ? activeCustomVoice.name : selectedVoice}
          </strong>
        </span>
        <span className="font-mono tabular-nums">
          -{CREDIT_COSTS.agent_chat} {t.credits} / msg
        </span>
      </div>

      {/* Chat Messages */}
      <div className="p-5 space-y-4 min-h-[340px] max-h-[500px] overflow-y-auto">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? "bg-[#7C4A2D] dark:bg-[#C28758] text-white dark:text-[#1F1611]"
                    : "bg-[#F7F4F0] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D] text-[#261A14] dark:text-[#F4ECE4]"
                }`}
              >
                {!isUser && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C4A2D] dark:text-[#D0A480] mb-1">
                    <Bot className="w-3.5 h-3.5" />
                    <span>{lang === "km" ? activePersona.labelKm : activePersona.labelEn}</span>
                  </div>
                )}

                <p className="whitespace-pre-wrap">
                  {msg.id === "welcome" ? t.agentWelcome : msg.text}
                </p>

                {!isUser && msg.id !== "welcome" && (
                  <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-[#E5DDD5] dark:border-[#33251D]">
                    <button
                      type="button"
                      onClick={() => void handleListen(msg)}
                      disabled={speakingMsgId !== null}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] hover:border-[#7C4A2D] dark:hover:border-[#C28758] text-[11px] font-medium text-[#261A14] dark:text-[#F4ECE4] disabled:opacity-50 cursor-pointer"
                    >
                      {speakingMsgId === msg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>{t.agentListen}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSendToSingleEditor(msg.text)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] hover:border-[#7C4A2D] dark:hover:border-[#C28758] text-[11px] font-medium text-[#261A14] dark:text-[#F4ECE4] cursor-pointer"
                    >
                      <ArrowUpRight className="w-3 h-3" />
                      <span>{t.agentSendToTts}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy(msg)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <Check className="w-3 h-3 text-[#15803D] dark:text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{t.agentCopy}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#F7F4F0] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D] text-xs text-[#6B5446] dark:text-[#BFA99A]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C4A2D] dark:text-[#D0A480]" />
              <span>{lang === "km" ? "AI Agent កំពុងគិត..." : "AI Agent is thinking..."}</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-5 py-2.5 border-t border-[#EFE8E1] dark:border-[#2C2018] flex flex-wrap gap-1.5 bg-[#FAF7F4]/60 dark:bg-[#19110D]/60">
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void handleSend(prompt)}
            disabled={isSending}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] hover:border-[#7C4A2D] dark:hover:border-[#C28758] text-[11px] text-[#4C3A30] dark:text-[#D8C6B8] transition-colors cursor-pointer disabled:opacity-40"
          >
            {prompt}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="mx-5 mt-3 px-3 py-2 rounded-lg bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {/* Input Composer */}
      <div className="p-4 border-t border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D] flex items-end gap-2.5">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder={t.agentPlaceholder}
          className="flex-1 resize-none px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] text-sm text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 dark:focus:ring-[#C28758]/30 focus:border-[#7C4A2D] dark:focus:border-[#C28758]"
        />
        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={!input.trim() || isSending}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{t.agentSend}</span>
        </button>
      </div>
    </div>
  );
}
