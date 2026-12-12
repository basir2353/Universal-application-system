import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { RestaurantAiInsightCard, RestaurantAiInsights } from "@platform/contracts";
import { fetchRestaurantAiInsights, fetchRestaurantAiStatus } from "../../api/restaurantAi";
import { IconSparkles } from "../restaurantAiIcons";
import { mutedClass } from "../../lib/themeClasses";

type Props = {
  branchCode: string;
  from: string;
  to: string;
};

const CATEGORY_META: Record<
  RestaurantAiInsightCard["category"],
  { label: string; hint: string; emoji: string }
> = {
  sales: { label: "Sales", hint: "Money from completed bills", emoji: "💰" },
  profit: { label: "Profit", hint: "Revenue minus expenses", emoji: "📈" },
  inventory: { label: "Stock", hint: "Ingredients & product levels", emoji: "📦" },
  forecast: { label: "Forecast", hint: "What tomorrow may look like", emoji: "🔮" },
  operations: { label: "Kitchen", hint: "Speed & delayed tickets", emoji: "⏱️" },
  customers: { label: "Customers", hint: "Guest & loyalty signals", emoji: "👥" },
};

const SEVERITY_META: Record<
  RestaurantAiInsightCard["severity"],
  { label: string; chip: string; bar: string }
> = {
  positive: {
    label: "Good",
    chip: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  warning: {
    label: "Watch",
    chip: "bg-amber-500/15 text-amber-900 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  critical: {
    label: "Alert",
    chip: "bg-red-500/15 text-red-800 dark:text-red-300",
    bar: "bg-red-500",
  },
  info: {
    label: "Info",
    chip: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
    bar: "bg-slate-400",
  },
};

const QUICK_ASKS = [
  { label: "Why did sales change?", q: "Why might sales have changed versus the previous period?" },
  { label: "What should I buy?", q: "Based on low stock, what should we purchase next?" },
  { label: "Busy hours?", q: "What are our busiest sales hours?" },
  { label: "Profit check", q: "What is our current profit snapshot?" },
];

function formatRange(from: string, to: string): string {
  if (!from || !to) return "Selected dates";
  if (from === to) return from;
  return `${from} → ${to}`;
}

function DataPill(props: { ok: boolean; label: string; missingHint?: string }): JSX.Element {
  return (
    <span
      title={props.ok ? undefined : props.missingHint}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        props.ok
          ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
          : "bg-slate-500/10 text-slate-500 dark:text-slate-400"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${props.ok ? "bg-emerald-500" : "bg-slate-400"}`}
        aria-hidden
      />
      {props.label}
      {!props.ok ? <span className="font-normal opacity-70">· off</span> : null}
    </span>
  );
}

function InsightCard({
  card,
  open,
  onToggle,
}: {
  card: RestaurantAiInsightCard;
  open: boolean;
  onToggle: () => void;
}): JSX.Element {
  const cat = CATEGORY_META[card.category];
  const sev = SEVERITY_META[card.severity];

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
      <div className={`h-1 w-full ${sev.bar}`} aria-hidden />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm" aria-hidden>
                {cat.emoji}
              </span>
              <span className={`text-[10px] font-semibold uppercase tracking-wide ${mutedClass}`}>
                {cat.label}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${sev.chip}`}>
                {sev.label}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-semibold text-[color:var(--ink)] dark:text-white">
              {card.title}
            </h3>
            <p className={`mt-0.5 text-[11px] ${mutedClass}`}>{cat.hint}</p>
          </div>
        </div>

        {card.metricValue ? (
          <div className="mt-3 rounded-xl bg-[color:var(--brand)]/8 px-3 py-2.5 dark:bg-white/5">
            <div className={`text-[10px] font-medium uppercase tracking-wide ${mutedClass}`}>
              {card.metricLabel ?? "Key number"}
            </div>
            <div className="mt-0.5 text-xl font-bold tabular-nums tracking-tight text-[color:var(--ink)] dark:text-white">
              {card.metricValue}
            </div>
          </div>
        ) : null}

        <p className={`mt-3 text-sm leading-relaxed ${mutedClass}`}>{card.summary}</p>

        <button
          type="button"
          onClick={onToggle}
          className="mt-auto pt-3 text-left text-xs font-semibold text-[color:var(--brand-dark)] hover:underline dark:text-amber-300"
        >
          {open ? "Hide notes ↑" : "More detail ↓"}
        </button>
        {open ? (
          <ul className={`mt-2 space-y-1.5 border-t border-[color:var(--line)] pt-2 text-xs dark:border-slate-800 ${mutedClass}`}>
            {(card.limitations.length > 0
              ? card.limitations
              : ["Based on completed bills and live kitchen / stock data for this branch."]
            ).map((line) => (
              <li key={line} className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

function LoadingSkeleton(): JSX.Element {
  return (
    <div className="mt-4 space-y-4" aria-busy aria-label="Loading AI analytics">
      <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        ))}
      </div>
    </div>
  );
}

function HealthScore(props: { cards: RestaurantAiInsightCard[] }): JSX.Element {
  const score = useMemo(() => {
    if (props.cards.length === 0) return { pct: 0, label: "No data", tone: mutedClass };
    let pts = 0;
    let max = 0;
    for (const c of props.cards) {
      max += 2;
      if (c.severity === "positive") pts += 2;
      else if (c.severity === "info") pts += 1.5;
      else if (c.severity === "warning") pts += 0.75;
      else pts += 0;
    }
    const pct = Math.round((pts / max) * 100);
    if (pct >= 75) return { pct, label: "Healthy", tone: "text-emerald-700 dark:text-emerald-300" };
    if (pct >= 50) return { pct, label: "Mixed", tone: "text-amber-800 dark:text-amber-300" };
    return { pct, label: "Needs attention", tone: "text-red-700 dark:text-red-300" };
  }, [props.cards]);

  return (
    <div className="rounded-2xl border border-[color:var(--line)] bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
      <div className={`text-[10px] font-semibold uppercase tracking-wide ${mutedClass}`}>
        Branch health
      </div>
      <div className="mt-1 flex items-end gap-2">
        <span className={`text-3xl font-bold tabular-nums ${score.tone}`}>{score.pct}</span>
        <span className={`mb-1 text-sm font-semibold ${score.tone}`}>{score.label}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${
            score.pct >= 75 ? "bg-emerald-500" : score.pct >= 50 ? "bg-amber-500" : "bg-red-500"
          }`}
          style={{ width: `${score.pct}%` }}
        />
      </div>
      <p className={`mt-2 text-[11px] ${mutedClass}`}>
        Simple score from sales, stock, kitchen, and profit signals in this date range.
      </p>
    </div>
  );
}

function AnalyticsBody({ insights }: { insights: RestaurantAiInsights }): JSX.Element {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const order: RestaurantAiInsightCard["category"][] = [
      "sales",
      "profit",
      "inventory",
      "operations",
      "forecast",
      "customers",
    ];
    return order
      .map((cat) => ({
        cat,
        cards: insights.cards.filter((c) => c.category === cat),
      }))
      .filter((g) => g.cards.length > 0);
  }, [insights.cards]);

  const alertCount = insights.cards.filter(
    (c) => c.severity === "warning" || c.severity === "critical",
  ).length;

  return (
    <div className="mt-4 space-y-5">
      {/* Snapshot row */}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.6fr)]">
        <div className="rounded-2xl border border-[color:var(--line)] bg-gradient-to-br from-[color:var(--brand)]/10 via-white to-white p-4 dark:border-slate-800 dark:from-[color:var(--brand)]/15 dark:via-slate-900 dark:to-slate-950">
          <div className={`text-[10px] font-semibold uppercase tracking-wide ${mutedClass}`}>
            Plain-language summary
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--ink)] dark:text-slate-100">
            {insights.overview}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium text-[color:var(--ink)] shadow-sm dark:bg-slate-800 dark:text-slate-200">
              {insights.cards.length} insights
            </span>
            <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium text-[color:var(--ink)] shadow-sm dark:bg-slate-800 dark:text-slate-200">
              {alertCount === 0 ? "No alerts" : `${alertCount} to watch`}
            </span>
            <span className="rounded-lg bg-white/80 px-2.5 py-1 font-medium text-[color:var(--ink)] shadow-sm dark:bg-slate-800 dark:text-slate-200">
              {formatRange(insights.from, insights.to)}
            </span>
          </div>
        </div>
        <HealthScore cards={insights.cards} />
      </div>

      {/* What data AI used */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ink)] dark:text-slate-300">
          What AI checked
        </h3>
        <p className={`mt-1 text-[11px] ${mutedClass}`}>
          Green = data available for this branch. Grey = not connected or not in your access.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <DataPill ok={insights.dataAvailability.sales} label="Sales" missingHint="No completed bills in range" />
          <DataPill
            ok={insights.dataAvailability.inventory}
            label="Stock"
            missingHint="Inventory permission or data missing"
          />
          <DataPill ok={insights.dataAvailability.kitchen} label="Kitchen" />
          <DataPill
            ok={insights.dataAvailability.accounting}
            label="Profit"
            missingHint="Accounting access required"
          />
          <DataPill ok={false} label="CRM" missingHint="CRM not connected in this ERP" />
        </div>
      </div>

      {/* Insight cards by category */}
      {grouped.map((group) => (
        <div key={group.cat}>
          <div className="mb-2 flex items-baseline gap-2">
            <h3 className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">
              {CATEGORY_META[group.cat].emoji} {CATEGORY_META[group.cat].label}
            </h3>
            <span className={`text-[11px] ${mutedClass}`}>{CATEGORY_META[group.cat].hint}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.cards.map((card) => (
              <InsightCard
                key={card.id}
                card={card}
                open={expandedId === card.id}
                onToggle={() => setExpandedId(expandedId === card.id ? null : card.id)}
              />
            ))}
          </div>
        </div>
      ))}

      {/* Next actions */}
      <div className="rounded-2xl border border-[color:var(--line)] bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <h3 className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">
          Do this next
        </h3>
        <p className={`mt-1 text-[11px] ${mutedClass}`}>
          Simple actions suggested from the numbers above — not automatic changes.
        </p>
        {insights.recommendations.length > 0 ? (
          <ol className="mt-3 space-y-2">
            {insights.recommendations.map((r, i) => (
              <li
                key={r}
                className="flex gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--brand)]/5 px-3 py-2.5 dark:border-slate-800 dark:bg-white/5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand)] text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                <span className="text-sm text-[color:var(--ink)] dark:text-slate-100">{r}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={`mt-3 text-sm ${mutedClass}`}>
            Nothing urgent right now. Keep selling — AI will flag stock, kitchen delays, or sales drops
            when they appear.
          </p>
        )}
      </div>

      {/* Quick asks */}
      <div>
        <h3 className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">Ask AI</h3>
        <p className={`mt-1 text-[11px] ${mutedClass}`}>
          Open the assistant with a ready question about this branch.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_ASKS.map((a) => (
            <Link
              key={a.label}
              to={`/pops/assistant?q=${encodeURIComponent(a.q)}`}
              className="rounded-full border border-[color:var(--line)] bg-white px-3 py-1.5 text-xs font-medium text-[color:var(--ink)] shadow-sm transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-dark)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {a.label}
            </Link>
          ))}
          <Link
            to="/pops/assistant"
            className="rounded-full bg-[color:var(--brand)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            Open AI Assistant →
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard AI Analytics — plain-language health, insight cards, next actions, and quick asks.
 */
export function AiInsightsPanel(props: Props): JSX.Element {
  const statusQuery = useQuery({
    queryKey: ["restaurant-ai-status"],
    queryFn: fetchRestaurantAiStatus,
    staleTime: 60_000,
  });

  const insightsQuery = useQuery({
    queryKey: ["restaurant-ai-insights", props.branchCode, props.from, props.to],
    queryFn: () =>
      fetchRestaurantAiInsights({
        branchCode: props.branchCode,
        from: props.from,
        to: props.to,
      }),
    enabled: Boolean(props.branchCode),
    staleTime: 30_000,
  });

  const insights = insightsQuery.data;
  const openaiConfigured = statusQuery.data?.openaiConfigured ?? insights?.openaiConfigured;
  const errorMsg =
    (insightsQuery.error instanceof Error && insightsQuery.error.message) ||
    (statusQuery.error instanceof Error && statusQuery.error.message) ||
    null;

  return (
    <section className="mt-8">
      <div className="overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[var(--card,#fff)] shadow-card dark:border-slate-800 dark:bg-slate-950/40">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line)] bg-gradient-to-r from-[color:var(--brand)]/12 via-transparent to-transparent px-4 py-4 dark:border-slate-800 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[color:var(--brand)]/15 text-[color:var(--brand)]">
                <IconSparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[color:var(--ink)] dark:text-white">
                  AI Analytics
                </h2>
                <p className={`text-xs ${mutedClass}`}>
                  Easy read of sales, stock, kitchen & profit · {formatRange(props.from, props.to)}
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {openaiConfigured === false ? (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                Chat LLM off · cards still live
              </span>
            ) : statusQuery.data?.provider ? (
              <span className={`rounded-full bg-black/[0.04] px-2.5 py-1 text-[10px] font-medium dark:bg-white/5 ${mutedClass}`}>
                Powered by {statusQuery.data.provider}
              </span>
            ) : null}
            <button
              type="button"
              className="rounded-lg border border-[color:var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[color:var(--ink)] hover:bg-[color:var(--brand)]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              onClick={() => void insightsQuery.refetch()}
              disabled={insightsQuery.isFetching}
            >
              {insightsQuery.isFetching ? "Refreshing…" : "Refresh"}
            </button>
            <Link
              to="/pops/assistant"
              className="rounded-lg bg-[color:var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
            >
              Ask AI
            </Link>
          </div>
        </header>

        <div className="px-4 py-4 sm:px-5 sm:pb-5">
          {errorMsg ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              Could not load AI analytics: {errorMsg}
            </div>
          ) : null}

          {insightsQuery.isLoading && !insights ? <LoadingSkeleton /> : null}

          {insights ? <AnalyticsBody insights={insights} /> : null}

          {!insightsQuery.isLoading && !insights && !errorMsg ? (
            <p className={`py-8 text-center text-sm ${mutedClass}`}>
              No AI analytics yet for this branch and date range.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
