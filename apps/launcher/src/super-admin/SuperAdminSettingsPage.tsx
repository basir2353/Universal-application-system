import {
  AI_LLM_PROVIDERS,
  AI_LLM_PROVIDER_META,
  DEFAULT_OPENAI_MODEL,
  LICENCE_PLANS,
  LICENCE_PLAN_META,
  LICENCE_PLAN_META_SETTINGS_KEY,
  OPENAI_API_KEY_CLEAR,
  OPENAI_SETTINGS_KEYS,
  defaultModelForProvider,
  parseAiLlmProvider,
  resolveLicencePlanMeta,
  serializeLicencePlanMeta,
  type AiLlmProvider,
  type LicencePlan,
  type LicencePlanMeta,
} from "@platform/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { fetchPlatformSettings, updatePlatformSettings } from "../lib/platformApi";
import {
  DEFAULT_RECEIPT_POWERED_BY,
  loadReceiptPoweredBy,
  saveReceiptBranding,
} from "../pops/lib/receiptBranding";
import { SuperAdminAuthenticatorCard } from "./SuperAdminAuthenticatorCard";
import {
  saBtnGhostClass,
  saBtnPrimaryClass,
  saCardClass,
  saHeadingClass,
  saInputClass,
  saLabelClass,
  saMutedClass,
  saWarnPanelClass,
} from "./superAdminTheme";

const DEFAULT_KEYS = [
  {
    key: "support_email",
    label: "Support email",
    placeholder: "support@example.com",
    help: "Shown on login screens when maintenance mode is on.",
  },
  {
    key: "maintenance_message",
    label: "Maintenance message",
    placeholder: "Optional banner text shown on all login screens",
    help: "Leave empty to hide the banner. Non-empty text is shown globally.",
  },
  {
    key: "default_licence_plan",
    label: "Default licence plan",
    placeholder: "standard",
    help: "Applied when creating a new business if no plan is chosen.",
  },
  {
    key: "session_policy",
    label: "Session policy note",
    placeholder: "e.g. 15m access tokens",
    help: "Internal note for operators (not enforced automatically).",
  },
] as const;

export function SuperAdminSettingsPage(): JSX.Element {
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ["platform", "settings"], queryFn: fetchPlatformSettings });
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [planMeta, setPlanMeta] = useState<Record<LicencePlan, LicencePlanMeta>>(() => ({
    ...LICENCE_PLAN_META,
  }));
  const [poweredBy, setPoweredBy] = useState(DEFAULT_RECEIPT_POWERED_BY);
  const [message, setMessage] = useState<string | null>(null);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [brandingMessage, setBrandingMessage] = useState<string | null>(null);
  const [openaiEnabled, setOpenaiEnabled] = useState(true);
  const [llmProvider, setLlmProvider] = useState<AiLlmProvider>("openai");
  const [openaiModel, setOpenaiModel] = useState(DEFAULT_OPENAI_MODEL);
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [openrouterApiKey, setOpenrouterApiKey] = useState("");
  const [groqApiKey, setGroqApiKey] = useState("");
  const [keyHints, setKeyHints] = useState<Record<AiLlmProvider, string | null>>({
    openai: null,
    openrouter: null,
    groq: null,
  });
  const [keysConfigured, setKeysConfigured] = useState<Record<AiLlmProvider, boolean>>({
    openai: false,
    openrouter: false,
    groq: false,
  });
  const [envFallbacks, setEnvFallbacks] = useState<Record<AiLlmProvider, boolean>>({
    openai: false,
    openrouter: false,
    groq: false,
  });
  const [openaiMessage, setOpenaiMessage] = useState<string | null>(null);

  useEffect(() => {
    setPoweredBy(loadReceiptPoweredBy());
  }, []);

  useEffect(() => {
    if (!settings.data) return;
    const next: Record<string, string> = {};
    for (const row of DEFAULT_KEYS) {
      const value = settings.data.entries[row.key];
      next[row.key] = typeof value === "string" ? value : value != null ? String(value) : "";
    }
    setEntries(next);
    setPlanMeta(resolveLicencePlanMeta(settings.data.entries));
    const e = settings.data.entries;
    const enabledRaw = e[OPENAI_SETTINGS_KEYS.enabled];
    setOpenaiEnabled(
      enabledRaw === undefined || enabledRaw === null
        ? true
        : enabledRaw === true || enabledRaw === "true" || enabledRaw === 1 || enabledRaw === "1",
    );
    const provider = parseAiLlmProvider(e[OPENAI_SETTINGS_KEYS.provider]);
    setLlmProvider(provider);
    setOpenaiModel(
      typeof e[OPENAI_SETTINGS_KEYS.model] === "string" && String(e[OPENAI_SETTINGS_KEYS.model]).trim()
        ? String(e[OPENAI_SETTINGS_KEYS.model]).trim()
        : defaultModelForProvider(provider),
    );
    setKeysConfigured({
      openai: Boolean(e[OPENAI_SETTINGS_KEYS.apiKeyConfigured]),
      openrouter: Boolean(e[OPENAI_SETTINGS_KEYS.openrouterApiKeyConfigured]),
      groq: Boolean(e[OPENAI_SETTINGS_KEYS.groqApiKeyConfigured]),
    });
    setKeyHints({
      openai:
        typeof e[OPENAI_SETTINGS_KEYS.apiKeyHint] === "string"
          ? String(e[OPENAI_SETTINGS_KEYS.apiKeyHint])
          : null,
      openrouter:
        typeof e[OPENAI_SETTINGS_KEYS.openrouterApiKeyHint] === "string"
          ? String(e[OPENAI_SETTINGS_KEYS.openrouterApiKeyHint])
          : null,
      groq:
        typeof e[OPENAI_SETTINGS_KEYS.groqApiKeyHint] === "string"
          ? String(e[OPENAI_SETTINGS_KEYS.groqApiKeyHint])
          : null,
    });
    setEnvFallbacks({
      openai: Boolean(e.openai_env_fallback),
      openrouter: Boolean(e.openrouter_env_fallback),
      groq: Boolean(e.groq_env_fallback),
    });
    setOpenaiApiKey("");
    setOpenrouterApiKey("");
    setGroqApiKey("");
  }, [settings.data]);

  const saveMut = useMutation({
    mutationFn: () => updatePlatformSettings({ entries }),
    onSuccess: async () => {
      setMessage("Global settings saved. Maintenance banner and default plan take effect immediately.");
      await qc.invalidateQueries({ queryKey: ["platform", "settings"] });
      await qc.invalidateQueries({ queryKey: ["platform", "public-info"] });
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : "Save failed"),
  });

  const savePlansMut = useMutation({
    mutationFn: () =>
      updatePlatformSettings({
        entries: {
          [LICENCE_PLAN_META_SETTINGS_KEY]: serializeLicencePlanMeta(planMeta),
        },
      }),
    onSuccess: async () => {
      setPlanMessage("Licence packages saved. New business form will use these labels, days, and prices.");
      await qc.invalidateQueries({ queryKey: ["platform", "settings"] });
    },
    onError: (err) => setPlanMessage(err instanceof Error ? err.message : "Save failed"),
  });

  const saveOpenaiMut = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        [OPENAI_SETTINGS_KEYS.enabled]: openaiEnabled,
        [OPENAI_SETTINGS_KEYS.provider]: llmProvider,
        [OPENAI_SETTINGS_KEYS.model]:
          openaiModel.trim() || defaultModelForProvider(llmProvider),
      };
      if (openaiApiKey.trim()) payload[OPENAI_SETTINGS_KEYS.apiKey] = openaiApiKey.trim();
      if (openrouterApiKey.trim()) {
        payload[OPENAI_SETTINGS_KEYS.openrouterApiKey] = openrouterApiKey.trim();
      }
      if (groqApiKey.trim()) payload[OPENAI_SETTINGS_KEYS.groqApiKey] = groqApiKey.trim();
      return updatePlatformSettings({ entries: payload });
    },
    onSuccess: async () => {
      setOpenaiMessage(
        `LLM settings saved (${AI_LLM_PROVIDER_META[llmProvider].label}). Restaurant AI will use this provider.`,
      );
      setOpenaiApiKey("");
      setOpenrouterApiKey("");
      setGroqApiKey("");
      await qc.invalidateQueries({ queryKey: ["platform", "settings"] });
      await qc.invalidateQueries({ queryKey: ["restaurant-ai-status"] });
    },
    onError: (err) => setOpenaiMessage(err instanceof Error ? err.message : "Save failed"),
  });

  const clearOpenaiKeyMut = useMutation({
    mutationFn: (provider: AiLlmProvider) => {
      const keyField =
        provider === "openrouter"
          ? OPENAI_SETTINGS_KEYS.openrouterApiKey
          : provider === "groq"
            ? OPENAI_SETTINGS_KEYS.groqApiKey
            : OPENAI_SETTINGS_KEYS.apiKey;
      return updatePlatformSettings({
        entries: { [keyField]: OPENAI_API_KEY_CLEAR },
      });
    },
    onSuccess: async (_data, provider) => {
      const meta = AI_LLM_PROVIDER_META[provider];
      setOpenaiMessage(
        `Stored ${meta.label} API key cleared. Env ${meta.keyEnv} will be used if present.`,
      );
      if (provider === "openai") setOpenaiApiKey("");
      if (provider === "openrouter") setOpenrouterApiKey("");
      if (provider === "groq") setGroqApiKey("");
      await qc.invalidateQueries({ queryKey: ["platform", "settings"] });
      await qc.invalidateQueries({ queryKey: ["restaurant-ai-status"] });
    },
    onError: (err) => setOpenaiMessage(err instanceof Error ? err.message : "Clear failed"),
  });

  function onProviderChange(next: AiLlmProvider): void {
    setLlmProvider(next);
    setOpenaiModel(defaultModelForProvider(next));
    setOpenaiMessage(null);
  }

  const modelSuggestions =
    llmProvider === "openrouter"
      ? ["openai/gpt-4o-mini", "openai/gpt-4o", "anthropic/claude-3.5-sonnet", "google/gemini-2.0-flash-001"]
      : llmProvider === "groq"
        ? ["openai/gpt-oss-120b", "llama-3.1-8b-instant", "llama-3.3-70b-versatile", "gemma2-9b-it"]
        : ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"];

  function savePoweredBy(): void {
    const next = saveReceiptBranding({ poweredBy });
    setPoweredBy(next.poweredBy);
    setBrandingMessage("Receipt powered-by line saved. Prints above Thank you on every bill.");
  }

  function updatePlan(plan: LicencePlan, patch: Partial<LicencePlanMeta>): void {
    setPlanMeta((prev) => ({
      ...prev,
      [plan]: {
        ...prev[plan],
        ...patch,
        days: plan === "custom" ? null : patch.days !== undefined ? patch.days : prev[plan].days,
      },
    }));
    setPlanMessage(null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className={saHeadingClass}>Global settings</h2>
        <p className={`mt-1 text-sm ${saMutedClass}`}>
          Platform-wide configuration applied to every installation.
        </p>
      </div>

      <SuperAdminAuthenticatorCard />

      <section className={`${saCardClass} space-y-4`}>
        <div>
          <h3 className={saHeadingClass}>LLM / Restaurant AI</h3>
          <p className={`mt-1 text-xs ${saMutedClass}`}>
            Choose <strong>OpenAI</strong>, <strong>OpenRouter</strong>, or <strong>Groq</strong>, set
            the model, and store API keys. Active provider key → matching env fallback. Raw keys are
            never shown again after save.
          </p>
        </div>
        {settings.isLoading ? (
          <p className={saMutedClass}>Loading…</p>
        ) : (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={openaiEnabled}
                onChange={(e) => {
                  setOpenaiEnabled(e.target.checked);
                  setOpenaiMessage(null);
                }}
              />
              <span className={saLabelClass}>Enable LLM features</span>
            </label>

            <label className="block text-sm">
              <span className={saLabelClass}>Active provider</span>
              <select
                className={saInputClass}
                value={llmProvider}
                onChange={(e) => onProviderChange(parseAiLlmProvider(e.target.value))}
              >
                {AI_LLM_PROVIDERS.map((id) => (
                  <option key={id} value={id}>
                    {AI_LLM_PROVIDER_META[id].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className={saLabelClass}>Model ({AI_LLM_PROVIDER_META[llmProvider].label})</span>
              <input
                className={saInputClass}
                value={openaiModel}
                onChange={(e) => {
                  setOpenaiModel(e.target.value);
                  setOpenaiMessage(null);
                }}
                placeholder={defaultModelForProvider(llmProvider)}
                list="llm-model-suggestions"
              />
              <datalist id="llm-model-suggestions">
                {modelSuggestions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <span className={`mt-1 block text-xs ${saMutedClass}`}>
                Suggested default: {defaultModelForProvider(llmProvider)}. You can type any model id
                the provider supports.
              </span>
            </label>

            {(
              [
                {
                  id: "openai" as const,
                  label: "OpenAI API key",
                  value: openaiApiKey,
                  setValue: setOpenaiApiKey,
                  placeholder: "sk-…",
                },
                {
                  id: "openrouter" as const,
                  label: "OpenRouter API key",
                  value: openrouterApiKey,
                  setValue: setOpenrouterApiKey,
                  placeholder: "sk-or-…",
                },
                {
                  id: "groq" as const,
                  label: "Groq API key",
                  value: groqApiKey,
                  setValue: setGroqApiKey,
                  placeholder: "gsk_…",
                },
              ] as const
            ).map((row) => (
              <label key={row.id} className="block text-sm">
                <span className={saLabelClass}>
                  {row.label}
                  {llmProvider === row.id ? " (active)" : ""}
                </span>
                <input
                  type="password"
                  autoComplete="new-password"
                  className={saInputClass}
                  value={row.value}
                  onChange={(e) => {
                    row.setValue(e.target.value);
                    setOpenaiMessage(null);
                  }}
                  placeholder={
                    keysConfigured[row.id]
                      ? "Leave blank to keep the current key"
                      : row.placeholder
                  }
                />
                <span className={`mt-1 flex flex-wrap items-center gap-2 text-xs ${saMutedClass}`}>
                  <span>
                    {keysConfigured[row.id]
                      ? `Stored: ${keyHints[row.id] ?? "configured"}`
                      : "No Super Admin key stored."}
                    {envFallbacks[row.id]
                      ? ` Env ${AI_LLM_PROVIDER_META[row.id].keyEnv} fallback present.`
                      : ` No ${AI_LLM_PROVIDER_META[row.id].keyEnv} env fallback.`}
                  </span>
                  <button
                    type="button"
                    className="underline-offset-2 hover:underline disabled:opacity-40"
                    disabled={!keysConfigured[row.id] || clearOpenaiKeyMut.isPending}
                    onClick={() => {
                      setOpenaiMessage(null);
                      clearOpenaiKeyMut.mutate(row.id);
                    }}
                  >
                    Clear
                  </button>
                </span>
              </label>
            ))}

            {openaiMessage ? (
              <p
                className={`text-sm ${
                  /fail|error/i.test(openaiMessage)
                    ? "text-red-600 dark:text-red-300"
                    : "text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {openaiMessage}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={saBtnPrimaryClass}
                disabled={saveOpenaiMut.isPending}
                onClick={() => {
                  setOpenaiMessage(null);
                  saveOpenaiMut.mutate();
                }}
              >
                {saveOpenaiMut.isPending ? "Saving…" : "Save LLM settings"}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={`${saWarnPanelClass} space-y-3`}>
        <div>
          <h3 className={saHeadingClass}>Receipt powered-by line</h3>
          <p className={`mt-1 text-xs ${saMutedClass}`}>
            Prints above “Thank you — visit again” on every receipt. Restaurant admins cannot edit this —
            only Super Admin.
          </p>
        </div>
        <label className="block text-sm">
          <span className={saLabelClass}>Text</span>
          <input
            className={saInputClass}
            value={poweredBy}
            onChange={(e) => setPoweredBy(e.target.value)}
            placeholder={DEFAULT_RECEIPT_POWERED_BY}
          />
        </label>
        {brandingMessage ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-300">{brandingMessage}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={saBtnPrimaryClass} onClick={savePoweredBy}>
            Save powered-by
          </button>
          <button
            type="button"
            className={saBtnGhostClass}
            onClick={() => {
              setPoweredBy(DEFAULT_RECEIPT_POWERED_BY);
              saveReceiptBranding({ poweredBy: DEFAULT_RECEIPT_POWERED_BY });
              setBrandingMessage("Reset to default powered-by line.");
            }}
          >
            Reset default
          </button>
        </div>
      </section>

      <section className={`${saCardClass} space-y-4`}>
        <div>
          <h3 className={saHeadingClass}>Licence packages (editable)</h3>
          <p className={`mt-1 text-xs ${saMutedClass}`}>
            Edit what Super Admin sees on “New business” plan cards: name, days, suggested PKR, and
            description. Plan ids stay the same (trial_5, monthly_30, …). Suggested PKR is display-only.
          </p>
        </div>
        {settings.isLoading ? (
          <p className={saMutedClass}>Loading…</p>
        ) : (
          <div className="space-y-4">
            {LICENCE_PLANS.map((plan) => {
              const row = planMeta[plan];
              return (
                <div
                  key={plan}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 dark:border-white/10 dark:bg-white/5"
                >
                  <p className={`mb-2 text-[11px] font-semibold uppercase tracking-wider ${saMutedClass}`}>
                    {plan}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm sm:col-span-2">
                      <span className={saLabelClass}>Label</span>
                      <input
                        className={saInputClass}
                        value={row.label}
                        onChange={(e) => updatePlan(plan, { label: e.target.value })}
                      />
                    </label>
                    <label className="block text-sm">
                      <span className={saLabelClass}>
                        Days {plan === "custom" ? "(fixed: pick on create)" : ""}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={3660}
                        className={saInputClass}
                        disabled={plan === "custom"}
                        value={plan === "custom" ? "" : row.days ?? ""}
                        placeholder={plan === "custom" ? "—" : "30"}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          updatePlan(plan, {
                            days: Number.isFinite(n) && n > 0 ? Math.floor(n) : null,
                          });
                        }}
                      />
                    </label>
                    <label className="block text-sm">
                      <span className={saLabelClass}>Suggested PKR (empty = “Set yourself”)</span>
                      <input
                        type="number"
                        min={0}
                        className={saInputClass}
                        value={row.suggestedPkr ?? ""}
                        placeholder="e.g. 15000"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (raw === "") {
                            updatePlan(plan, { suggestedPkr: null });
                            return;
                          }
                          const n = Number(raw);
                          updatePlan(plan, {
                            suggestedPkr: Number.isFinite(n) && n >= 0 ? Math.floor(n) : null,
                          });
                        }}
                      />
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className={saLabelClass}>Description</span>
                      <textarea
                        className={`${saInputClass} min-h-[4rem]`}
                        value={row.blurb}
                        onChange={(e) => updatePlan(plan, { blurb: e.target.value })}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
            {planMessage ? (
              <p
                className={`text-sm ${
                  /fail|error/i.test(planMessage)
                    ? "text-red-600 dark:text-red-300"
                    : "text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {planMessage}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={saBtnPrimaryClass}
                disabled={savePlansMut.isPending}
                onClick={() => savePlansMut.mutate()}
              >
                {savePlansMut.isPending ? "Saving…" : "Save licence packages"}
              </button>
              <button
                type="button"
                className={saBtnGhostClass}
                onClick={() => {
                  setPlanMeta({ ...LICENCE_PLAN_META });
                  setPlanMessage("Reset to built-in defaults (click Save to persist).");
                }}
              >
                Reset defaults
              </button>
            </div>
          </div>
        )}
      </section>

      {settings.isLoading ? (
        <p className={saMutedClass}>Loading…</p>
      ) : (
        <form
          className={`${saCardClass} space-y-4`}
          onSubmit={(e) => {
            e.preventDefault();
            setMessage(null);
            saveMut.mutate();
          }}
        >
          {DEFAULT_KEYS.map((row) => (
            <label key={row.key} className="block text-sm">
              <span className={saLabelClass}>{row.label}</span>
              {row.key === "default_licence_plan" ? (
                <select
                  className={saInputClass}
                  value={entries[row.key] || "standard"}
                  onChange={(e) => setEntries((prev) => ({ ...prev, [row.key]: e.target.value }))}
                >
                  {LICENCE_PLANS.map((plan) => (
                    <option key={plan} value={plan}>
                      {planMeta[plan].label} ({plan})
                    </option>
                  ))}
                  {entries[row.key] &&
                  !LICENCE_PLANS.includes(entries[row.key] as (typeof LICENCE_PLANS)[number]) ? (
                    <option value={entries[row.key]}>{entries[row.key]}</option>
                  ) : null}
                </select>
              ) : row.key === "maintenance_message" ? (
                <textarea
                  className={`${saInputClass} min-h-[5rem]`}
                  placeholder={row.placeholder}
                  value={entries[row.key] ?? ""}
                  onChange={(e) => setEntries((prev) => ({ ...prev, [row.key]: e.target.value }))}
                />
              ) : (
                <input
                  className={saInputClass}
                  placeholder={row.placeholder}
                  value={entries[row.key] ?? ""}
                  onChange={(e) => setEntries((prev) => ({ ...prev, [row.key]: e.target.value }))}
                />
              )}
              <span className={`mt-1 block text-xs ${saMutedClass}`}>{row.help}</span>
            </label>
          ))}
          {message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{message}</p> : null}
          <button type="submit" className={saBtnPrimaryClass} disabled={saveMut.isPending}>
            {saveMut.isPending ? "Saving…" : "Save settings"}
          </button>
        </form>
      )}
    </div>
  );
}
