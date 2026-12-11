import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  RestaurantAiConversation,
  RestaurantAiLocale,
  RestaurantAiMessage,
} from "@platform/contracts";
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
  detectLocaleFromSpeech,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  startVoiceListening,
  stopSpeaking,
  type SpeechLocale,
} from "../../lib/restaurantAiVoice";
import { fieldInputClass, mutedClass } from "../../lib/themeClasses";
import { useSessionStore } from "../../../stores/sessionStore";
import { usePopsStore } from "../../../stores/popsStore";

type Suggestion = { label: string; question: string; needs?: string[] };

const CHAT_PAGE_SIZE = 8;

function pktDayKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function dayKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return pktDayKey(d);
}

function addDaysKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function chatGroupLabel(dayKey: string, todayKey: string, yesterdayKey: string): string {
  if (dayKey === todayKey) return "Today";
  if (dayKey === yesterdayKey) return "Yesterday";
  return dayKey;
}

const LOCALES: { id: RestaurantAiLocale; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "ur", label: "Urdu", short: "UR" },
  { id: "ar", label: "Arabic", short: "AR" },
  { id: "fr", label: "French", short: "FR" },
  { id: "de", label: "German", short: "DE" },
];

const SUGGESTIONS: Suggestion[] = [
  { label: "Today’s sales", question: "How much did we sell today?" },
  { label: "Week compare", question: "Compare this week with last week." },
  { label: "Top products", question: "Which products are selling the most?" },
  { label: "Sales drop", question: "Why might sales have decreased recently?" },
  {
    label: "Profit",
    question: "What is our current profit snapshot and any data gaps?",
    needs: ["pops.accounting.manage"],
  },
  {
    label: "Expenses",
    question: "What are our highest expenses this month?",
    needs: ["pops.accounting.manage"],
  },
  {
    label: "Low stock",
    question: "Which products or ingredients are running low?",
    needs: ["pops.inventory.manage"],
  },
  {
    label: "Buy next",
    question: "Based on low stock alerts, what should we consider purchasing?",
    needs: ["pops.inventory.manage"],
  },
  { label: "Busy hours", question: "What are our busiest sales hours?" },
  { label: "Kitchen", question: "Where are kitchen delays occurring?" },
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

function TypingDots(): JSX.Element {
  return (
    <div className="inline-flex items-center gap-1 px-1 py-0.5" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--brand)]"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </div>
  );
}

export function RestaurantAiAssistantPage(): JSX.Element {
  const queryClient = useQueryClient();
  const claims = useSessionStore((s) => s.claims);
  const branch = usePopsStore((s) => s.branch);
  const locale = usePopsStore((s) => s.aiLocale);
  const setAiLocale = usePopsStore((s) => s.setAiLocale);
  const permissions = claims?.permissions;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [chatSearch, setChatSearch] = useState("");
  const [chatDayFilter, setChatDayFilter] = useState("");
  const [chatVisibleCount, setChatVisibleCount] = useState(CHAT_PAGE_SIZE);
  const listenHandleRef = useRef<{ stop: () => void } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const statusQuery = useQuery({
    queryKey: ["restaurant-ai-status"],
    queryFn: fetchRestaurantAiStatus,
    staleTime: 60_000,
  });

  const conversationsQuery = useQuery({
    queryKey: ["restaurant-ai-conversations"],
    queryFn: listRestaurantAiConversations,
    staleTime: 15_000,
  });

  const detailQuery = useQuery({
    queryKey: ["restaurant-ai-conversation", conversationId],
    queryFn: () => fetchRestaurantAiConversation(conversationId!),
    enabled: Boolean(conversationId),
    staleTime: 5_000,
  });

  const messages: RestaurantAiMessage[] = detailQuery.data?.messages ?? [];
  const todayKey = pktDayKey();
  const yesterdayKey = addDaysKey(todayKey, -1);

  const filteredChats = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    const all = conversationsQuery.data ?? [];
    return all.filter((c) => {
      if (q && !c.title.toLowerCase().includes(q)) return false;
      if (chatDayFilter) {
        const day = dayKeyFromIso(c.updatedAt || c.createdAt);
        if (day !== chatDayFilter) return false;
      }
      return true;
    });
  }, [conversationsQuery.data, chatSearch, chatDayFilter]);

  const visibleChats = useMemo(
    () => filteredChats.slice(0, chatVisibleCount),
    [filteredChats, chatVisibleCount],
  );

  const groupedChats = useMemo(() => {
    const groups: { label: string; items: RestaurantAiConversation[] }[] = [];
    const map = new Map<string, RestaurantAiConversation[]>();
    for (const c of visibleChats) {
      const day = dayKeyFromIso(c.updatedAt || c.createdAt) || "unknown";
      const label = chatGroupLabel(day, todayKey, yesterdayKey);
      const list = map.get(label) ?? [];
      list.push(c);
      map.set(label, list);
    }
    // Preserve order: Today, Yesterday, then other days as they appear
    const preferred = ["Today", "Yesterday"];
    for (const label of preferred) {
      const items = map.get(label);
      if (items?.length) groups.push({ label, items });
      map.delete(label);
    }
    for (const [label, items] of map) {
      groups.push({ label, items });
    }
    return groups;
  }, [visibleChats, todayKey, yesterdayKey]);

  const hasMoreChats = filteredChats.length > chatVisibleCount;

  useEffect(() => {
    setChatVisibleCount(CHAT_PAGE_SIZE);
  }, [chatSearch, chatDayFilter]);

  const suggestions = useMemo(
    () => SUGGESTIONS.filter((s) => hasPerm(permissions, s.needs)).slice(0, 8),
    [permissions],
  );

  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      chatRestaurantAi({
        conversationId,
        message,
        branchCode: branch?.code ?? "",
        locale: localeRef.current,
      }),
    onSuccess: (res) => {
      setConversationId(res.conversationId);
      setDraft("");
      setPendingUser(null);
      void queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
      void queryClient.invalidateQueries({
        queryKey: ["restaurant-ai-conversation", res.conversationId],
      });
    },
    onError: () => setPendingUser(null),
  });

  function applyVoiceLocale(text: string): RestaurantAiLocale {
    const detected = detectLocaleFromSpeech(text, localeRef.current);
    if (detected !== localeRef.current) {
      localeRef.current = detected;
      setAiLocale(detected);
    }
    return detected;
  }

  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, pendingUser, chatMutation.isPending]);

  function ask(question: string): void {
    const trimmed = question.trim();
    if (!trimmed || !branch?.code || chatMutation.isPending) return;
    stopSpeaking();
    setSpeakingId(null);
    setPendingUser(trimmed);
    setDraft("");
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
    setPendingUser(null);
    const created = await createRestaurantAiConversation({
      branchCode: branch?.code,
      locale: localeRef.current,
      title: "New conversation",
    });
    setConversationId(created.id);
    void queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
    composerRef.current?.focus();
  }

  async function clearConversation(): Promise<void> {
    if (!conversationId) {
      setDraft("");
      setPendingUser(null);
      return;
    }
    stopSpeaking();
    setSpeakingId(null);
    setPendingUser(null);
    await deleteRestaurantAiConversation(conversationId);
    setConversationId(null);
    void queryClient.invalidateQueries({ queryKey: ["restaurant-ai-conversations"] });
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
      setVoiceError("Speech recognition isn’t available in this browser.");
      return;
    }
    setListening(true);
    const handle = startVoiceListening({
      locale: localeRef.current as SpeechLocale,
      onPartial: (text) => setDraft(text),
      onFinal: (text) => {
        setListening(false);
        listenHandleRef.current = null;
        const trimmed = text.trim();
        if (!trimmed) return;
        applyVoiceLocale(trimmed);
        setDraft(trimmed);
        ask(trimmed);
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
  const busy = chatMutation.isPending;
  const empty = messages.length === 0 && !pendingUser;

  return (
    <div className="mx-auto flex h-[min(72vh,44rem)] w-full min-h-[28rem] max-w-6xl flex-col gap-3">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[color:var(--brand)]/12 text-[color:var(--brand)]">
              <IconSparkles className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[color:var(--ink)] dark:text-white">
                AI Assistant
              </h1>
              <p className={`text-xs ${mutedClass}`}>
                Live data · {branch?.name ?? "No branch"} ·{" "}
                {statusQuery.data?.provider ? statusQuery.data.provider : "LLM"}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`text-[10px] font-medium uppercase tracking-wide ${mutedClass}`}>
            Language
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {LOCALES.map((l) => (
              <button
                key={l.id}
                type="button"
                title={`${l.label} — also updates automatically when you speak`}
                onClick={() => setAiLocale(l.id)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold tracking-wide transition ${
                  locale === l.id
                    ? "bg-[color:var(--brand)] text-white"
                    : "bg-black/[0.04] text-[color:var(--muted)] hover:bg-black/[0.07] dark:bg-white/5 dark:hover:bg-white/10"
                }`}
              >
                {l.short}
              </button>
            ))}
          </div>
          <span className={`text-[10px] ${mutedClass}`}>Voice speech also updates this</span>
        </div>
      </header>

      {openaiConfigured === false ? (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          LLM isn’t ready. Super Admin → Settings → LLM / Restaurant AI.
        </div>
      ) : null}

      <div className="grid min-h-0 min-w-0 flex-1 gap-3 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col rounded-2xl border border-[color:var(--line)] bg-white/90 p-2 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mb-1.5 flex shrink-0 items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
              Chats
            </span>
            <button
              type="button"
              className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--brand-dark)] hover:bg-[color:var(--brand)]/10 dark:text-amber-300"
              onClick={() => void startNewConversation()}
            >
              + New
            </button>
          </div>

          <div className="mb-2 shrink-0 space-y-1.5 px-0.5">
            <input
              type="search"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chats…"
              className={`${fieldInputClass} w-full !px-2 !py-1.5 text-xs`}
            />
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={chatDayFilter}
                onChange={(e) => setChatDayFilter(e.target.value)}
                className={`${fieldInputClass} min-w-0 flex-1 !px-2 !py-1.5 text-xs`}
                title="Filter by day"
              />
              {chatDayFilter ? (
                <button
                  type="button"
                  className={`shrink-0 rounded-md px-1.5 py-1 text-[10px] ${mutedClass} hover:bg-black/[0.04]`}
                  onClick={() => setChatDayFilter("")}
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  !chatDayFilter
                    ? "bg-[color:var(--brand)]/15 text-[color:var(--brand-dark)]"
                    : mutedClass
                }`}
                onClick={() => setChatDayFilter("")}
              >
                All
              </button>
              <button
                type="button"
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  chatDayFilter === todayKey
                    ? "bg-[color:var(--brand)]/15 text-[color:var(--brand-dark)]"
                    : mutedClass
                }`}
                onClick={() => setChatDayFilter(todayKey)}
              >
                Today
              </button>
              <button
                type="button"
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  chatDayFilter === yesterdayKey
                    ? "bg-[color:var(--brand)]/15 text-[color:var(--brand-dark)]"
                    : mutedClass
                }`}
                onClick={() => setChatDayFilter(yesterdayKey)}
              >
                Yesterday
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {filteredChats.length === 0 ? (
              <p className={`px-2 py-3 text-center text-[11px] ${mutedClass}`}>
                {(conversationsQuery.data ?? []).length === 0 ? "No chats yet" : "No matching chats"}
              </p>
            ) : (
              groupedChats.map((group) => (
                <div key={group.label}>
                  <div className="sticky top-0 z-[1] bg-white/95 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)] dark:bg-slate-900/95">
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setConversationId(c.id);
                          setPendingUser(null);
                        }}
                        className={`block w-full truncate rounded-lg px-2.5 py-2 text-left text-xs transition ${
                          conversationId === c.id
                            ? "bg-[color:var(--brand)]/14 font-semibold text-[color:var(--ink)] dark:text-white"
                            : "text-[color:var(--muted)] hover:bg-black/[0.04] dark:hover:bg-white/5"
                        }`}
                        title={c.title}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
            {hasMoreChats ? (
              <button
                type="button"
                className="w-full rounded-lg border border-[color:var(--line)] py-1.5 text-[11px] font-semibold text-[color:var(--brand-dark)] hover:bg-[color:var(--brand)]/10 dark:border-slate-700 dark:text-amber-300"
                onClick={() => setChatVisibleCount((n) => n + CHAT_PAGE_SIZE)}
              >
                Load more ({filteredChats.length - chatVisibleCount} left)
              </button>
            ) : null}
          </div>
          {conversationId ? (
            <button
              type="button"
              className={`mt-1 shrink-0 rounded-lg px-2 py-1.5 text-left text-[11px] ${mutedClass} hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30`}
              onClick={() => void clearConversation()}
            >
              Delete this chat
            </button>
          ) : null}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-gradient-to-b from-white to-[color:var(--surface-muted,#f8fafc)] shadow-sm dark:border-slate-800 dark:from-slate-900 dark:to-slate-950">
          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4">
            {empty ? (
              <div className="mx-auto flex max-w-lg flex-col items-center px-2 py-8 text-center">
                <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--brand)]/12 text-[color:var(--brand)]">
                  <IconSparkles className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">
                  Ask anything about this branch
                </p>
                <p className={`mt-1 text-xs ${mutedClass}`}>
                  Sales, stock, kitchen pace, profit — grounded in live POS data.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      disabled={busy || openaiConfigured === false || !branch?.code}
                      onClick={() => ask(s.question)}
                      className="rounded-full border border-[color:var(--line)] bg-white px-3 py-1.5 text-xs font-medium text-[color:var(--ink)] shadow-sm transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-dark)] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex max-w-[min(92%,40rem)] flex-col ${
                      m.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "rounded-br-md bg-[color:var(--brand)] text-white"
                          : "rounded-bl-md border border-[color:var(--line)] bg-white text-[color:var(--ink)] shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {m.role === "assistant" ? (
                        <RestaurantAiMessageContent content={m.content} />
                      ) : (
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      )}
                    </div>
                    {m.role === "assistant" && canSpeak ? (
                      <button
                        type="button"
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] transition ${
                          speakingId === m.id
                            ? "bg-[color:var(--brand)]/12 font-medium text-[color:var(--brand-dark)] dark:text-amber-300"
                            : `${mutedClass} hover:bg-black/[0.04] dark:hover:bg-white/5`
                        }`}
                        onClick={() => toggleSpeak(m)}
                      >
                        {speakingId === m.id ? (
                          <IconStop className="h-3 w-3" />
                        ) : (
                          <IconSpeaker className="h-3 w-3" />
                        )}
                        {speakingId === m.id ? "Stop" : "Speak"}
                      </button>
                    ) : null}
                  </div>
                ))}
                {pendingUser ? (
                  <div className="ml-auto flex max-w-[min(92%,40rem)] flex-col items-end">
                    <div className="rounded-2xl rounded-br-md bg-[color:var(--brand)] px-3.5 py-2.5 text-sm text-white opacity-90">
                      {pendingUser}
                    </div>
                  </div>
                ) : null}
                {busy ? (
                  <div className="mr-auto rounded-2xl rounded-bl-md border border-[color:var(--line)] bg-white px-3.5 py-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <TypingDots />
                  </div>
                ) : null}
                {chatMutation.isError ? (
                  <p className="text-sm text-red-600 dark:text-red-300">
                    {chatMutation.error instanceof Error ? chatMutation.error.message : "Chat failed"}
                  </p>
                ) : null}
              </>
            )}
          </div>

          {!empty ? (
            <div className="flex gap-1.5 overflow-x-auto border-t border-[color:var(--line)] px-3 py-2 dark:border-slate-800">
              {suggestions.slice(0, 5).map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={busy || openaiConfigured === false || !branch?.code}
                  onClick={() => ask(s.question)}
                  className="shrink-0 rounded-full bg-black/[0.04] px-2.5 py-1 text-[11px] font-medium text-[color:var(--ink)] hover:bg-[color:var(--brand)]/12 disabled:opacity-40 dark:bg-white/5 dark:text-slate-200"
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="shrink-0 border-t border-[color:var(--line)] bg-white/90 p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom,0px))] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-end gap-2 rounded-2xl border border-[color:var(--line)] bg-white p-1.5 shadow-sm focus-within:border-[color:var(--brand)] dark:border-slate-700 dark:bg-slate-950">
              <textarea
                ref={composerRef}
                className="max-h-28 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-[color:var(--muted)]"
                rows={1}
                value={draft}
                placeholder={listening ? "Listening…" : "Ask about sales, stock, kitchen…"}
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
                className={`mb-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                  listening
                    ? "bg-red-500 text-white"
                    : "text-[color:var(--muted)] hover:bg-black/[0.05] dark:hover:bg-white/10"
                }`}
                onClick={toggleMic}
                title={listening ? "Stop mic" : "Voice"}
              >
                {listening ? <IconMicOff className="h-4 w-4" /> : <IconMic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                className="mb-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand)] text-white transition hover:opacity-95 disabled:opacity-40"
                disabled={!draft.trim() || busy || openaiConfigured === false || !branch?.code}
                onClick={() => ask(draft)}
                title="Send"
              >
                <IconSend className="h-4 w-4" />
              </button>
            </div>
            {voiceError ? <p className="mt-1.5 px-1 text-[11px] text-red-600">{voiceError}</p> : null}
          </div>
        </section>
      </div>
    </div>
  );
}
