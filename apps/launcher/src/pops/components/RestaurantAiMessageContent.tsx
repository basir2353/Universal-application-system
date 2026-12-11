import type { ReactNode } from "react";

type TextBlock = { type: "text"; text: string };
type TableBlock = { type: "table"; headers: string[]; rows: string[][] };
type Block = TextBlock | TableBlock;

function splitCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isSeparatorRow(line: string): boolean {
  const cells = splitCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.replace(/\s/g, "")));
}

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.includes("|") && (t.startsWith("|") || /\|/.test(t));
}

/** Split assistant markdown into text + table blocks (no raw pipe/dash lines). */
export function parseAiContentBlocks(content: string): Block[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let textBuf: string[] = [];

  const flushText = () => {
    const text = textBuf.join("\n").trim();
    if (text) blocks.push({ type: "text", text });
    textBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (
      isTableRow(line) &&
      i + 1 < lines.length &&
      isSeparatorRow(lines[i + 1] ?? "")
    ) {
      flushText();
      const headers = splitCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i] ?? "") && !isSeparatorRow(lines[i] ?? "")) {
        rows.push(splitCells(lines[i] ?? ""));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }
    textBuf.push(line);
    i += 1;
  }
  flushText();
  return blocks;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  // Support **bold**, *italic*, and `code` inside table cells and text.
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const bold = match[2];
    const italic = match[3];
    const code = match[4];
    if (bold) {
      parts.push(
        <strong key={`b-${key++}`} className="font-semibold">
          {bold}
        </strong>,
      );
    } else if (italic) {
      parts.push(
        <em key={`i-${key++}`} className="italic">
          {italic}
        </em>,
      );
    } else if (code) {
      parts.push(
        <code key={`c-${key++}`} className="rounded bg-black/5 px-0.5 font-mono text-[0.92em] dark:bg-white/10">
          {code}
        </code>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length > 0 ? parts : [text];
}

function renderTextBlock(text: string): ReactNode {
  const paragraphs = text.split(/\n{2,}/);
  return paragraphs.map((para, pi) => {
    const lines = para.split("\n");
    return (
      <div key={`p-${pi}`} className={pi > 0 ? "mt-2" : undefined}>
        {lines.map((line, li) => {
          const bullet = line.match(/^[-*•]\s+(.*)$/);
          const numbered = line.match(/^\d+[.)]\s+(.*)$/);
          const heading = line.match(/^#{1,3}\s+(.*)$/);
          if (heading) {
            return (
              <div key={li} className="mb-1 font-semibold">
                {renderInline(heading[1] ?? "")}
              </div>
            );
          }
          if (bullet || numbered) {
            return (
              <div key={li} className="flex gap-2 pl-0.5">
                <span className="shrink-0 text-[color:var(--muted)]">{bullet ? "•" : `${li + 1}.`}</span>
                <span>{renderInline((bullet?.[1] ?? numbered?.[1] ?? "").trim())}</span>
              </div>
            );
          }
          return (
            <div key={li} className={li > 0 ? "mt-0.5" : undefined}>
              {renderInline(line)}
            </div>
          );
        })}
      </div>
    );
  });
}

export function RestaurantAiMessageContent({ content }: { content: string }): JSX.Element {
  const blocks = parseAiContentBlocks(content);
  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed sm:text-sm">
      {blocks.map((block, idx) => {
        if (block.type === "text") {
          return <div key={idx}>{renderTextBlock(block.text)}</div>;
        }
        return (
          <div
            key={idx}
            className="overflow-x-auto rounded-xl bg-black/[0.03] dark:bg-white/[0.04]"
          >
            <table className="min-w-full border-collapse text-left text-[11px] sm:text-xs">
              <thead>
                <tr>
                  {block.headers.map((h, hi) => (
                    <th
                      key={hi}
                      className="px-2.5 py-2 font-semibold text-[color:var(--muted)]"
                    >
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri} className="border-t border-[color:var(--line)]/70 dark:border-slate-700/60">
                    {block.headers.map((_, ci) => (
                      <td
                        key={ci}
                        className="px-2.5 py-1.5 tabular-nums text-[color:var(--ink)] dark:text-slate-100"
                      >
                        {renderInline(row[ci] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

/** Plain text suitable for TTS (no markdown table pipes). */
export function contentForSpeech(content: string): string {
  return parseAiContentBlocks(content)
    .map((b) => {
      if (b.type === "text") {
        return stripInlineMarkdown(b.text).replace(/^#{1,3}\s+/gm, "");
      }
      const headerLine = b.headers.map(stripInlineMarkdown).join(", ");
      const rowLines = b.rows.map((r) =>
        b.headers
          .map((h, i) => `${stripInlineMarkdown(h)}: ${stripInlineMarkdown(r[i] ?? "")}`)
          .join("; "),
      );
      return `${headerLine}. ${rowLines.join(". ")}`;
    })
    .join("\n\n")
    .trim();
}
