import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { RestaurantAiLocale } from "@platform/contracts";
import { chatRestaurantAi, fetchRestaurantAiInsights, fetchRestaurantAiStatus } from "../api/restaurantAi";
import {
  contentForSpeech,
  RestaurantAiMessageContent,
} from "./RestaurantAiMessageContent";
import {
  IconChart,
  IconClose,
  IconExternal,
  IconMic,
  IconMicOff,
  IconSend,
  IconSparkles,
  IconSpeaker,
  IconStop,
} from "./restaurantAiIcons";
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  startVoiceListening,
  stopSpeaking,
  type SpeechLocale,
} from "../lib/restaurantAiVoice";
import { canAccessNavPath } from "../lib/roleAccess";
import { mutedClass } from "../lib/themeClasses";
import { useSessionStore } from "../../stores/sessionStore";
import { usePopsStore } from "../../stores/popsStore";

type PanelTab = "ask" | "overview";

const LOCALES: { id: RestaurantAiLocale; short: string }[] = [
  { id: "en", short: "EN" },
  { id: "ur", short: "UR" },
  { id: "ar", short: "AR" },
  { id: "fr", short: "FR" },
  { id: "de", short: "DE" },
];

const QUICK_ASK = [
  { label: "Today", q: "How much did we sell today?" },
  { label: "Compare", q: "Compare this week with last week." },
  { label: "Top items", q: "Which products are selling the most?" },
];

function TypingDots(): JSX.Element {
  return (
    <div className="inline-flex items-center gap-1" aria-label="Thinking">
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

export function RestaurantAiFloatingWidget(): JSX.Element | null {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const claims = useSessionStore((s) => s.claims);
  const branch = usePopsStore((s) => s.branch);
  const permissions = claims?.permissions ?? [];

  const allowed = canAccessNavPath("assistant", permissions);
  const onAssistantPage = location.pathname.includes("/pops/assistant");

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PanelTab>("ask");
  const [locale, setLocale] = useState<RestaurantAiLocale>("en");
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const listenRef = useRef<{ stop: () => void } | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useQuery({
    queryKey: ["restaurant-ai-status"],
    queryFn: fetchRestaurantAiStatus,
    enabled: open,
    staleTime: 60_000,
  });

  const overviewQuery = useQuery({
    queryKey: ["restaurant-ai-insights-float", branch?.code],
    queryFn: () => fetchRestaurantAiInsights({ branchCode: branch!.code }),
    enabled: Boolean(open && branch?.code),
    staleTime: 45_000,
  });

  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      chatRestaurantAi({
        message,
        branchCode: branch?.code ?? "",
        locale: localeRef.current,
      }),
    onSuccess: (res) => {
      setReply(res.message.content);
      setDraft("");
      setPendingUser(null);
    },
    onError: () => setPendingUser(null),
  });

  useEffect(() => {
    return () => {
      listenRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!open || !branch?.code) return;
    void queryClient.prefetchQuery({
      queryKey: ["restaurant-ai-insights-float", branch.code],
      queryFn: () => fetchRestaurantAiInsights({ branchCode: branch.code }),
      staleTime: 45_000,
    });
  }, [open, branch?.code, queryClient]);

  if (!allowed || onAssistantPage) return null;

  function send(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !branch?.code || chatMutation.isPending) return;
    stopSpeaking();
    setSpeaking(false);
    setTab("ask");
    setReply(null);
    setPendingUser(trimmed);
    setDraft("");
    chatMutation.mutate(trimmed);
  }

  function toggleMic(): void {
    setVoiceError(null);
    if (listening) {
      listenRef.current?.stop();
      listenRef.current = null;
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceError("Mic speech not supported here.");
      return;
    }
    setListening(true);
    setTab("ask");
    const handle = startVoiceListening({
      locale: locale as SpeechLocale,
      onPartial: (t) => setDraft(t),
      onFinal: (t) => {
        setDraft(t);
        setListening(false);
        listenRef.current = null;
        if (t.trim()) send(t);
      },
      onError: (msg) => {
        setVoiceError(msg);
        setListening(false);
        listenRef.current = null;
      },
      onEnd: () => {
        setListening(false);
        listenRef.current = null;
      },
    });
    listenRef.current = handle;
    if (!handle) setListening(false);
  }

  function toggleSpeakReply(): void {
    if (!reply || !isSpeechSynthesisSupported()) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakText(contentForSpeech(reply), locale as SpeechLocale, {
      onEnd: () => setSpeaking(false),
    });
  }

  const busy = chatMutation.isPending;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <div
          className="pointer-events-auto flex w-[min(23rem,calc(100vw-1.25rem))] origin-bottom-right flex-col overflow-hidden rounded-[1.25rem] border border-[color:var(--line)] bg-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.28)] dark:border-slate-700 dark:bg-slate-900"
          role="dialog"
          aria-label="AI quick assist"
        >
          <div className="relative overflow-hidden bg-[color:var(--brand)] px-3.5 py-3 text-white">
            <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10" />
            <div className="relative flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <IconSparkles className="h-4 w-4 shrink-0" />
                  AI Assist
                </div>
                <p className="truncate text-[11px] text-white/80">{branch?.name ?? "Select a branch"}</p>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  className="rounded-lg p-1.5 hover:bg-white/15"
                  title="Full assistant"
                  onClick={() => {
                    setOpen(false);
                    navigate("/pops/assistant");
                  }}
                >
                  <IconExternal className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="rounded-lg p-1.5 hover:bg-white/15"
                  aria-label="Close"
                  onClick={() => {
                    setOpen(false);
                    stopSpeaking();
                    setSpeaking(false);
                  }}
                >
                  <IconClose className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-b border-[color:var(--line)] px-2.5 py-1.5 dark:border-slate-700">
            <div className="flex rounded-lg bg-black/[0.04] p-0.5 dark:bg-white/5">
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  tab === "ask" ? "bg-white text-[color:var(--ink)] shadow-sm dark:bg-slate-800 dark:text-white" : mutedClass
                }`}
                onClick={() => setTab("ask")}
              >
                <IconMic className="h-3 w-3" />
                Ask
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  tab === "overview"
                    ? "bg-white text-[color:var(--ink)] shadow-sm dark:bg-slate-800 dark:text-white"
                    : mutedClass
                }`}
                onClick={() => setTab("overview")}
              >
                <IconChart className="h-3 w-3" />
                Overview
              </button>
            </div>
            <div className="flex gap-0.5">
              {LOCALES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    locale === l.id
                      ? "bg-[color:var(--brand)] text-white"
                      : `${mutedClass} hover:bg-black/[0.05] dark:hover:bg-white/10`
                  }`}
                  onClick={() => setLocale(l.id)}
                >
                  {l.short}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[20rem] min-h-[10.5rem] overflow-y-auto p-3">
            {tab === "overview" ? (
              <div className="space-y-2.5 text-sm">
                {!branch?.code ? (
                  <p className={mutedClass}>Select a branch first.</p>
                ) : overviewQuery.isLoading ? (
                  <div className="flex items-center gap-2 py-6 justify-center">
                    <TypingDots />
                    <span className={`text-xs ${mutedClass}`}>Loading overview…</span>
                  </div>
                ) : overviewQuery.isError ? (
                  <p className="text-xs text-red-600 dark:text-red-300">
                    {overviewQuery.error instanceof Error
                      ? overviewQuery.error.message
                      : "Overview failed"}
                  </p>
                ) : overviewQuery.data ? (
                  <>
                    <p className="text-xs leading-relaxed text-[color:var(--ink)] dark:text-slate-100">
                      {overviewQuery.data.overview}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {overviewQuery.data.cards.slice(0, 4).map((card) => (
                        <div
                          key={card.id}
                          className="rounded-xl border border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950/40"
                        >
                          <div className={`text-[10px] font-medium uppercase tracking-wide ${mutedClass}`}>
                            {card.title}
                          </div>
                          <div className="mt-0.5 text-sm font-semibold tabular-nums text-[color:var(--ink)] dark:text-white">
                            {card.metricValue}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2.5 text-sm">
                {!reply && !pendingUser && !busy ? (
                  <div className="space-y-3">
                    <p className={`text-center text-xs ${mutedClass}`}>
                      Tap mic for voice, or a quick ask below.
                    </p>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={toggleMic}
                        className={`inline-flex h-14 w-14 items-center justify-center rounded-full transition ${
                          listening
                            ? "bg-red-500 text-white shadow-lg shadow-red-500/30"
                            : "bg-[color:var(--brand)] text-white shadow-lg shadow-[color:var(--brand)]/30 hover:scale-105"
                        }`}
                        title="Voice ask"
                      >
                        {listening ? <IconMicOff className="h-6 w-6" /> : <IconMic className="h-6 w-6" />}
                      </button>
                    </div>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {QUICK_ASK.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={busy || !branch?.code}
                          onClick={() => send(item.q)}
                          className="rounded-full border border-[color:var(--line)] px-2.5 py-1 text-[11px] font-medium hover:border-[color:var(--brand)] disabled:opacity-40 dark:border-slate-700"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {pendingUser ? (
                  <div className="ml-auto max-w-[90%] rounded-2xl rounded-br-md bg-[color:var(--brand)] px-3 py-2 text-xs text-white">
                    {pendingUser}
                  </div>
                ) : null}
                {busy ? (
                  <div className="mr-auto rounded-2xl rounded-bl-md border border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950/50">
                    <TypingDots />
                  </div>
                ) : null}
                {chatMutation.isError ? (
                  <p className="text-xs text-red-600 dark:text-red-300">
                    {chatMutation.error instanceof Error
                      ? chatMutation.error.message
                      : "Chat failed"}
                  </p>
                ) : null}
                {reply ? (
                  <div className="space-y-1.5">
                    <div className="rounded-2xl rounded-bl-md border border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] p-2.5 dark:border-slate-700 dark:bg-slate-950/50">
                      <RestaurantAiMessageContent content={reply} />
                    </div>
                    {isSpeechSynthesisSupported() ? (
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                          speaking ? "bg-[color:var(--brand)]/15 font-medium" : mutedClass
                        }`}
                        onClick={toggleSpeakReply}
                      >
                        {speaking ? <IconStop className="h-3 w-3" /> : <IconSpeaker className="h-3 w-3" />}
                        {speaking ? "Stop" : "Speak"}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {tab === "ask" ? (
            <div className="border-t border-[color:var(--line)] p-2 dark:border-slate-700">
              <div className="flex items-end gap-1.5 rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] p-1 focus-within:border-[color:var(--brand)] dark:border-slate-700 dark:bg-slate-950">
                <textarea
                  className="max-h-20 min-h-[2.1rem] flex-1 resize-none bg-transparent px-2 py-1.5 text-xs outline-none"
                  rows={1}
                  value={draft}
                  placeholder={listening ? "Listening…" : "Ask anything…"}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send(draft);
                    }
                  }}
                />
                <button
                  type="button"
                  className={`mb-0.5 rounded-xl p-2 ${
                    listening ? "bg-red-500 text-white" : "text-[color:var(--muted)] hover:bg-black/5"
                  }`}
                  title={listening ? "Stop mic" : "Voice"}
                  onClick={toggleMic}
                >
                  {listening ? <IconMicOff className="h-4 w-4" /> : <IconMic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  className="mb-0.5 rounded-xl bg-[color:var(--brand)] p-2 text-white disabled:opacity-40"
                  disabled={!draft.trim() || busy || !branch?.code}
                  title="Send"
                  onClick={() => send(draft)}
                >
                  <IconSend className="h-4 w-4" />
                </button>
              </div>
              {voiceError ? <p className="mt-1 px-1 text-[11px] text-red-600">{voiceError}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        className={`pointer-events-auto inline-flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2 ${
          open
            ? "bg-[color:var(--ink)] dark:bg-slate-700"
            : "bg-[color:var(--brand)] shadow-[color:var(--brand)]/40"
        }`}
        aria-label={open ? "Close AI assist" : "Open AI assist"}
        title="AI Assist"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <IconClose className="h-5 w-5" /> : <IconSparkles className="h-6 w-6" />}
      </button>
    </div>
  );
}
