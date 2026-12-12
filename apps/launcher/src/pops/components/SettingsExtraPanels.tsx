import { Button } from "@platform/ui";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePopsStore } from "../../stores/popsStore";
import {
  DEFAULT_DELIVERY_SETTINGS,
  loadDeliverySettings,
  normalizeDeliverySettings,
  saveDeliverySettings,
  type DeliverySettings,
} from "../lib/deliverySettings";
import {
  DEFAULT_STOCK_ALERT_SETTINGS,
  loadStockAlertSettings,
  saveStockAlertSettings,
  type StockAlertSettings,
} from "../lib/stockAlertSettings";
import {
  DEFAULT_HAPPY_HOUR_SETTINGS,
  createHappyHourSlotId,
  formatHappyHourSlots,
  loadHappyHourSettings,
  normalizeHappyHourSettings,
  saveHappyHourSettings,
  type HappyHourSettings,
} from "../lib/happyHourSettings";
import { isHappyHourActive } from "../lib/posHappyHour";
import { fieldInputClass } from "../lib/themeClasses";

function PanelShell(props: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <div className="max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{props.title}</h3>
        <p className="mt-1 text-xs text-slate-500">{props.subtitle}</p>
      </div>
      {props.children}
    </div>
  );
}

export function DeliveryChargesSettingsPanel(props: {
  onNotice?: (m: string) => void;
}): JSX.Element {
  const branch = usePopsStore((s) => s.branch);
  const [draft, setDraft] = useState<DeliverySettings>(DEFAULT_DELIVERY_SETTINGS);

  useEffect(() => {
    setDraft(loadDeliverySettings(branch?.code));
  }, [branch?.code]);

  if (!branch?.code) {
    return <p className="text-sm text-slate-500">Select a branch to edit delivery charges.</p>;
  }

  return (
    <PanelShell
      title="Delivery charges"
      subtitle={`Default charge added when creating delivery orders on POS. Also available under Delivery → Charges.`}
    >
      <label className="block text-xs text-slate-500">
        Default charge (PKR)
        <input
          type="number"
          min={0}
          max={50000}
          className={`mt-1.5 w-full ${fieldInputClass}`}
          value={draft.defaultChargePkr}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              defaultChargePkr: Math.max(0, Number(e.target.value) || 0),
            }))
          }
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="text-xs"
          onClick={() => {
            const next = normalizeDeliverySettings(draft);
            saveDeliverySettings(branch.code, next);
            setDraft(next);
            props.onNotice?.(`Delivery charge saved: Rs ${next.defaultChargePkr.toLocaleString()}.`);
          }}
        >
          Save delivery charge
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="text-xs"
          onClick={() => setDraft(DEFAULT_DELIVERY_SETTINGS)}
        >
          Reset default
        </Button>
        <Link to="/pops/delivery" className="self-center text-xs font-medium text-amber-700 hover:underline dark:text-amber-300">
          Open Delivery →
        </Link>
      </div>
    </PanelShell>
  );
}

export function StockAlertsSettingsPanel(props: {
  onNotice?: (m: string) => void;
}): JSX.Element {
  const branch = usePopsStore((s) => s.branch);
  const [draft, setDraft] = useState<StockAlertSettings>(DEFAULT_STOCK_ALERT_SETTINGS);

  useEffect(() => {
    setDraft(loadStockAlertSettings(branch?.code));
  }, [branch?.code]);

  if (!branch?.code) {
    return <p className="text-sm text-slate-500">Select a branch to edit stock alerts.</p>;
  }

  function save(next: StockAlertSettings): void {
    saveStockAlertSettings(branch!.code, next);
    setDraft(next);
    props.onNotice?.("Stock alert settings saved.");
  }

  return (
    <PanelShell
      title="Stock alerts"
      subtitle="Automatic low-stock notifications. Reorder levels are set per ingredient under Inventory."
    >
      <label className="flex items-center gap-2 text-xs text-slate-400">
        <input
          type="checkbox"
          className="accent-amber-500"
          checked={draft.autoNotifyEnabled}
          onChange={(e) => save({ ...draft, autoNotifyEnabled: e.target.checked })}
        />
        Enable automatic stock notifications
      </label>
      <label className="block text-xs text-slate-500">
        Extra buffer (units above reorder level)
        <input
          type="number"
          min={0}
          max={10000}
          className={`mt-1.5 w-40 ${fieldInputClass}`}
          value={draft.notifyBufferQty}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              notifyBufferQty: Math.max(0, Number(e.target.value) || 0),
            }))
          }
        />
        <span className="mt-1 block text-[10px] text-slate-500">
          0 = alert at reorder level. Example: reorder 10 + buffer 2 → alert at ≤ 12.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="text-xs" onClick={() => save(draft)}>
          Save stock alerts
        </Button>
        <Link
          to="/pops/inventory"
          className="self-center text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
        >
          Open Inventory →
        </Link>
      </div>
    </PanelShell>
  );
}

export function HappyHourSettingsPanel(props: {
  onNotice?: (m: string) => void;
}): JSX.Element {
  const branch = usePopsStore((s) => s.branch);
  const [draft, setDraft] = useState<HappyHourSettings>(DEFAULT_HAPPY_HOUR_SETTINGS);

  useEffect(() => {
    setDraft(loadHappyHourSettings(branch?.code));
  }, [branch?.code]);

  if (!branch?.code) {
    return <p className="text-sm text-slate-500">Select a branch to edit happy hour.</p>;
  }

  return (
    <PanelShell
      title="Happy hour"
      subtitle={
        draft.enabled && isHappyHourActive(draft)
          ? `Active now · ${formatHappyHourSlots(draft)}`
          : draft.enabled
            ? `Scheduled · ${formatHappyHourSlots(draft)}`
            : "Off — enable to discount menu prices during set hours."
      }
    >
      <label className="flex items-center gap-2 text-xs text-slate-400">
        <input
          type="checkbox"
          className="accent-amber-500"
          checked={draft.enabled}
          onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
        />
        Enable happy hour promotions
      </label>

      <div className="space-y-3">
        {draft.slots.map((slot, index) => (
          <div
            key={slot.id}
            className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Slot {index + 1}
              </span>
              {draft.slots.length > 1 ? (
                <button
                  type="button"
                  className="text-[10px] text-red-500"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      slots: prev.slots.filter((s) => s.id !== slot.id),
                    }))
                  }
                >
                  Remove
                </button>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="block text-[11px] text-slate-500">
                Start hour (0–23)
                <input
                  type="number"
                  min={0}
                  max={23}
                  className={`mt-1 w-full ${fieldInputClass}`}
                  value={slot.startHour}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      slots: prev.slots.map((s) =>
                        s.id === slot.id
                          ? { ...s, startHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) }
                          : s,
                      ),
                    }))
                  }
                />
              </label>
              <label className="block text-[11px] text-slate-500">
                End hour (0–23)
                <input
                  type="number"
                  min={0}
                  max={23}
                  className={`mt-1 w-full ${fieldInputClass}`}
                  value={slot.endHour}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      slots: prev.slots.map((s) =>
                        s.id === slot.id
                          ? { ...s, endHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) }
                          : s,
                      ),
                    }))
                  }
                />
              </label>
              <label className="block text-[11px] text-slate-500">
                % off
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={`mt-1 w-full ${fieldInputClass}`}
                  value={slot.percentOff}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      slots: prev.slots.map((s) =>
                        s.id === slot.id
                          ? { ...s, percentOff: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }
                          : s,
                      ),
                    }))
                  }
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          className="text-xs"
          onClick={() =>
            setDraft((prev) => ({
              ...prev,
              slots: [
                ...prev.slots,
                {
                  id: createHappyHourSlotId(),
                  startHour: 17,
                  endHour: 19,
                  percentOff: 10,
                  bonusMenuItemId: null,
                  bonusVariantId: null,
                },
              ],
            }))
          }
        >
          + Add slot
        </Button>
        <Button
          type="button"
          className="text-xs"
          onClick={() => {
            const next = normalizeHappyHourSettings(draft);
            saveHappyHourSettings(branch.code, next);
            setDraft(next);
            props.onNotice?.("Happy hour settings saved.");
          }}
        >
          Save happy hour
        </Button>
        <Link
          to="/pops/menu"
          className="self-center text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
        >
          Pick gift items on Menu →
        </Link>
      </div>
    </PanelShell>
  );
}
