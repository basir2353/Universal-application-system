import { Button } from "@platform/ui";
import {
  INGREDIENT_UNITS,
  type IngredientUnit,
  type MenuCategory,
  type MenuItem,
  type ScannedIngredientLine,
  type ScannedMenuItem,
} from "@platform/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createMenuCategory,
  createMenuItem,
  scanMenuImage,
  suggestScanIngredients,
} from "../api/menu";
import {
  createIngredient,
  createRecipe,
  fetchBranchInventory,
} from "../api/inventory";
import { modalBackdropRaisedClass, mutedClass } from "../lib/themeClasses";

type Step = "capture" | "review" | "saving" | "ingredients" | "done";

type DraftItem = ScannedMenuItem & {
  id: string;
  selected: boolean;
  priceText: string;
};

type CreatedItem = {
  menuItem: MenuItem;
  name: string;
  categoryName: string;
};

type IngredientDraft = {
  key: string;
  name: string;
  qty: string;
  unit: IngredientUnit;
  ingredientId?: string;
};

type Props = {
  branchCode: string;
  existingCategories: MenuCategory[];
  onClose: () => void;
  onFinished: () => void;
};

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function MenuScanWizard({
  branchCode,
  existingCategories,
  onClose,
  onFinished,
}: Props): JSX.Element {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("capture");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [created, setCreated] = useState<CreatedItem[]>([]);
  const [createdIndex, setCreatedIndex] = useState(0);
  const [ingLines, setIngLines] = useState<IngredientDraft[]>([]);
  const [saveProgress, setSaveProgress] = useState("");
  const [skipIngredients, setSkipIngredients] = useState(false);

  const inventoryQuery = useQuery({
    queryKey: ["inventory", branchCode],
    queryFn: () => fetchBranchInventory(branchCode),
    staleTime: 30_000,
  });

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selectedCount = useMemo(() => drafts.filter((d) => d.selected).length, [drafts]);
  const currentCreated = created[createdIndex] ?? null;

  function setPhoto(next: File | null): void {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(next ? URL.createObjectURL(next) : null);
    setError(null);
  }

  const scanMutation = useMutation({
    mutationFn: (f: File) => scanMenuImage(f),
    onSuccess: (res) => {
      setDrafts(
        res.items.map((item) => ({
          ...item,
          id: newId(),
          selected: true,
          priceText: item.price == null ? "" : String(item.price),
        })),
      );
      setStep("review");
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const suggestMutation = useMutation({
    mutationFn: (name: string) => suggestScanIngredients(name),
    onSuccess: (res) => {
      setIngLines(
        res.lines.map((line) => ({
          key: newId(),
          name: line.name,
          qty: String(line.qty),
          unit: line.unit,
        })),
      );
    },
    onError: (err: Error) => setError(err.message),
  });

  async function saveSelectedItems(): Promise<void> {
    const selected = drafts.filter((d) => d.selected && d.name.trim());
    if (selected.length === 0) {
      setError("Select at least one item.");
      return;
    }
    setStep("saving");
    setError(null);
    const categoryMap = new Map(existingCategories.map((c) => [c.name.trim().toLowerCase(), c]));
    const made: CreatedItem[] = [];

    try {
      for (let i = 0; i < selected.length; i++) {
        const row = selected[i]!;
        setSaveProgress(`Saving ${i + 1}/${selected.length}: ${row.name}`);
        const catKey = row.categoryName.trim().toLowerCase() || "general";
        let category = categoryMap.get(catKey);
        if (!category) {
          category = await createMenuCategory({
            branchCode,
            name: row.categoryName.trim() || "General",
            sortOrder: categoryMap.size,
          });
          categoryMap.set(catKey, category);
        }
        const price = Math.max(0, Math.round(Number(row.priceText) || 0));
        if (price <= 0) {
          throw new Error(`Set a price for “${row.name}” (PKR).`);
        }
        const item = await createMenuItem({
          branchCode,
          categoryId: category.id,
          name: row.name.trim(),
          secondaryName: row.secondaryName?.trim() || null,
          price,
          variants: [{ label: "Standard", price }],
          sortOrder: i,
          simplePrice: true,
        });
        made.push({
          menuItem: item,
          name: row.name.trim(),
          categoryName: category.name,
        });
      }
      setCreated(made);
      setCreatedIndex(0);
      if (skipIngredients || made.length === 0) {
        setStep("done");
        onFinished();
        return;
      }
      setStep("ingredients");
      setIngLines([]);
      void suggestMutation.mutateAsync(made[0]!.name).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setStep("review");
    }
  }

  async function saveCurrentIngredients(): Promise<void> {
    if (!currentCreated) return;
    const lines = ingLines
      .map((l) => ({
        name: l.name.trim(),
        qty: Math.max(1, Math.round(Number(l.qty) || 1)),
        unit: l.unit,
        ingredientId: l.ingredientId,
      }))
      .filter((l) => l.name);

    if (lines.length === 0) {
      goNextIngredient();
      return;
    }

    setError(null);
    try {
      setSaveProgress(`Saving recipe for ${currentCreated.name}…`);
      const existing = inventoryQuery.data?.ingredients ?? [];
      const recipeLines: { ingredientId: string; qty: number; unit: string }[] = [];

      for (const line of lines) {
        let ingredientId = line.ingredientId;
        if (!ingredientId) {
          const match = existing.find(
            (ing) => ing.name.trim().toLowerCase() === line.name.toLowerCase(),
          );
          if (match) {
            ingredientId = match.id;
          } else {
            const sku = `SCN-${Date.now().toString(36).slice(-4)}-${Math.random()
              .toString(36)
              .slice(2, 5)}`.toUpperCase();
            const createdIng = await createIngredient({
              branchCode,
              sku,
              name: line.name,
              unit: line.unit,
              currentStock: 0,
              minStock: 0,
              reorderLevel: 0,
              maxStock: 0,
              unitCost: 0,
            });
            ingredientId = createdIng.id;
            existing.push(createdIng);
          }
        }
        recipeLines.push({ ingredientId, qty: line.qty, unit: line.unit });
      }

      await createRecipe({
        branchCode,
        name: `${currentCreated.name} recipe`,
        menuItemId: currentCreated.menuItem.id,
        lines: recipeLines,
        active: true,
      });
      goNextIngredient();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save ingredients");
    }
  }

  function goNextIngredient(): void {
    const next = createdIndex + 1;
    if (next >= created.length) {
      setStep("done");
      onFinished();
      return;
    }
    setCreatedIndex(next);
    setIngLines([]);
    setError(null);
    void suggestMutation.mutateAsync(created[next]!.name).catch(() => undefined);
  }

  function addBlankIngredient(): void {
    setIngLines((prev) => [
      ...prev,
      { key: newId(), name: "", qty: "1", unit: "Piece" as IngredientUnit },
    ]);
  }

  function applySuggestion(line: ScannedIngredientLine): void {
    setIngLines((prev) => [
      ...prev,
      {
        key: newId(),
        name: line.name,
        qty: String(line.qty),
        unit: line.unit,
      },
    ]);
  }

  return (
    <div className={modalBackdropRaisedClass} role="dialog" aria-modal="true" aria-label="Scan menu">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2 border-b border-[color:var(--line)] px-4 py-3 dark:border-slate-700">
          <div>
            <h2 className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">
              Scan menu photo
            </h2>
            <p className={`text-[11px] ${mutedClass}`}>
              {step === "capture" && "Take or upload a photo of your paper menu"}
              {step === "review" && "Check extracted items, then save"}
              {step === "saving" && "Creating categories & dishes…"}
              {step === "ingredients" &&
                `Ingredients ${createdIndex + 1}/${created.length}: ${currentCreated?.name ?? ""}`}
              {step === "done" && "All set"}
            </p>
          </div>
          <button type="button" className={`text-xs ${mutedClass} hover:underline`} onClick={onClose}>
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          ) : null}

          {step === "capture" ? (
            <div className="space-y-4">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setPhoto(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:var(--line)] bg-[color:var(--surface-muted,#f8fafc)] px-4 py-10 text-sm transition hover:border-[color:var(--brand)] dark:border-slate-700 dark:bg-slate-950/40"
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Menu preview"
                    className="max-h-56 w-full rounded-xl object-contain"
                  />
                ) : (
                  <>
                    <span className="text-2xl" aria-hidden>
                      📷
                    </span>
                    <span className="font-medium text-[color:var(--ink)] dark:text-white">
                      Take photo or choose image
                    </span>
                    <span className={`text-xs ${mutedClass}`}>Phone camera works best · JPEG/PNG</span>
                  </>
                )}
              </button>
              <label className="flex items-center gap-2 text-xs text-[color:var(--ink)] dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={skipIngredients}
                  onChange={(e) => setSkipIngredients(e.target.checked)}
                />
                Skip ingredients after save (add recipes later)
              </label>
            </div>
          ) : null}

          {step === "review" ? (
            <div className="space-y-3">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt=""
                  className="mx-auto max-h-28 rounded-lg object-contain opacity-90"
                />
              ) : null}
              <div className="flex items-center justify-between text-xs">
                <span className={mutedClass}>{selectedCount} selected</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-[color:var(--brand-dark)] hover:underline dark:text-amber-300"
                    onClick={() => setDrafts((d) => d.map((x) => ({ ...x, selected: true })))}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className={`${mutedClass} hover:underline`}
                    onClick={() =>
                      setDrafts((d) => [
                        ...d,
                        {
                          id: newId(),
                          name: "",
                          categoryName: "General",
                          price: null,
                          secondaryName: null,
                          selected: true,
                          priceText: "",
                        },
                      ])
                    }
                  >
                    + Row
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {drafts.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[auto_1fr_7rem_6rem_auto] items-center gap-2 rounded-xl border border-[color:var(--line)] p-2 dark:border-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) =>
                        setDrafts((all) =>
                          all.map((x) =>
                            x.id === row.id ? { ...x, selected: e.target.checked } : x,
                          ),
                        )
                      }
                    />
                    <input
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                      value={row.name}
                      placeholder="Item name"
                      onChange={(e) =>
                        setDrafts((all) =>
                          all.map((x) => (x.id === row.id ? { ...x, name: e.target.value } : x)),
                        )
                      }
                    />
                    <input
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                      value={row.categoryName}
                      placeholder="Category"
                      onChange={(e) =>
                        setDrafts((all) =>
                          all.map((x) =>
                            x.id === row.id ? { ...x, categoryName: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <input
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1 text-xs tabular-nums dark:border-slate-700"
                      value={row.priceText}
                      placeholder="PKR"
                      inputMode="numeric"
                      onChange={(e) =>
                        setDrafts((all) =>
                          all.map((x) =>
                            x.id === row.id ? { ...x, priceText: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="text-[11px] text-red-500"
                      onClick={() => setDrafts((all) => all.filter((x) => x.id !== row.id))}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {step === "saving" ? (
            <p className={`py-10 text-center text-sm ${mutedClass}`}>{saveProgress || "Saving…"}</p>
          ) : null}

          {step === "ingredients" && currentCreated ? (
            <div className="space-y-3">
              <p className="text-sm text-[color:var(--ink)] dark:text-slate-100">
                Add ingredients for <strong>{currentCreated.name}</strong> (one dish at a time).
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="text-xs"
                  disabled={suggestMutation.isPending}
                  onClick={() => void suggestMutation.mutateAsync(currentCreated.name)}
                >
                  {suggestMutation.isPending ? "Suggesting…" : "Suggest from AI"}
                </Button>
                <Button type="button" variant="ghost" className="text-xs" onClick={addBlankIngredient}>
                  + Ingredient
                </Button>
              </div>
              <div className="space-y-2">
                {ingLines.map((line) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-[1fr_4.5rem_6rem_auto] gap-2"
                  >
                    <input
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                      list={`scan-ing-${currentCreated.menuItem.id}`}
                      value={line.name}
                      placeholder="Ingredient name"
                      onChange={(e) => {
                        const name = e.target.value;
                        const match = (inventoryQuery.data?.ingredients ?? []).find(
                          (ing) => ing.name.toLowerCase() === name.trim().toLowerCase(),
                        );
                        setIngLines((all) =>
                          all.map((x) =>
                            x.key === line.key
                              ? {
                                  ...x,
                                  name,
                                  ingredientId: match?.id,
                                  unit: match?.unit ?? x.unit,
                                }
                              : x,
                          ),
                        );
                      }}
                    />
                    <input
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1.5 text-xs tabular-nums dark:border-slate-700"
                      value={line.qty}
                      inputMode="numeric"
                      onChange={(e) =>
                        setIngLines((all) =>
                          all.map((x) => (x.key === line.key ? { ...x, qty: e.target.value } : x)),
                        )
                      }
                    />
                    <select
                      className="rounded-lg border border-[color:var(--line)] bg-transparent px-1 py-1.5 text-xs dark:border-slate-700"
                      value={line.unit}
                      onChange={(e) =>
                        setIngLines((all) =>
                          all.map((x) =>
                            x.key === line.key
                              ? { ...x, unit: e.target.value as IngredientUnit }
                              : x,
                          ),
                        )
                      }
                    >
                      {INGREDIENT_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="text-[11px] text-red-500"
                      onClick={() => setIngLines((all) => all.filter((x) => x.key !== line.key))}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <datalist id={`scan-ing-${currentCreated.menuItem.id}`}>
                  {(inventoryQuery.data?.ingredients ?? []).map((ing) => (
                    <option key={ing.id} value={ing.name} />
                  ))}
                </datalist>
              </div>
              {suggestMutation.data?.lines?.length && ingLines.length === 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {suggestMutation.data.lines.map((line, i) => (
                    <button
                      key={`${line.name}-${i}`}
                      type="button"
                      className="rounded-full border border-[color:var(--line)] px-2.5 py-1 text-[11px] hover:border-[color:var(--brand)] dark:border-slate-700"
                      onClick={() => applySuggestion(line)}
                    >
                      {line.name} · {line.qty} {line.unit}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {step === "done" ? (
            <div className="space-y-2 py-6 text-center">
              <p className="text-sm font-semibold text-[color:var(--ink)] dark:text-white">
                Menu updated
              </p>
              <p className={`text-xs ${mutedClass}`}>
                {created.length} item{created.length === 1 ? "" : "s"} saved
                {skipIngredients ? "." : " with ingredient pass completed."}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--line)] px-4 py-3 dark:border-slate-700">
          {step === "capture" ? (
            <>
              <Button type="button" variant="ghost" className="text-xs" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                className="text-xs"
                disabled={!file || scanMutation.isPending}
                onClick={() => file && scanMutation.mutate(file)}
              >
                {scanMutation.isPending ? "Reading photo…" : "Extract items"}
              </Button>
            </>
          ) : null}
          {step === "review" ? (
            <>
              <Button
                type="button"
                variant="ghost"
                className="text-xs"
                onClick={() => {
                  setStep("capture");
                  setError(null);
                }}
              >
                Back
              </Button>
              <Button
                type="button"
                className="text-xs"
                disabled={selectedCount === 0}
                onClick={() => void saveSelectedItems()}
              >
                Save {selectedCount} item{selectedCount === 1 ? "" : "s"}
              </Button>
            </>
          ) : null}
          {step === "ingredients" ? (
            <>
              <Button type="button" variant="ghost" className="text-xs" onClick={goNextIngredient}>
                Skip dish
              </Button>
              <Button type="button" className="text-xs" onClick={() => void saveCurrentIngredients()}>
                Save & next
              </Button>
            </>
          ) : null}
          {step === "done" ? (
            <Button type="button" className="text-xs" onClick={onClose}>
              Done
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
