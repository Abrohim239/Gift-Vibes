"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Plus, RefreshCw, Megaphone, MousePointerClick, MessageCircle, ShoppingBag, TrendingUp } from "lucide-react";

type Campaign = {
  id: string; platform: string; campaign_name: string; objective: string | null;
  start_date: string | null; end_date: string | null; daily_budget: number;
  status: string; notes: string | null;
};
type Metric = {
  id: string; campaign_id: string | null; report_date: string; source: string;
  campaign_name_snapshot: string | null; spend: number; impressions: number; reach: number;
  clicks: number; link_clicks: number; messages: number; leads: number;
  attributed_orders: number; attributed_sales: number; purchases: number; notes: string | null;
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const money = (n: number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });
const emptyCampaign = { campaign_name: "", objective: "Sales", start_date: today(), daily_budget: "500", status: "active", notes: "" };
const emptyMetric = { campaign_id: "", report_date: today(), spend: "", impressions: "0", reach: "0", clicks: "0", link_clicks: "0", messages: "0", leads: "0", attributed_orders: "0", attributed_sales: "0", purchases: "0", notes: "" };

export default function AdsManager() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [campaignForm, setCampaignForm] = useState(emptyCampaign);
  const [metricForm, setMetricForm] = useState(emptyMetric);
  const [showCampaign, setShowCampaign] = useState(false);
  const [showMetric, setShowMetric] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState(today().slice(0, 7));

  const load = useCallback(async () => {
    if (!supabase) return;
    setBusy(true); setError("");
    const [c, m] = await Promise.all([
      supabase.from("ads_campaigns").select("*").order("created_at", { ascending: false }),
      supabase.from("ad_daily_metrics").select("*").order("report_date", { ascending: false })
    ]);
    if (c.error || m.error) setError((c.error || m.error)!.message);
    else { setCampaigns((c.data || []) as Campaign[]); setMetrics((m.data || []) as Metric[]); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const monthMetrics = useMemo(() => metrics.filter(x => (x.report_date || "").slice(0, 7) === month), [metrics, month]);
  const total = useMemo(() => monthMetrics.reduce((a, x) => ({
    spend: a.spend + Number(x.spend || 0), impressions: a.impressions + Number(x.impressions || 0),
    reach: a.reach + Number(x.reach || 0), clicks: a.clicks + Number(x.clicks || 0),
    messages: a.messages + Number(x.messages || 0), orders: a.orders + Number(x.attributed_orders || 0),
    sales: a.sales + Number(x.attributed_sales || 0), purchases: a.purchases + Number(x.purchases || 0)
  }), { spend: 0, impressions: 0, reach: 0, clicks: 0, messages: 0, orders: 0, sales: 0, purchases: 0 }), [monthMetrics]);
  const roas = total.spend > 0 ? total.sales / total.spend : 0;
  const costPerMessage = total.messages > 0 ? total.spend / total.messages : 0;
  const costPerOrder = total.orders > 0 ? total.spend / total.orders : 0;

  async function addCampaign(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("ads_campaigns").insert({
      platform: "Meta", campaign_name: campaignForm.campaign_name.trim(), objective: campaignForm.objective,
      start_date: campaignForm.start_date || null, daily_budget: Number(campaignForm.daily_budget || 0),
      status: campaignForm.status, notes: campaignForm.notes || null
    });
    if (error) setError(error.message); else { setNotice("Campaign যোগ হয়েছে।"); setCampaignForm(emptyCampaign); setShowCampaign(false); await load(); }
    setBusy(false);
  }
  async function addMetric(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    const campaign = campaigns.find(c => c.id === metricForm.campaign_id);
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("ad_daily_metrics").insert({
      campaign_id: metricForm.campaign_id || null, campaign_name_snapshot: campaign?.campaign_name || "Manual entry",
      report_date: metricForm.report_date, source: "manual", spend: Number(metricForm.spend || 0),
      impressions: Number(metricForm.impressions || 0), reach: Number(metricForm.reach || 0),
      clicks: Number(metricForm.clicks || 0), link_clicks: Number(metricForm.link_clicks || 0),
      messages: Number(metricForm.messages || 0), leads: Number(metricForm.leads || 0),
      attributed_orders: Number(metricForm.attributed_orders || 0), attributed_sales: Number(metricForm.attributed_sales || 0),
      purchases: Number(metricForm.purchases || 0), notes: metricForm.notes || null
    });
    if (error) setError(error.message); else { setNotice("Daily Ads Result সংরক্ষণ হয়েছে।"); setMetricForm(emptyMetric); setShowMetric(false); await load(); }
    setBusy(false);
  }

  const inputStyle: React.CSSProperties = { width: "100%", padding: 10, border: "1px solid #ddd", borderRadius: 8, background: "white" };
  const field = (label: string, value: string, onChange: (v: string) => void, type = "text", required = false) => <label className="field" key={label}><span>{label}</span><input style={inputStyle} type={type} value={value} onChange={e => onChange(e.target.value)} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined}/></label>;
  const stat = (title: string, value: string, detail: string, icon: React.ReactNode) => <div className="stat-card" key={title}><div className="stat-icon purple">{icon}</div><span className="stat-title">{title}</span><strong className="stat-value">{value}</strong><small>{detail}</small></div>;

  return <>
    <div className="section-heading"><div><h3><Megaphone size={18}/> Ads Manager</h3><p>Facebook/Meta campaign এবং প্রতিদিনের বিজ্ঞাপনের ফলাফল লিখে রাখুন</p></div><div className="row-actions"><input type="month" value={month} onChange={e => setMonth(e.target.value)} style={inputStyle}/><button className="btn secondary" onClick={() => void load()}><RefreshCw size={15}/> Refresh</button></div></div>
    {error && <div className="alert error">{error}</div>}{notice && <div className="notice">{notice}</div>}
    <div className="stats-grid">
      {stat("Ad Spend", money(total.spend), `${month} total`, <TrendingUp size={18}/>)}
      {stat("Attributed Sales", money(total.sales), "Ads থেকে রিপোর্ট করা Sales", <ShoppingBag size={18}/>)}
      {stat("ROAS", `${roas.toFixed(2)}x`, "Attributed Sales ÷ Ad Spend", <TrendingUp size={18}/>)}
      {stat("Messages", total.messages.toLocaleString(), `প্রতি Message ${money(costPerMessage)}`, <MessageCircle size={18}/>)}
      {stat("Attributed Orders", String(total.orders), `প্রতি Order ${money(costPerOrder)}`, <ShoppingBag size={18}/>)}
      {stat("Clicks", total.clicks.toLocaleString(), `${total.impressions.toLocaleString()} impressions`, <MousePointerClick size={18}/>)}
    </div>
    <div className="panel" style={{ marginTop: 20 }}>
      <div className="panel-title"><div><h3>Campaigns</h3><p>{campaigns.length}টি campaign সংরক্ষিত</p></div><button className="btn primary" onClick={() => setShowCampaign(v => !v)}><Plus size={16}/> Add Campaign</button></div>
      {showCampaign && <form onSubmit={addCampaign} className="form-grid" style={{ padding: 12 }}>
        {field("Campaign name *", campaignForm.campaign_name, v => setCampaignForm(s => ({...s,campaign_name:v})), "text", true)}
        <label className="field"><span>Objective</span><select style={inputStyle} value={campaignForm.objective} onChange={e => setCampaignForm(s => ({...s,objective:e.target.value}))}>{["Sales","Messages","Traffic","Engagement","Leads","Awareness"].map(x=><option key={x}>{x}</option>)}</select></label>
        {field("Start date", campaignForm.start_date, v => setCampaignForm(s => ({...s,start_date:v})), "date")}
        {field("Daily budget (৳)", campaignForm.daily_budget, v => setCampaignForm(s => ({...s,daily_budget:v})), "number")}
        <label className="field"><span>Status</span><select style={inputStyle} value={campaignForm.status} onChange={e => setCampaignForm(s => ({...s,status:e.target.value}))}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></select></label>
        {field("Notes", campaignForm.notes, v => setCampaignForm(s => ({...s,notes:v})))}
        <div className="form-footer"><button className="btn primary" disabled={busy}>Save Campaign</button><button type="button" className="btn secondary" onClick={() => setShowCampaign(false)}>Cancel</button></div>
      </form>}
      {campaigns.length ? <div className="table-scroll"><table><thead><tr><th>Campaign</th><th>Objective</th><th>Daily Budget</th><th>Status</th><th>Start</th></tr></thead><tbody>{campaigns.map(c=><tr key={c.id}><td><b>{c.campaign_name}</b><small>{c.platform}</small></td><td>{c.objective || "—"}</td><td>{money(c.daily_budget)}</td><td><span className="pill">{c.status}</span></td><td>{c.start_date || "—"}</td></tr>)}</tbody></table></div> : <div className="empty-state">এখনো Campaign যোগ করা হয়নি।</div>}
    </div>
    <div className="panel" style={{ marginTop: 20 }}>
      <div className="panel-title"><div><h3>Daily Ads Results</h3><p>প্রতিদিনের spend, reach, message ও sales manually যোগ করুন</p></div><button className="btn primary" onClick={() => setShowMetric(v => !v)}><Plus size={16}/> Add Daily Result</button></div>
      {showMetric && <form onSubmit={addMetric} className="form-grid" style={{ padding: 12 }}>
        <label className="field"><span>Campaign</span><select style={inputStyle} value={metricForm.campaign_id} onChange={e => setMetricForm(s => ({...s,campaign_id:e.target.value}))}><option value="">Campaign নির্বাচন (optional)</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.campaign_name}</option>)}</select></label>
        {field("Report date", metricForm.report_date, v => setMetricForm(s => ({...s,report_date:v})), "date", true)}
        {field("Ad spend (৳) *", metricForm.spend, v => setMetricForm(s => ({...s,spend:v})), "number", true)}
        {field("Impressions", metricForm.impressions, v => setMetricForm(s => ({...s,impressions:v})), "number")}
        {field("Reach", metricForm.reach, v => setMetricForm(s => ({...s,reach:v})), "number")}
        {field("Clicks", metricForm.clicks, v => setMetricForm(s => ({...s,clicks:v})), "number")}
        {field("Link clicks", metricForm.link_clicks, v => setMetricForm(s => ({...s,link_clicks:v})), "number")}
        {field("Messages", metricForm.messages, v => setMetricForm(s => ({...s,messages:v})), "number")}
        {field("Leads", metricForm.leads, v => setMetricForm(s => ({...s,leads:v})), "number")}
        {field("Attributed orders", metricForm.attributed_orders, v => setMetricForm(s => ({...s,attributed_orders:v})), "number")}
        {field("Attributed sales (৳)", metricForm.attributed_sales, v => setMetricForm(s => ({...s,attributed_sales:v})), "number")}
        {field("Purchases", metricForm.purchases, v => setMetricForm(s => ({...s,purchases:v})), "number")}
        {field("Notes", metricForm.notes, v => setMetricForm(s => ({...s,notes:v})))}
        <div className="form-footer"><button className="btn primary" disabled={busy}>Save Daily Result</button><button type="button" className="btn secondary" onClick={() => setShowMetric(false)}>Cancel</button></div>
      </form>}
      {busy ? <div className="empty-state">লোড হচ্ছে...</div> : monthMetrics.length ? <div className="table-scroll"><table><thead><tr><th>Date</th><th>Campaign</th><th>Spend</th><th>Reach</th><th>Messages</th><th>Orders</th><th>Sales</th><th>Source</th></tr></thead><tbody>{monthMetrics.map(m=><tr key={m.id}><td>{m.report_date}</td><td>{m.campaign_name_snapshot || "—"}</td><td>{money(m.spend)}</td><td>{Number(m.reach).toLocaleString()}</td><td>{m.messages}</td><td>{m.attributed_orders}</td><td>{money(m.attributed_sales)}</td><td><span className="pill">{m.source}</span></td></tr>)}</tbody></table></div> : <div className="empty-state">এই মাসে কোনো Ads Result নেই। Add Daily Result চাপুন।</div>}
    </div>
    <p className="footnote" style={{ marginTop: 14 }}>তথ্য এখন Manual Entry হিসেবে সংরক্ষিত হচ্ছে। Meta API বা CSV import এখনো সংযুক্ত নয়। ROAS/Cost per Message/Cost per Order কেবল তোমার দেওয়া attributed data থেকে হিসাব করা হয়।</p>
  </>;
}
