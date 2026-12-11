"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Plus, RefreshCw, Megaphone, MousePointerClick,
  MessageCircle, ShoppingBag, TrendingUp, Trash2
} from "lucide-react";

type Campaign = {
  id: string;
  platform: string;
  campaign_name: string;
  objective: string | null;
  start_date: string | null;
  end_date: string | null;
  daily_budget: number;
  status: string;
  notes: string | null;
  spend?: number;
  impressions?: number;
  reach?: number;
  clicks?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  results?: number;
  purchase_value?: number;
  roas?: number;
  external_campaign_id?: string;
};

type AdSet = {
  id: string;
  campaign_id: string;
  adset_name: string;
  status: string;
  daily_budget: number;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  results: number;
  cost_per_result: number;
  roas: number;
  external_adset_id: string;
};

type Ad = {
  id: string;
  adset_id: string;
  ad_name: string;
  status: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  results: number;
  cost_per_result: number;
  roas: number;
  external_ad_id: string;
};

type Metric = {
  id: string;
  campaign_id: string | null;
  report_date: string;
  source: string;
  campaign_name_snapshot: string | null;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  link_clicks: number;
  messages: number;
  leads: number;
  attributed_orders: number;
  attributed_sales: number;
  purchases: number;
  notes: string | null;
};

const today = () =>
  new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Dhaka",
  });

const money = (n: number) =>
  "৳" + Number(n || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
  });

// Meta Ad Account currency is USD. Keep manual business entries in BDT via money().
const usd = (n: number) =>
  "$" + Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const num = (n: number) =>
  Number(n || 0).toLocaleString("en-BD");

const emptyCampaign = {
  campaign_name: "",
  objective: "Sales",
  start_date: today(),
  daily_budget: "500",
  status: "active",
  notes: "",
};

const emptyMetric = {
  campaign_id: "",
  report_date: today(),
  spend: "",
  impressions: "0",
  reach: "0",
  clicks: "0",
  link_clicks: "0",
  messages: "0",
  leads: "0",
  attributed_orders: "0",
  attributed_sales: "0",
  purchases: "0",
  notes: "",
};

export default function AdsManager() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [adSets, setAdSets] = useState<AdSet[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [orders, setOrders] = useState<any[]>([]);

  const [campaignForm, setCampaignForm] = useState(emptyCampaign);
  const [metricForm, setMetricForm] = useState(emptyMetric);

  const [showCampaign, setShowCampaign] = useState(false);
  const [showMetric, setShowMetric] = useState(false);

  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [month, setMonth] = useState(today().slice(0, 7));
  const [datePreset, setDatePreset] = useState("last_30d");
  const [view, setView] = useState("Campaigns");

  const load = useCallback(async () => {
    if (!supabase) return;

    setBusy(true);
    setError("");

    try {
      const [c, s, a, m, o] = await Promise.all([
        supabase.from("ads_campaigns").select("*")
          .order("created_at", { ascending: false }),

        supabase.from("ads_ad_sets").select("*")
          .order("created_at", { ascending: false }),

        supabase.from("ads_ads").select("*")
          .order("created_at", { ascending: false }),

        supabase.from("ad_daily_metrics").select("*")
          .order("report_date", { ascending: false }),

        supabase.from("orders").select("id, order_date, order_source, status"),
      ]);

      const problem = c.error || s.error || a.error || m.error || o.error;

      if (problem) {
        setError(problem.message);
      } else {
        setCampaigns((c.data || []) as Campaign[]);
        setAdSets((s.data || []) as AdSet[]);
        setAds((a.data || []) as Ad[]);
        setMetrics((m.data || []) as Metric[]);
        setOrders(o.data || []);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ডেটা লোড হয়নি।"
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Manual Meta Ads Sync
  async function syncAds() {
    if (!supabase) return;

    setSyncing(true);
    setError("");
    setNotice("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      const token = sessionData.session?.access_token;

      if (sessionError || !token) {
        throw new Error(
          "Admin session পাওয়া যায়নি। আবার Login করো।"
        );
      }

      const response = await fetch("/api/facebook-ads-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          date_preset: datePreset,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Ads Sync সফল হয়নি।"
        );
      }

      await load();

      setNotice(
        `Ads Sync সফল! Campaign: ${result.campaignsSaved}, Ad Set: ${result.adSetsSaved}, Ad: ${result.adsSaved}`
      );

      if (result.warnings?.length) {
        setError(
          "কিছু তথ্য Sync হয়নি: " +
          result.warnings.slice(0, 3).join(" | ")
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ads Sync ব্যর্থ হয়েছে।"
      );
    } finally {
      setSyncing(false);
    }
  }

  // Meta KPI totals use Campaign-level rows only (never add Campaign + Ad Set + Ad,
  // because that would double/triple-count the same spend).
  const metaCampaigns = useMemo(
    () => campaigns.filter(c => Boolean(c.external_campaign_id)),
    [campaigns]
  );

  const metaTotal = useMemo(() => {
    const totals = metaCampaigns.reduce(
      (a, c) => ({
        spend: a.spend + Number(c.spend || 0),
        impressions: a.impressions + Number(c.impressions || 0),
        reach: a.reach + Number(c.reach || 0),
        clicks: a.clicks + Number(c.clicks || 0),
        results: a.results + Number(c.results || 0),
        purchaseValue: a.purchaseValue + Number(c.purchase_value || 0),
      }),
      { spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0, purchaseValue: 0 }
    );
    return {
      ...totals,
      ctr: totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0,
      cpc: totals.clicks > 0 ? totals.spend / totals.clicks : 0,
      cpm: totals.impressions > 0 ? (totals.spend / totals.impressions) * 1000 : 0,
      roas: totals.spend > 0 ? totals.purchaseValue / totals.spend : 0,
    };
  }, [metaCampaigns]);

  // Order counts follow the selected Ads date range and the source selected on each order.
  const orderRange = useMemo(() => {
    const end = new Date();
    const start = new Date();

    if (datePreset === "maximum") return { start: "", end: "" };

    if (datePreset === "this_month") {
      start.setDate(1);
    } else if (datePreset === "last_month") {
      start.setDate(1);
      start.setMonth(start.getMonth() - 1);
      end.setDate(0);
    } else {
      const days = datePreset === "last_7d" ? 7 : datePreset === "last_14d" ? 14 : 30;
      start.setDate(start.getDate() - (days - 1));
    }

    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { start: fmt(start), end: fmt(end) };
  }, [datePreset]);

  const orderSourceTotals = useMemo(() => {
    const inRange = orders.filter(order => {
      const date = String(order.order_date || "").slice(0, 10);
      if (!date) return false;
      if (orderRange.start && date < orderRange.start) return false;
      if (orderRange.end && date > orderRange.end) return false;
      return true;
    });

    const adsOrders = inRange.filter(order =>
      String(order.order_source || "").toLowerCase().includes("ads")
    ).length;
    const organicOrders = inRange.filter(order =>
      String(order.order_source || "").toLowerCase().includes("organic")
    ).length;
    const deliveredAdsOrders = inRange.filter(order =>
      String(order.order_source || "").toLowerCase().includes("ads") &&
      String(order.status || "").toLowerCase() === "delivered"
    ).length;
    const cancelledAdsOrders = inRange.filter(order =>
      String(order.order_source || "").toLowerCase().includes("ads") &&
      String(order.status || "").toLowerCase() === "cancelled"
    ).length;

    return {
      adsOrders,
      organicOrders,
      deliveredAdsOrders,
      cancelledAdsOrders,
      totalOrders: inRange.length,
      costPerAdsOrder: adsOrders > 0 ? metaTotal.spend / adsOrders : 0,
      costPerDeliveredAdsOrder: deliveredAdsOrders > 0 ? metaTotal.spend / deliveredAdsOrders : 0,
    };
  }, [orders, orderRange, metaTotal.spend]);

  const monthMetrics = useMemo(
    () => metrics.filter(x => (x.report_date || "").slice(0, 7) === month && x.source === "manual"),
    [metrics, month]
  );


  // Delete only manually-created campaigns and their manual metrics.
  async function deleteManualCampaign(campaign: Campaign) {
    if (!supabase || campaign.external_campaign_id) return;
    if (!window.confirm(`"${campaign.campaign_name}" এবং এর Manual Results মুছে ফেলতে চান?`)) return;

    setDeleting(true);
    setError("");
    setNotice("");
    try {
      const { error: metricError } = await supabase
        .from("ad_daily_metrics")
        .delete()
        .eq("campaign_id", campaign.id)
        .eq("source", "manual");
      if (metricError) throw metricError;

      const { error: campaignError } = await supabase
        .from("ads_campaigns")
        .delete()
        .eq("id", campaign.id)
        .eq("platform", "Meta")
        .is("external_campaign_id", null);
      if (campaignError) throw campaignError;

      setNotice("Manual Campaign এবং সংশ্লিষ্ট Manual Results মুছে ফেলা হয়েছে।");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete করা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  async function deleteManualMetric(metric: Metric) {
    if (!supabase || metric.source !== "manual") return;
    if (!window.confirm(`${metric.report_date} তারিখের এই Manual Result মুছে ফেলবেন?`)) return;

    setDeleting(true);
    setError("");
    setNotice("");
    try {
      const { error } = await supabase
        .from("ad_daily_metrics")
        .delete()
        .eq("id", metric.id)
        .eq("source", "manual");
      if (error) throw error;
      setNotice("Manual Result মুছে ফেলা হয়েছে।");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete করা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  async function deleteAllManualEntries() {
    if (!supabase) return;
    const manualCampaignCount = campaigns.filter(c => !c.external_campaign_id).length;
    const manualMetricCount = metrics.filter(m => m.source === "manual").length;
    if (!manualCampaignCount && !manualMetricCount) {
      setNotice("মুছে ফেলার মতো কোনো Manual Entry নেই।");
      return;
    }
    if (!window.confirm(`সব Manual Entry মুছে ফেলবেন?\\nManual Campaign: ${manualCampaignCount}\\nManual Daily Results: ${manualMetricCount}\\nMeta Sync-এর Campaign, Ad Set ও Ads মুছে ফেলা হবে না।`)) return;

    setDeleting(true);
    setError("");
    setNotice("");
    try {
      // Remove manual metrics first so campaign foreign-key references do not block deletion.
      const { error: metricsError } = await supabase
        .from("ad_daily_metrics")
        .delete()
        .eq("source", "manual");
      if (metricsError) throw metricsError;

      const { error: campaignsError } = await supabase
        .from("ads_campaigns")
        .delete()
        .eq("platform", "Meta")
        .is("external_campaign_id", null);
      if (campaignsError) throw campaignsError;

      setNotice("সব Manual Campaign ও Manual Daily Results মুছে ফেলা হয়েছে। Meta Sync Data অক্ষত আছে।");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Manual Entries মুছে ফেলা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  async function addCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    setBusy(true);
    setError("");
    setNotice("");

    const { error } = await supabase
      .from("ads_campaigns")
      .insert({
        platform: "Meta",
        campaign_name: campaignForm.campaign_name.trim(),
        objective: campaignForm.objective,
        start_date: campaignForm.start_date || null,
        daily_budget: Number(campaignForm.daily_budget || 0),
        status: campaignForm.status,
        notes: campaignForm.notes || null,
      });

    if (error) {
      setError(error.message);
    } else {
      setNotice("Campaign যোগ হয়েছে।");
      setCampaignForm(emptyCampaign);
      setShowCampaign(false);
      await load();
    }

    setBusy(false);
  }

  async function addMetric(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    const campaign = campaigns.find(
      c => c.id === metricForm.campaign_id
    );

    setBusy(true);
    setError("");
    setNotice("");

    const { error } = await supabase
      .from("ad_daily_metrics")
      .insert({
        campaign_id: metricForm.campaign_id || null,
        campaign_name_snapshot:
          campaign?.campaign_name || "Manual entry",
        report_date: metricForm.report_date,
        source: "manual",
        spend: Number(metricForm.spend || 0),
        impressions: Number(metricForm.impressions || 0),
        reach: Number(metricForm.reach || 0),
        clicks: Number(metricForm.clicks || 0),
        link_clicks: Number(metricForm.link_clicks || 0),
        messages: Number(metricForm.messages || 0),
        leads: Number(metricForm.leads || 0),
        attributed_orders: Number(metricForm.attributed_orders || 0),
        attributed_sales: Number(metricForm.attributed_sales || 0),
        purchases: Number(metricForm.purchases || 0),
        notes: metricForm.notes || null,
      });

    if (error) {
      setError(error.message);
    } else {
      setNotice("Daily Ads Result সংরক্ষণ হয়েছে।");
      setMetricForm(emptyMetric);
      setShowMetric(false);
      await load();
    }

    setBusy(false);
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: 10,
    border: "1px solid #ddd",
    borderRadius: 8,
    background: "white",
  };

  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    type = "text",
    required = false
  ) => (
    <label className="field" key={label}>
      <span>{label}</span>
      <input
        style={inputStyle}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        required={required}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "0.01" : undefined}
      />
    </label>
  );

  const stat = (
    title: string,
    value: string,
    detail: string,
    icon: React.ReactNode
  ) => (
    <div className="stat-card" key={title}>
      <div className="stat-icon purple">{icon}</div>
      <span className="stat-title">{title}</span>
      <strong className="stat-value">{value}</strong>
      <small>{detail}</small>
    </div>
  );

  const metricCells = (item: any) => (
    <>
      <td>{usd(item.spend)}</td>
      <td>{num(item.reach)}</td>
      <td>{num(item.impressions)}</td>
      <td>{num(item.clicks)}</td>
      <td>{Number(item.ctr || 0).toFixed(2)}%</td>
      <td>{usd(item.cpc)}</td>
      <td>{usd(item.cpm)}</td>
      <td>{Number(item.roas || 0).toFixed(2)}x</td>
    </>
  );

  return (
    <>
      <div className="section-heading">
        <div>
          <h3>
            <Megaphone size={18} /> Ads Manager
          </h3>
          <p>Facebook/Meta Campaign, Ad Set ও Ad রিপোর্ট</p>
        </div>

        <div className="row-actions">
          <select
            value={datePreset}
            onChange={e => setDatePreset(e.target.value)}
            style={inputStyle}
          >
            <option value="last_7d">Last 7 Days</option>
            <option value="last_14d">Last 14 Days</option>
            <option value="last_30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="maximum">Maximum</option>
          </select>

          <button
            className="btn primary"
            onClick={() => void syncAds()}
            disabled={syncing || busy}
          >
            <RefreshCw size={15} />
            {syncing ? "Sync হচ্ছে..." : "Sync Ads Data"}
          </button>

          <button
            className="btn secondary"
            onClick={() => void load()}
            disabled={busy}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      <p className="footnote">
        Ad Account: 1904278717231977 · Manual Sync ·
        নির্বাচিত Date Range অনুযায়ী Meta রিপোর্ট
      </p>

      {error && (
        <div className="alert error">{error}</div>
      )}

      {notice && (
        <div className="notice">{notice}</div>
      )}

      <div className="stats-grid">
        {stat(
          "Meta Ad Spend",
          usd(metaTotal.spend),
          `${metaCampaigns.length} synced campaigns · selected sync range`,
          <TrendingUp size={18} />
        )}
        {stat(
          "Purchase Value",
          usd(metaTotal.purchaseValue),
          "Meta purchase action value",
          <ShoppingBag size={18} />
        )}
        {stat(
          "Meta ROAS",
          `${metaTotal.roas.toFixed(2)}x`,
          "Purchase Value ÷ Ad Spend",
          <TrendingUp size={18} />
        )}
        {stat(
          "Meta Results",
          num(metaTotal.results),
          "Meta-reported campaign results (purchase/lead/link click)",
          <MessageCircle size={18} />
        )}
        {stat(
          "Meta Clicks",
          num(metaTotal.clicks),
          `CTR ${metaTotal.ctr.toFixed(2)}% · CPC ${usd(metaTotal.cpc)}`,
          <MousePointerClick size={18} />
        )}
        {stat(
          "Impressions & Reach",
          num(metaTotal.impressions),
          `Reach ${num(metaTotal.reach)} · CPM ${usd(metaTotal.cpm)}`,
          <Megaphone size={18} />
        )}
        {stat(
          "Ads Generated Orders",
          num(orderSourceTotals.adsOrders),
          "Order Source = Ads Generated Order",
          <ShoppingBag size={18} />
        )}
        {stat(
          "Organic Orders",
          num(orderSourceTotals.organicOrders),
          "Order Source = Organic Order",
          <ShoppingBag size={18} />
        )}
        {stat(
          "Cost Per Ads Order",
          orderSourceTotals.adsOrders > 0 ? usd(orderSourceTotals.costPerAdsOrder) : "—",
          "Meta Ad Spend ÷ Ads Generated Orders",
          <TrendingUp size={18} />
        )}
        {stat(
          "Delivered Ads Orders",
          num(orderSourceTotals.deliveredAdsOrders),
          "Ads Generated Orders with status = Delivered",
          <ShoppingBag size={18} />
        )}
        {stat(
          "Cancelled Ads Orders",
          num(orderSourceTotals.cancelledAdsOrders),
          "Ads Generated Orders with status = Cancelled",
          <ShoppingBag size={18} />
        )}
        {stat(
          "Cost Per Delivered Ads Order",
          orderSourceTotals.deliveredAdsOrders > 0 ? usd(orderSourceTotals.costPerDeliveredAdsOrder) : "—",
          "Meta Ad Spend ÷ Delivered Ads Orders",
          <TrendingUp size={18} />
        )}
      </div>
      <p className="footnote">
        উপরের KPI-গুলো Meta Sync-এর Campaign-level ডেটা থেকে হিসাব করা। Manual Results নিচে আলাদা আছে।
        ROAS/Purchase Value শূন্য হলে Meta থেকে Purchase action data না আসতে পারে। Order count-গুলো নির্বাচিত date range-এর Orders table-এর Order Source অনুযায়ী।
      </p>

      {/* Meta Ads Reports */}
      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-title">
          <div>
            <h3>Meta Ads Reports</h3>
            <p>Campaign → Ad Set → Ad</p>
          </div>
        </div>

        <div
          className="row-actions"
          style={{ padding: 12, flexWrap: "wrap" }}
        >
          {["Campaigns", "Ad Sets", "Ads"].map(v => (
            <button
              key={v}
              className={
                view === v ? "btn primary" : "btn secondary"
              }
              onClick={() => setView(v)}
            >
              {v} (
                {v === "Campaigns"
                  ? campaigns.length
                  : v === "Ad Sets"
                    ? adSets.length
                    : ads.length}
              )
            </button>
          ))}
        </div>

        {busy || syncing ? (
          <div className="empty-state">তথ্য লোড হচ্ছে...</div>
        ) : view === "Campaigns" ? (
          campaigns.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Objective</th>
                    <th>Status</th>
                    <th>Spend</th>
                    <th>Reach</th>
                    <th>Impressions</th>
                    <th>Clicks</th>
                    <th>CTR</th>
                    <th>CPC</th>
                    <th>CPM</th>
                    <th>ROAS</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map(c => (
                    <tr key={c.id}>
                      <td>
                        <b>{c.campaign_name}</b>
                        <small>
                          {c.external_campaign_id || "Manual"}
                        </small>
                      </td>
                      <td>{c.objective || "—"}</td>
                      <td>
                        <span className="pill">{c.status}</span>
                      </td>
                      {metricCells(c)}
                      <td>
                        {!c.external_campaign_id ? (
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => void deleteManualCampaign(c)}
                            disabled={deleting || busy || syncing}
                            title="Delete Manual Campaign"
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        ) : (
                          <span className="footnote">Meta Sync</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              Campaign পাওয়া যায়নি। Sync Ads Data চাপুন।
            </div>
          )
        ) : view === "Ad Sets" ? (
          adSets.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Ad Set</th>
                    <th>Status</th>
                    <th>Spend</th>
                    <th>Reach</th>
                    <th>Impressions</th>
                    <th>Clicks</th>
                    <th>CTR</th>
                    <th>CPC</th>
                    <th>CPM</th>
                    <th>Results</th>
                    <th>ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {adSets.map(s => (
                    <tr key={s.id}>
                      <td><b>{s.adset_name}</b></td>
                      <td><span className="pill">{s.status}</span></td>
                      <td>{usd(s.spend)}</td>
                      <td>{num(s.reach)}</td>
                      <td>{num(s.impressions)}</td>
                      <td>{num(s.clicks)}</td>
                      <td>{Number(s.ctr || 0).toFixed(2)}%</td>
                      <td>{usd(s.cpc)}</td>
                      <td>{usd(s.cpm)}</td>
                      <td>{num(s.results)}</td>
                      <td>{Number(s.roas || 0).toFixed(2)}x</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              এখনো Ad Set Sync হয়নি।
            </div>
          )
        ) : (
          ads.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Ad Name</th>
                    <th>Status</th>
                    <th>Spend</th>
                    <th>Reach</th>
                    <th>Impressions</th>
                    <th>Clicks</th>
                    <th>CTR</th>
                    <th>CPC</th>
                    <th>CPM</th>
                    <th>Results</th>
                    <th>ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {ads.map(a => (
                    <tr key={a.id}>
                      <td><b>{a.ad_name}</b></td>
                      <td><span className="pill">{a.status}</span></td>
                      <td>{usd(a.spend)}</td>
                      <td>{num(a.reach)}</td>
                      <td>{num(a.impressions)}</td>
                      <td>{num(a.clicks)}</td>
                      <td>{Number(a.ctr || 0).toFixed(2)}%</td>
                      <td>{usd(a.cpc)}</td>
                      <td>{usd(a.cpm)}</td>
                      <td>{num(a.results)}</td>
                      <td>{Number(a.roas || 0).toFixed(2)}x</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              এখনো Ad Sync হয়নি।
            </div>
          )
        )}
      </div>

      {/* Manual Campaign Entry */}
      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-title">
          <div>
            <h3>Manual Campaign Entry</h3>
            <p>নিজে Campaign যোগ করতে পারবে</p>
          </div>

          <button
            className="btn primary"
            onClick={() => setShowCampaign(v => !v)}
          >
            <Plus size={16} /> Add Campaign
          </button>
        </div>

        {showCampaign && (
          <form
            onSubmit={addCampaign}
            className="form-grid"
            style={{ padding: 12 }}
          >
            {field(
              "Campaign name *",
              campaignForm.campaign_name,
              v => setCampaignForm(s => ({
                ...s,
                campaign_name: v,
              })),
              "text",
              true
            )}

            <label className="field">
              <span>Objective</span>
              <select
                style={inputStyle}
                value={campaignForm.objective}
                onChange={e =>
                  setCampaignForm(s => ({
                    ...s,
                    objective: e.target.value,
                  }))
                }
              >
                {["Sales", "Messages", "Traffic", "Engagement", "Leads", "Awareness"].map(x => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>

            {field(
              "Start date",
              campaignForm.start_date,
              v => setCampaignForm(s => ({
                ...s,
                start_date: v,
              })),
              "date"
            )}

            {field(
              "Daily budget (৳)",
              campaignForm.daily_budget,
              v => setCampaignForm(s => ({
                ...s,
                daily_budget: v,
              })),
              "number"
            )}

            <label className="field">
              <span>Status</span>
              <select
                style={inputStyle}
                value={campaignForm.status}
                onChange={e =>
                  setCampaignForm(s => ({
                    ...s,
                    status: e.target.value,
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </label>

            {field(
              "Notes",
              campaignForm.notes,
              v => setCampaignForm(s => ({
                ...s,
                notes: v,
              }))
            )}

            <div className="form-footer">
              <button className="btn primary" disabled={busy}>
                Save Campaign
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowCampaign(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Manual Daily Results */}
      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-title">
          <div>
            <h3>Daily Ads Results</h3>
            <p>নিজের রিপোর্ট হাতে লিখে রাখতে পারবে</p>
          </div>

          <button
            className="btn primary"
            onClick={() => setShowMetric(v => !v)}
          >
            <Plus size={16} /> Add Daily Result
          </button>
        </div>

        {showMetric && (
          <form
            onSubmit={addMetric}
            className="form-grid"
            style={{ padding: 12 }}
          >
            <label className="field">
              <span>Campaign</span>
              <select
                style={inputStyle}
                value={metricForm.campaign_id}
                onChange={e =>
                  setMetricForm(s => ({
                    ...s,
                    campaign_id: e.target.value,
                  }))
                }
              >
                <option value="">
                  Campaign নির্বাচন (optional)
                </option>
                {campaigns.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.campaign_name}
                  </option>
                ))}
              </select>
            </label>

            {field(
              "Report date",
              metricForm.report_date,
              v => setMetricForm(s => ({
                ...s,
                report_date: v,
              })),
              "date",
              true
            )}

            {field(
              "Ad spend (৳) *",
              metricForm.spend,
              v => setMetricForm(s => ({
                ...s,
                spend: v,
              })),
              "number",
              true
            )}

            {field(
              "Impressions",
              metricForm.impressions,
              v => setMetricForm(s => ({
                ...s,
                impressions: v,
              })),
              "number"
            )}

            {field(
              "Reach",
              metricForm.reach,
              v => setMetricForm(s => ({
                ...s,
                reach: v,
              })),
              "number"
            )}

            {field(
              "Clicks",
              metricForm.clicks,
              v => setMetricForm(s => ({
                ...s,
                clicks: v,
              })),
              "number"
            )}

            {field(
              "Link clicks",
              metricForm.link_clicks,
              v => setMetricForm(s => ({
                ...s,
                link_clicks: v,
              })),
              "number"
            )}

            {field(
              "Messages",
              metricForm.messages,
              v => setMetricForm(s => ({
                ...s,
                messages: v,
              })),
              "number"
            )}

            {field(
              "Leads",
              metricForm.leads,
              v => setMetricForm(s => ({
                ...s,
                leads: v,
              })),
              "number"
            )}

            {field(
              "Attributed orders",
              metricForm.attributed_orders,
              v => setMetricForm(s => ({
                ...s,
                attributed_orders: v,
              })),
              "number"
            )}

            {field(
              "Attributed sales (৳)",
              metricForm.attributed_sales,
              v => setMetricForm(s => ({
                ...s,
                attributed_sales: v,
              })),
              "number"
            )}

            {field(
              "Purchases",
              metricForm.purchases,
              v => setMetricForm(s => ({
                ...s,
                purchases: v,
              })),
              "number"
            )}

            {field(
              "Notes",
              metricForm.notes,
              v => setMetricForm(s => ({
                ...s,
                notes: v,
              }))
            )}

            <div className="form-footer">
              <button className="btn primary" disabled={busy}>
                Save Daily Result
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setShowMetric(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div
          className="section-heading"
          style={{ marginTop: 16 }}
        >
          <div>
            <h3>Manual Results</h3>
            <small>শুধু Manual Entry মুছে ফেলা যাবে</small>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => void deleteAllManualEntries()}
              disabled={deleting || busy || syncing}
            >
              <Trash2 size={14} /> {deleting ? "Deleting..." : "Delete All Manual"}
            </button>
            <input
              type="month"
              value={month}
              onChange={e => setMonth(e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>

        {monthMetrics.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Campaign</th>
                  <th>Spend</th>
                  <th>Reach</th>
                  <th>Messages</th>
                  <th>Orders</th>
                  <th>Sales</th>
                  <th>Source</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {monthMetrics.map(m => (
                  <tr key={m.id}>
                    <td>{m.report_date}</td>
                    <td>{m.campaign_name_snapshot || "—"}</td>
                    <td>{money(m.spend)}</td>
                    <td>{num(m.reach)}</td>
                    <td>{m.messages}</td>
                    <td>{m.attributed_orders}</td>
                    <td>{money(m.attributed_sales)}</td>
                    <td><span className="pill">{m.source}</span></td>
                    <td>
                      {m.source === "manual" ? (
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => void deleteManualMetric(m)}
                          disabled={deleting || busy || syncing}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      ) : (
                        <span className="footnote">Protected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            এই মাসে কোনো Manual Ads Result নেই।
          </div>
        )}
      </div>

      <p className="footnote" style={{ marginTop: 14 }}>
        Meta Ads রিপোর্ট Sync এবং Manual Results আলাদাভাবে সংরক্ষিত হয়।
        Manual attributed sales ও Meta purchase value একই মেট্রিক নয়।
      </p>
    </>
  );
}
