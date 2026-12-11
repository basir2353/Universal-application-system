import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RestaurantAiLocale, RestaurantAiMessage } from "@platform/contracts";
import {
  chatRestaurantAi,
  createRestaurantAiConversation,
  deleteRestaurantAiConversation,
  fetchRestaurantAiConversation,
  fetchRestaurantAiStatus,
  listRestaurantAiConversations,
} from "../../api/restaurantAi";
import {
  contentForSpeech,
  RestaurantAiMessageContent,
} from "../../components/RestaurantAiMessageContent";
import {
  IconMic,
  IconMicOff,
  IconSend,
  IconSparkles,
  IconSpeaker,
  IconStop,
} from "../../components/restaurantAiIcons";
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  startVoiceListening,
  stopSpeaking,
  type SpeechLocale,
} from "../../lib/restaurantAiVoice";
import { cardClass, fieldInputClass, mutedClass, panelClass } from "../../lib/themeClasses";
import { PageHeader } from "../../ui/PageHeader";
import { useSessionStore } from "../../../stores/sessionStore";
import { usePopsStore } from "../../../stores/popsStore";

type Suggestion = { label: string; question: string; needs?: string[] };

const SUGGESTIONS: Suggestion[] = [
  { label: "Today’s sales", question: "How much did we sell today?" },
  { label: "Period compare", question: "Compare this week with last week." },
  { label: "Top products", question: "Which products are selling the most?" },
  { label: "Sales drop", question: "Why might sales have decreased recently?" },
  {
    label: "Profit snapshot",
    question: "What is our current profit snapshot and any data gaps?",
    needs: ["pops.accounting.manage"],
  },
  {
    label: "Highest expenses",
    question: "What are our highest expenses this month?",
    needs: ["pops.accounting.manage"],
  },
  {
    label: "Low stock",
    question: "Which products or ingredients are running low?",
    needs: ["pops.inventory.manage"],
  },
  {
    label: "Purchase hint",
    question: "Based on low stock alerts, what should we consider purchasing?",
    needs: ["pops.inventory.manage"],
  },
  { label: "Busiest hours", question: "What are our busiest sales hours?" },
  { label: "Kitchen delays", question: "Where are kitchen delays occurring?" },
  {
    label: "Waste",
    question: "Which items show high recorded wastage?",
    needs: ["pops.inventory.manage"],
  },
];

function hasPerm(permissions: string[] | undefined, needed?: string[]): boolean {
  if (!needed || needed.length === 0) return true;
  const perms = permissions ?? [];
  if (perms.includes("*") || perms.includes("pops.users.manage") || perms.includes("pops.ai.assistant")) {
    if (needed.includes("pops.accounting.manage")) {
      return perms.includes("*") || perms.includes("pops.accounting.manage") || perms.includes("pops.users.manage");
    }
    if (needed.includes("pops.inventory.manage")) {
      return (
        perms.includes("*") ||
        perms.includes("pops.inventory.manage") ||
        perms.includes("pops.users.manage") ||
        perms.includes("pops.read")
      );
    }
  }
  return needed.some((p) => perms.includes(p));
}

export function RestaurantAiAssistantPage(): JSX.Element {
  const queryClient = useQueryClient();
  const claims = useSessionStore((s) => s.claims);
  const branch = usePopsStore((s) => s.branch);
  const permissions = claims?.permissions;

  const [locale, setLocale] = useState<RestaurantAiLocale>("en");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const listenHandleRef = useRef<{ stop: () => void } | null>(null);

  const statusQuery = useQuery({
    queryKey: ["restaurant-ai-status"],
    queryFn: fetchRestaurantAiStatus,
  });

  const conversationsQuery = useQuery({
    queryKey: ["restaurant-ai-conversations"],
    queryFn: listRestaurantAiConversations,
  });

  const detailQuery = useQuery({
    queryKey: ["restaurant-ai-conversation", conversationId],
    queryFn: () => fetchRestaurantAiConversation(conversationId!),
    enabled: Boolean(conversationId),
  });

  const messages: RestaurantAiMessage[] = detailQuery.data?.messages ?? [];

  const suggestions = useMemo(
    () => SUGGESTIONS.filter((s) => hasPerm(permissions, s.needs)),
    [permissions],
  );

  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      chatRestaurantAi({
        conversationId,
        message,
        branchCode: branch?.code ?? "",
        locale,
      }),
    onSuccess: async (res) => {
      setConversationId(res.conversationId);
      setDraft("");
      await queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
      await queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversation", res.conversationId] });
    },
  });

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  function ask(question: string): void {
    const trimmed = question.trim();
    if (!trimmed || !branch?.code || chatMutation.isPending) return;
    stopSpeaking();
    setSpeakingId(null);
    chatMutation.mutate(trimmed);
  }

  function toggleSpeak(message: RestaurantAiMessage): void {
    if (!isSpeechSynthesisSupported()) return;
    if (speakingId === message.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    stopSpeaking();
    setSpeakingId(message.id);
    speakText(contentForSpeech(message.content), locale as SpeechLocale, {
      onEnd: () => setSpeakingId((cur) => (cur === message.id ? null : cur)),
    });
  }

  async function startNewConversation(): Promise<void> {
    stopSpeaking();
    setSpeakingId(null);
    const created = await createRestaurantAiConversation({
      branchCode: branch?.code,
      locale,
      title: "New conversation",
    });
    setConversationId(created.id);
    await queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
  }

  async function clearConversation(): Promise<void> {
    if (!conversationId) {
      setDraft("");
      return;
    }
    stopSpeaking();
    setSpeakingId(null);
    await deleteRestaurantAiConversation(conversationId);
    setConversationId(null);
    await queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
  }

  function toggleMic(): void {
    setVoiceError(null);
    if (listening) {
      listenHandleRef.current?.stop();
      listenHandleRef.current = null;
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceError("Speech recognition is not supported in this browser.");
      return;
    }
    setListening(true);
    const handle = startVoiceListening({
      locale: locale as SpeechLocale,
      onPartial: (text) => setDraft(text),
      onFinal: (text) => {
        setDraft(text);
        setListening(false);
        listenHandleRef.current = null;
      },
      onError: (message) => {
        setVoiceError(message);
        setListening(false);
        listenHandleRef.current = null;
      },
      onEnd: () => {
        setListening(false);
        listenHandleRef.current = null;
      },
    });
    listenHandleRef.current = handle;
    if (!handle) setListening(false);
  }

  const openaiConfigured = statusQuery.data?.openaiConfigured;
  const canSpeak = isSpeechSynthesisSupported();

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-[color:var(--brand)]" />
            AI Assistant
          </span>
        }
        subtitle="Ask questions about live restaurant sales, inventory, kitchen pace, and accounting — answers use verified backend data."
      />

      {openaiConfigured === false ? (
        <div className={`${panelClass} border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100`}>
          LLM is not configured or is disabled. Super Admin must enable a provider (OpenAI / OpenRouter / Groq)
          and set the API key under{" "}
          <strong>Super Admin → Settings → LLM / Restaurant AI</strong>
          {statusQuery.data?.configSource === "none" && statusQuery.data?.openaiEnabled === false
            ? " (currently disabled)."
            : " (or set OPENAI_API_KEY on the API host)."}{" "}
          Dashboard AI Insights cards still work from live analytics.
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className={`${panelClass} space-y-3 p-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold">Conversations</div>
            <button
              type="button"
              className="text-xs font-medium text-[color:var(--brand-dark)] underline-offset-2 hover:underline dark:text-amber-300"
              onClick={() => void startNewConversation()}
            >
              New
            </button>
          </div>
          <div className="max-h-64 space-y-1 overflow-auto">
            {(conversationsQuery.data ?? []).length === 0 ? (
              <p className={`text-xs ${mutedClass}`}>No saved chats yet.</p>
            ) : (
              (conversationsQuery.data ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setConversationId(c.id)}
                  className={`block w-full rounded-lg px-2 py-1.5 text-left text-xs ${
                    conversationId === c.id
                      ? "bg-[color:var(--brand)]/15 font-semibold text-[color:var(--ink)] dark:text-white"
                      : "text-[color:var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  {c.title}
                </button>
              ))
            )}
          </div>
          <label className={`block text-xs ${mutedClass}`}>
            Voice language
            <select
              className={`${fieldInputClass} mt-1 w-full`}
              value={locale}
              onChange={(e) => setLocale(e.target.value as RestaurantAiLocale)}
            >
              <option value="en">English</option>
              <option value="ur">Urdu</option>
              <option value="ar">Arabic</option>
              <option value="fr">French</option>
              <option value="de">German</option>
            </select>
          </label>
        </aside>

        <div className="space-y-3">
          <div className={`${panelClass} p-3`}>
            <div className="text-sm font-semibold">Suggested questions</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={chatMutation.isPending || openaiConfigured === false || !branch?.code}
                  onClick={() => ask(s.question)}
                  className="rounded-full border border-[color:var(--line)] px-3 py-1 text-xs text-[color:var(--ink)] hover:border-[color:var(--brand)] disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${cardClass} flex min-h-[22rem] flex-col p-3`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">Conversation</div>
              <button
                type="button"
                className={`text-xs ${mutedClass} hover:underline`}
                onClick={() => void clearConversation()}
              >
                Clear
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-auto rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] p-3 dark:border-slate-800 dark:bg-slate-950/40">
              {messages.length === 0 ? (
                <p className={`text-center text-sm ${mutedClass}`}>
                  Ask a question or tap a suggestion. Answers use live branch data for{" "}
                  <strong>{branch?.name ?? "—"}</strong>.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[92%] ${
                      m.role === "user" ? "ml-auto" : "mr-auto"
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-3 py-2 text-sm ${
                        m.role === "user"
                          ? "bg-[color:var(--brand)] text-white"
                          : "bg-white text-[color:var(--ink)] shadow-sm dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {m.role === "assistant" ? (
                        <RestaurantAiMessageContent content={m.content} />
                      ) : (
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      )}
                    </div>
                    {m.role === "assistant" && canSpeak ? (
                      <div className="mt-1 flex items-center gap-2 pl-1">
                        <button
                          type="button"
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                            speakingId === m.id
                              ? "bg-[color:var(--brand)]/15 font-medium text-[color:var(--brand-dark)] dark:text-amber-300"
                              : `${mutedClass} hover:bg-black/5 dark:hover:bg-white/5`
                          }`}
                          onClick={() => toggleSpeak(m)}
                          title={speakingId === m.id ? "Stop speaking" : "Speak this reply"}
                        >
                          {speakingId === m.id ? (
                            <IconStop className="h-3 w-3" />
                          ) : (
                            <IconSpeaker className="h-3 w-3" />
                          )}
                          {speakingId === m.id ? "Stop" : "Speak"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
              {chatMutation.isPending ? (
                <p className={`text-sm ${mutedClass}`}>Researching live restaurant data…</p>
              ) : null}
              {chatMutation.isError ? (
                <p className="text-sm text-red-600 dark:text-red-300">
                  {chatMutation.error instanceof Error ? chatMutation.error.message : "Chat failed"}
                </p>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-2">
              <textarea
                className={`${fieldInputClass} min-h-[2.75rem] flex-1 resize-y`}
                rows={2}
                value={draft}
                placeholder="Ask about sales, stock, kitchen pace…"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    ask(draft);
                  }
                }}
              />
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${
                  listening
                    ? "border-red-400 bg-red-50 text-red-700"
                    : "border-[color:var(--line)] text-[color:var(--ink)] dark:border-slate-700 dark:text-slate-100"
                }`}
                onClick={toggleMic}
                title="Voice input"
              >
                {listening ? <IconMicOff className="h-4 w-4" /> : <IconMic className="h-4 w-4" />}
                {listening ? "Stop" : "Mic"}
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--brand)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                disabled={!draft.trim() || chatMutation.isPending || openaiConfigured === false || !branch?.code}
                onClick={() => ask(draft)}
              >
                <IconSend className="h-4 w-4" />
                Send
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              {voiceError ? <span className="text-red-600">{voiceError}</span> : null}
              {!canSpeak ? (
                <span className={mutedClass}>Text-to-speech not available in this browser.</span>
              ) : (
                <span className={mutedClass}>Tap Speak under a reply to hear it.</span>
              )}
              {!isSpeechRecognitionSupported() ? (
                <span className={mutedClass}>Microphone speech-to-text not available here.</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
