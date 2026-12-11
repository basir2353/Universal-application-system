import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { RestaurantAiLocale } from "@platform/contracts";
import { chatRestaurantAi, fetchRestaurantAiInsights } from "../api/restaurantAi";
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

export function RestaurantAiFloatingWidget(): JSX.Element | null {
  const navigate = useNavigate();
  const location = useLocation();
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
  const [speaking, setSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [loadOverview, setLoadOverview] = useState(false);
  const listenRef = useRef<{ stop: () => void } | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const overviewQuery = useQuery({
    queryKey: ["restaurant-ai-insights-float", branch?.code],
    queryFn: () => fetchRestaurantAiInsights({ branchCode: branch!.code }),
    enabled: Boolean(open && tab === "overview" && loadOverview && branch?.code),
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
    },
  });

  useEffect(() => {
    return () => {
      listenRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  if (!allowed || onAssistantPage) return null;

  function send(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !branch?.code || chatMutation.isPending) return;
    stopSpeaking();
    setSpeaking(false);
    setTab("ask");
    setReply(null);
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

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <div
          className="pointer-events-auto flex w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          role="dialog"
          aria-label="AI quick assist"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[color:var(--line)] bg-[color:var(--brand)] px-3 py-2.5 text-white dark:border-slate-700">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <IconSparkles className="h-4 w-4" />
              AI Assist
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-lg p-1.5 hover:bg-white/15"
                title="Open full assistant"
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

          <div className="flex gap-1 border-b border-[color:var(--line)] p-1.5 dark:border-slate-700">
            <button
              type="button"
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium ${
                tab === "ask"
                  ? "bg-[color:var(--brand)]/15 text-[color:var(--ink)] dark:text-white"
                  : mutedClass
              }`}
              onClick={() => setTab("ask")}
            >
              <IconMic className="h-3.5 w-3.5" />
              Ask / Voice
            </button>
            <button
              type="button"
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium ${
                tab === "overview"
                  ? "bg-[color:var(--brand)]/15 text-[color:var(--ink)] dark:text-white"
                  : mutedClass
              }`}
              onClick={() => {
                setTab("overview");
                setLoadOverview(true);
              }}
            >
              <IconChart className="h-3.5 w-3.5" />
              Overview
            </button>
          </div>

          <div className="border-b border-[color:var(--line)] px-3 py-1.5 dark:border-slate-700">
            <label className={`flex items-center justify-between gap-2 text-[11px] ${mutedClass}`}>
              Language
              <select
                className="rounded-md border border-[color:var(--line)] bg-transparent px-1.5 py-0.5 text-xs text-[color:var(--ink)] dark:border-slate-700 dark:text-slate-100"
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
          </div>

          <div className="max-h-[22rem] min-h-[11rem] overflow-y-auto p-3">
            {tab === "overview" ? (
              <div className="space-y-2 text-sm">
                {!branch?.code ? (
                  <p className={mutedClass}>Select a branch first.</p>
                ) : overviewQuery.isLoading ? (
                  <p className={mutedClass}>Loading live overview…</p>
                ) : overviewQuery.isError ? (
                  <p className="text-red-600 dark:text-red-300">
                    {overviewQuery.error instanceof Error
                      ? overviewQuery.error.message
                      : "Overview failed"}
                  </p>
                ) : overviewQuery.data ? (
                  <>
                    <p className="text-[color:var(--ink)] dark:text-slate-100">
                      {overviewQuery.data.overview}
                    </p>
                    <div className="space-y-1.5">
                      {overviewQuery.data.cards.slice(0, 4).map((card) => (
                        <div
                          key={card.id}
                          className="rounded-lg border border-[color:var(--line)] px-2.5 py-2 dark:border-slate-700"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">{card.title}</span>
                            <span className="text-xs tabular-nums text-[color:var(--brand-dark)] dark:text-amber-300">
                              {card.metricValue}
                            </span>
                          </div>
                          <p className={`mt-0.5 text-[11px] leading-snug ${mutedClass}`}>
                            {card.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className={mutedClass}>Tap Overview to load.</p>
                )}
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                {!reply && !chatMutation.isPending ? (
                  <p className={mutedClass}>
                    Tap the mic to ask by voice, or type a short question about{" "}
                    <strong>{branch?.name ?? "this branch"}</strong>.
                  </p>
                ) : null}
                {chatMutation.isPending ? (
                  <p className={mutedClass}>Thinking with live data…</p>
                ) : null}
                {chatMutation.isError ? (
                  <p className="text-red-600 dark:text-red-300">
                    {chatMutation.error instanceof Error
                      ? chatMutation.error.message
                      : "Chat failed"}
                  </p>
                ) : null}
                {reply ? (
                  <div className="space-y-2">
                    <div className="rounded-xl bg-[color:var(--surface-muted,#f8fafc)] p-2.5 dark:bg-slate-950/50">
                      <RestaurantAiMessageContent content={reply} />
                    </div>
                    {isSpeechSynthesisSupported() ? (
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                          speaking
                            ? "bg-[color:var(--brand)]/15 font-medium"
                            : mutedClass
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
              <div className="flex items-end gap-1.5">
                <textarea
                  className="min-h-[2.25rem] flex-1 resize-none rounded-xl border border-[color:var(--line)] bg-transparent px-2.5 py-1.5 text-xs outline-none focus:border-[color:var(--brand)] dark:border-slate-700"
                  rows={2}
                  value={draft}
                  placeholder="Ask anything…"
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
                  className={`rounded-xl border p-2 ${
                    listening
                      ? "border-red-400 bg-red-50 text-red-700"
                      : "border-[color:var(--line)] dark:border-slate-700"
                  }`}
                  title={listening ? "Stop mic" : "Voice ask"}
                  onClick={toggleMic}
                >
                  {listening ? <IconMicOff className="h-4 w-4" /> : <IconMic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  className="rounded-xl bg-[color:var(--brand)] p-2 text-white disabled:opacity-50"
                  disabled={!draft.trim() || chatMutation.isPending || !branch?.code}
                  title="Send"
                  onClick={() => send(draft)}
                >
                  <IconSend className="h-4 w-4" />
                </button>
              </div>
              {voiceError ? <p className="mt-1 text-[11px] text-red-600">{voiceError}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        className="pointer-events-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--brand)] text-white shadow-lg shadow-[color:var(--brand)]/35 transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2"
        aria-label={open ? "Close AI assist" : "Open AI assist"}
        title="AI Assist"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <IconClose className="h-5 w-5" /> : <IconSparkles className="h-6 w-6" />}
      </button>
    </div>
  );
}
