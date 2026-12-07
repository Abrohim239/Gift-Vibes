"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Bot, RefreshCw, Save, Sparkles, AlertTriangle, CheckCircle2, TrendingUp, Target } from "lucide-react";

type Order = { id: string; order_date: string; status: string; discount?: number; delivery_charge?: number; cod_charge?: number; return_courier_loss?: number };
type Item = { order_id: string; quantity: number; unit_sale_price: number; unit_purchase_cost?: number; unit_packaging_cost?: number; unit_other_cost?: number };
type Expense = { expense_date: string; category: string; amount: number };
type Ad = { report_date: string; spend: number; attributed_sales: number; attributed_orders: number; messages: number };
type PostMetric = { metric_date: string; reach: number; impressions: number; likes: number; comments: number; shares: number; saves: number; messages: number; attributed_orders: number; attributed_sales: number };
const monthNow = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7);
const money = (n: number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 0 });
const nextMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`; };

export default function BusinessAdvisor() {
  const [month, setMonth] = useState(monthNow());
  const [orders, setOrders] = useState<Order[]>([]); const [items, setItems] = useState<Item[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]); const [ads, setAds] = useState<Ad[]>([]);
  const [posts, setPosts] = useState<PostMetric[]>([]); const [goal, setGoal] = useState<any>(null);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false); const [aiResult, setAiResult] = useState("");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [history, setHistory] = useState<any[]>([]);

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase connection পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true); setError(""); setNotice("");
    const start = `${month}-01`; const end = nextMonth(month);
    const [o, i, e, a, cp, cm, g, h] = await Promise.all([
      supabase.from("orders").select("id,order_date,status,discount,delivery_charge,cod_charge,return_courier_loss").gte("order_date", start).lt("order_date", end),
      supabase.from("order_items").select("order_id,quantity,unit_sale_price,unit_purchase_cost,unit_packaging_cost,unit_other_cost"),
      supabase.from("expenses").select("expense_date,category,amount").gte("expense_date", start).lt("expense_date", end),
      supabase.from("ad_daily_metrics").select("report_date,spend,attributed_sales,attributed_orders,messages").gte("report_date", start).lt("report_date", end),
      supabase.from("content_posts").select("id").gte("published_at", `${start}T00:00:00`).lt("published_at", `${end}T00:00:00`),
      supabase.from("content_metrics").select("metric_date,reach,impressions,likes,comments,shares,saves,messages,attributed_orders,attributed_sales").gte("metric_date", start).lt("metric_date", end),
      supabase.from("business_goals").select("*").eq("goal_month", start).maybeSingle(),
      supabase.from("advisor_reports").select("id,report_type,period_start,period_end,summary,created_at").eq("report_type", "monthly").order("created_at", { ascending: false }).limit(5)
    ]);
    const problem = o.error || i.error || e.error || a.error || cp.error || cm.error || g.error || h.error;
    if (problem) setError(problem.message);
    else { setOrders(o.data || []); setItems(i.data || []); setExpenses(e.data || []); setAds(a.data || []); setPosts(cm.data || []); setGoal(g.data); setHistory(h.data || []); }
    setLoading(false);
  }, [month]);
  useEffect(() => { void load(); }, [load]);

  const analysis = useMemo(() => {
    const delivered = orders.filter(x => x.status === "delivered"); const returned = orders.filter(x => x.status === "returned");
    const ids = new Set(delivered.map(x => x.id)); const deliveredItems = items.filter(x => ids.has(x.order_id));
    const sales = deliveredItems.reduce((s, x) => s + Number(x.quantity || 0) * Number(x.unit_sale_price || 0), 0);
    const productCost = deliveredItems.reduce((s, x) => s + Number(x.quantity || 0) * (Number(x.unit_purchase_cost || 0) + Number(x.unit_packaging_cost || 0) + Number(x.unit_other_cost || 0)), 0);
    const overhead = expenses.filter(x => !["product purchase", "packaging"].includes(String(x.category || "").trim().toLowerCase())).reduce((s, x) => s + Number(x.amount || 0), 0);
    const discount = delivered.reduce((s, x) => s + Number(x.discount || 0), 0);
    const delivery = delivered.reduce((s, x) => s + Number(x.delivery_charge || 0) + Number(x.cod_charge || 0), 0);
    const adSpend = ads.reduce((s, x) => s + Number(x.spend || 0), 0); const adSales = ads.reduce((s, x) => s + Number(x.attributed_sales || 0), 0);
    const adOrders = ads.reduce((s, x) => s + Number(x.attributed_orders || 0), 0); const messages = ads.reduce((s, x) => s + Number(x.messages || 0), 0);
    const contentReach = posts.reduce((s, x) => s + Number(x.reach || 0), 0); const engagement = posts.reduce((s, x) => s + Number(x.likes || 0) + Number(x.comments || 0) + Number(x.shares || 0) + Number(x.saves || 0), 0);
    const profitBeforeAds = sales - productCost - discount - delivery - overhead; const netAfterAds = profitBeforeAds - adSpend;
    const returnRate = orders.length ? returned.length / orders.length * 100 : 0; const roas = adSpend > 0 ? adSales / adSpend : 0;
    const target = Number(goal?.sales_target || 100000); const budget = Number(goal?.ads_budget || 15000);
    const targetPct = target > 0 ? sales / target * 100 : 0;
    const tips: { level: "good" | "warn" | "info"; title: string; body: string }[] = [];
    if (!orders.length) tips.push({ level: "info", title: "অর্ডার ডেটা নেই", body: "এই মাসে অর্ডার যোগ হলে Sales ও Return বিশ্লেষণ আরও নির্ভরযোগ্য হবে।" });
    if (returnRate > 15) tips.push({ level: "warn", title: "Return Rate বেশি", body: `বর্তমান Return Rate ${returnRate.toFixed(1)}%। অর্ডার কনফার্ম করার আগে কাস্টমারের ঠিকানা ও ফোন নম্বর যাচাই করো।` });
    else if (orders.length) tips.push({ level: "good", title: "Return Rate পর্যবেক্ষণে রাখো", body: `এই মাসে Return Rate ${returnRate.toFixed(1)}%। প্রতি সপ্তাহে কারণগুলো পর্যালোচনা করো।` });
    if (adSpend > budget) tips.push({ level: "warn", title: "Ads Budget অতিক্রম করেছে", body: `${money(adSpend - budget)} নির্ধারিত মাসিক Ads Budget-এর বেশি খরচ হয়েছে।` });
    if (adSpend > 0 && adSales === 0) tips.push({ level: "warn", title: "Ads Attribution ডেটা নেই", body: "Ad spend আছে, কিন্তু attributed sales শূন্য। Ads Manager-এ attributed orders ও sales আপডেট করো; শুধু এই ডেটা দেখে বিজ্ঞাপন বন্ধ কোরো না।" });
    else if (adSpend > 0 && roas < 2) tips.push({ level: "warn", title: "ROAS পর্যবেক্ষণ দরকার", body: `Recorded ROAS ${roas.toFixed(2)}x। Campaign, audience ও creative আলাদাভাবে যাচাই করো।` });
    if (targetPct < 50) tips.push({ level: "info", title: "Sales Target-এর অগ্রগতি কম", body: `মাসিক Sales Target-এর ${targetPct.toFixed(1)}% অর্জিত। সেরা বিক্রিত পণ্য ও কার্যকর কনটেন্টে ফোকাস করো।` });
    if (!ads.length) tips.push({ level: "info", title: "Ads data যোগ করো", body: "Ads Manager-এ প্রতিদিনের spend, messages ও attributed sales যোগ করলে বিজ্ঞাপনের ফলাফল ভালোভাবে বোঝা যাবে।" });
    if (!posts.length) tips.push({ level: "info", title: "Content performance data যোগ করো", body: "Content Manager-এ পোস্টের reach, engagement ও sales যোগ করো; কোন ধরনের কনটেন্ট কাজ করছে তা বোঝা যাবে।" });
    if (!tips.length) tips.push({ level: "good", title: "প্রাথমিকভাবে সব ঠিক আছে", body: "ডেটা নিয়মিত আপডেট রাখো এবং সাপ্তাহিকভাবে ফলাফল পর্যালোচনা করো।" });
    const summary = `এই মাসে Delivered Sales ${money(sales)}, Ads Spend ${money(adSpend)}, Ads-attributed Sales ${money(adSales)}, Return Rate ${returnRate.toFixed(1)}% এবং Ads বাদে আনুমানিক লাভ ${money(profitBeforeAds)}। Ads খরচ বাদে আনুমানিক লাভ ${money(netAfterAds)}।`;
    return { sales, productCost, overhead, discount, delivery, adSpend, adSales, adOrders, messages, contentReach, engagement, profitBeforeAds, netAfterAds, returnRate, roas, target, budget, targetPct, delivered: delivered.length, returned: returned.length, orderCount: orders.length, tips, summary };
  }, [orders, items, expenses, ads, posts, goal]);

  const runRealAI = async () => {
    if (!supabase) return;
    setAiLoading(true); setError(""); setNotice(""); setAiResult("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) throw new Error("Admin session পাওয়া যায়নি। আবার Login করো।");
      const response = await fetch("/api/ai-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionData.session.access_token}` },
        body: JSON.stringify({ month, metrics: { ...analysis, tips: analysis.tips } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "AI analysis করা যায়নি।");
      setAiResult(result.analysis || "AI কোনো বিশ্লেষণ ফেরত দেয়নি।");
    } catch (err: any) { setError(err.message || "AI analysis-এ সমস্যা হয়েছে।"); }
    finally { setAiLoading(false); }
  };

  const saveReport = async () => {
    if (!supabase) return; setSaving(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("advisor_reports").insert({ report_type: "monthly", period_start: `${month}-01`, period_end: `${nextMonth(month)}-01`, summary: analysis.summary, metrics: { ...analysis, tips: undefined }, recommendations: analysis.tips, data_quality_notes: ["এই রিপোর্ট Supabase-এ থাকা অর্ডার, খরচ, Ads ও Content metrics থেকে নিয়মভিত্তিকভাবে তৈরি।", "Ads-attributed sales কেবল Ads Manager-এ প্রবেশ করানো attribution data; এটি মোট delivered sales-এর সমান নয়।", "অর্ডার item cost বা attribution fields অনুপস্থিত থাকলে লাভ ও ROAS আংশিক হতে পারে."] });
    if (saveError) setError(saveError.message); else { setNotice("মাসিক Advisor Report সংরক্ষণ হয়েছে।"); void load(); }
    setSaving(false);
  };

  return <div style={{ display: "grid", gap: 18 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
      <div><h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 9 }}><Bot size={24} /> AI Business Advisor</h2><p style={{ margin: "5px 0 0", color: "var(--muted,#64748b)" }}>ব্যবসার ডেটা বিশ্লেষণ, সতর্কতা ও পরবর্তী করণীয়</p></div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="month" value={month} onChange={e => setMonth(e.target.value)} style={{ padding: "9px 12px", border: "1px solid #dbe2ea", borderRadius: 9 }} /><button className="btn secondary" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
    </div>
    {error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}
    {loading ? <div className="panel" style={{ padding: 24 }}>Business data বিশ্লেষণ হচ্ছে...</div> : <>
      <div className="panel" style={{ padding: 18, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div><b style={{ display: "flex", alignItems: "center", gap: 8 }}><Bot size={18} /> Real AI Analysis</b><p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 13 }}>OpenAI API দিয়ে এই মাসের ব্যবসার ডেটা বিশ্লেষণ করো। প্রতিবার বাটনে চাপলে API usage হতে পারে।</p></div>
        <button className="btn" onClick={() => void runRealAI()} disabled={aiLoading || loading}><Sparkles size={15} /> {aiLoading ? "AI বিশ্লেষণ করছে..." : "Run Real AI Analysis"}</button>
      </div>
      {aiResult && <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0, display: "flex", gap: 8, alignItems: "center" }}><Sparkles size={18} /> AI Recommendations</h3><div style={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>{aiResult}</div><p style={{ color: "#64748b", fontSize: 12, marginBottom: 0 }}>AI-এর পরামর্শ সিদ্ধান্ত নেওয়ার সহায়ক; অর্ডার, খরচ ও attribution ডেটা যাচাই করে সিদ্ধান্ত নাও।</p></div>}
      <div className="panel" style={{ padding: 18 }}><div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}><Sparkles size={19} /><b>Business Summary</b></div><p style={{ margin: 0, lineHeight: 1.8 }}>{analysis.summary}</p><p style={{ color: "#64748b", fontSize: 12, marginBottom: 0 }}>এটি বর্তমান ডেটার ওপর ভিত্তি করে নিয়মভিত্তিক বিশ্লেষণ; external AI model বা Meta API থেকে live তথ্য আনা হচ্ছে না।</p></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(175px,1fr))", gap: 12 }}>
        {[{ label: "Delivered Sales", value: money(analysis.sales), icon: TrendingUp }, { label: "Estimated Profit after Ads", value: money(analysis.netAfterAds), icon: Target }, { label: "Ads Spend", value: money(analysis.adSpend), icon: Bot }, { label: "Ads ROAS", value: `${analysis.roas.toFixed(2)}x`, icon: TrendingUp }, { label: "Return Rate", value: `${analysis.returnRate.toFixed(1)}%`, icon: AlertTriangle }, { label: "Sales Target Progress", value: `${analysis.targetPct.toFixed(1)}%`, icon: CheckCircle2 }].map(c => <div key={c.label} className="stat-card" style={{ padding: 16 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{c.label}</span><c.icon size={18} /></div><strong style={{ display: "block", fontSize: 21, marginTop: 12 }}>{c.value}</strong></div>)}
      </div>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Sparkles size={18} /> Recommendations & Alerts</h3><div style={{ display: "grid", gap: 10 }}>{analysis.tips.map((tip, idx) => <div key={idx} style={{ padding: 14, borderRadius: 10, border: `1px solid ${tip.level === "warn" ? "#f2d3a0" : tip.level === "good" ? "#b9e4cc" : "#dbe3ee"}`, background: tip.level === "warn" ? "#fffaf0" : tip.level === "good" ? "#f2fbf5" : "#f8fafc" }}><b style={{ display: "flex", alignItems: "center", gap: 7 }}>{tip.level === "warn" ? <AlertTriangle size={16} /> : tip.level === "good" ? <CheckCircle2 size={16} /> : <Sparkles size={16} />}{tip.title}</b><p style={{ margin: "6px 0 0", lineHeight: 1.7 }}>{tip.body}</p></div>)}</div></div>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Data Coverage</h3><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12 }}><div><b>{analysis.orderCount}</b><div style={{ color: "#64748b", fontSize: 13 }}>Orders checked</div></div><div><b>{analysis.returned}</b><div style={{ color: "#64748b", fontSize: 13 }}>Returned orders</div></div><div><b>{money(analysis.overhead)}</b><div style={{ color: "#64748b", fontSize: 13 }}>Overhead expenses</div></div><div><b>{money(analysis.adSales)}</b><div style={{ color: "#64748b", fontSize: 13 }}>Ads-attributed sales</div></div><div><b>{analysis.contentReach.toLocaleString("en-BD")}</b><div style={{ color: "#64748b", fontSize: 13 }}>Content reach recorded</div></div><div><b>{analysis.engagement.toLocaleString("en-BD")}</b><div style={{ color: "#64748b", fontSize: 13 }}>Content engagements</div></div></div><p style={{ fontSize: 12, color: "#64748b", marginBottom: 0 }}>Profit estimate-এ delivered order item cost, discount, delivery/COD, overhead expense এবং Ads spend ধরা হয়েছে। Product purchase/packaging expense বাদ দেওয়া হয়েছে যাতে item cost double-count না হয়।</p></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><span style={{ color: "#64748b", fontSize: 12 }}>রিপোর্টটি advisor_reports টেবিলে সংরক্ষণ করা হবে।</span><button className="btn" onClick={() => void saveReport()} disabled={saving}><Save size={15} /> {saving ? "Saving..." : "Save Monthly Report"}</button></div>
      {history.length > 0 && <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Saved Reports</h3>{history.map(r => <div key={r.id} style={{ padding: "10px 0", borderBottom: "1px solid #e5e7eb" }}><b>{r.period_start} — {r.period_end}</b><p style={{ margin: "5px 0", color: "#64748b", fontSize: 13 }}>{r.summary}</p></div>)}</div>}
    </>}
  </div>;
}
