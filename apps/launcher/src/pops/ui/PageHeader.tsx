import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
}): JSX.Element {
  return (
    <div
      className="erp-page-header flex min-w-0 flex-col border-b border-[color:var(--line)] dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between"
      style={{
        gap: "var(--erp-heading-gap, 0.75rem)",
        paddingBottom: "var(--erp-heading-gap, 0.75rem)",
        marginBottom: "var(--erp-section-gap, 1.25rem)",
      }}
    >
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight text-[color:var(--ink)] dark:text-white sm:text-xl">
          {title}
        </h1>
        {subtitle ? (
          <p
            className="max-w-2xl text-sm text-[color:var(--muted)] dark:text-slate-400"
            style={{ marginTop: "calc(var(--erp-heading-gap, 0.75rem) * 0.45)" }}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
