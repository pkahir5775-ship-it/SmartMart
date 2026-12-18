import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import {
  getLoyaltySettings,
  updateLoyaltySettings
} from "../../api/loyalty.api";
import { Button } from "../../components/common/Button";
import { ErrorState } from "../../components/common/ErrorState";
import { Input } from "../../components/common/Input";
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const EMPTY_FORM = {
  earningSpendAmount: "100",
  earningPoints: "1",
  redemptionValuePerPoint: "1"
};

export const LoyaltySettingsPage = () => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const hasLocalChangesRef = useRef(false);
  const refreshSettings = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.LOYALTY_SETTINGS_CHANGED],
    refreshSettings,
  );

  useEffect(() => {
    if (refreshKey > 0 && hasLocalChangesRef.current) return undefined;
    let active = true;
    getLoyaltySettings()
      .then((response) => {
        if (!active) return;
        const settings = response.data.settings;
        setForm({
          earningSpendAmount: String(settings.earningSpendAmount),
          earningPoints: String(settings.earningPoints),
          redemptionValuePerPoint: String(settings.redemptionValuePerPoint)
        });
        hasLocalChangesRef.current = false;
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load loyalty rules.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const changeField = (event) => {
    const { name, value } = event.target;
    hasLocalChangesRef.current = true;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    const payload = {
      earningSpendAmount: Number(form.earningSpendAmount),
      earningPoints: Number(form.earningPoints),
      redemptionValuePerPoint: Number(form.redemptionValuePerPoint)
    };
    if (
      !Number.isFinite(payload.earningSpendAmount) ||
      payload.earningSpendAmount <= 0 ||
      !Number.isSafeInteger(payload.earningPoints) ||
      payload.earningPoints <= 0 ||
      !Number.isFinite(payload.redemptionValuePerPoint) ||
      payload.redemptionValuePerPoint <= 0
    ) {
      setError("Enter positive amounts and a positive whole number of earned points.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await updateLoyaltySettings(payload);
      const settings = response.data.settings;
      setForm({
        earningSpendAmount: String(settings.earningSpendAmount),
        earningPoints: String(settings.earningPoints),
        redemptionValuePerPoint: String(settings.redemptionValuePerPoint)
      });
      hasLocalChangesRef.current = false;
      setNotice("Loyalty rules saved.");
    } catch (requestError) {
      setError(requestError.message || "Unable to save loyalty rules.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-3xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Loyalty Rules"
          subtitle="Configure how saved customers earn and redeem points at checkout."
        />
        {loading ? (
          <LoadingState label="Loading loyalty rules..." />
        ) : (
          <form
            onSubmit={save}
            className="space-y-5 rounded-card border border-outline bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="rounded-control border border-primary-100 bg-primary-50/60 p-4 text-sm text-primary-900">
              Points are earned from net merchandise after manual and coupon
              discounts, before GST and redemption. Points discounts are applied
              after GST. Accepted returns reverse earned points and restore
              redeemed points proportionally.
            </div>
            <Input
              id="loyaltySpendAmount"
              name="earningSpendAmount"
              label="Eligible spend per earning unit (₹)"
              type="number"
              min="0.01"
              step="0.01"
              value={form.earningSpendAmount}
              onChange={changeField}
              required
            />
            <Input
              id="loyaltyEarnedPoints"
              name="earningPoints"
              label="Points earned per unit"
              type="number"
              min="1"
              step="1"
              value={form.earningPoints}
              onChange={changeField}
              required
            />
            <Input
              id="loyaltyRedemptionValue"
              name="redemptionValuePerPoint"
              label="Redemption value per point (₹)"
              type="number"
              min="0.01"
              step="0.01"
              value={form.redemptionValuePerPoint}
              onChange={changeField}
              required
            />
            {error && <ErrorState message={error} />}
            {notice && (
              <p className="flex items-center gap-2 text-sm font-medium text-success-700" role="status">
                <CheckCircle2 className="h-4 w-4" />
                {notice}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving…" : "Save Loyalty Rules"}
            </Button>
          </form>
        )}
      </div>
    </PageTransition>
  );
};
