"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Bot, RefreshCw, Save, Sparkles, AlertTriangle, CheckCircle2, TrendingUp, Target, Send, MessageCircle, CalendarDays } from "lucide-react";

type Order = { id: string; order_date: string; status: string; discount?: number; delivery_charge?: number; cod_charge?: number };
type Item = { order_id: string; quantity: number; unit_sale_price: number; unit_purchase_cost?: number; unit_packaging_cost?: number; unit_other_cost?: number };
type Expense = { expense_date: string; category: string; amount: number };
type Campaign = { external_campaign_id: string; campaign_name?: string; spend?: number; purchase_value?: number; results?: number; last_synced_at?: string | null };
type PostMetric = { metric_date: string; reach: number; impressions: number; likes: number; comments: number; shares: number; saves: number; messages: number; attributed_orders: number; attributed_sales: number };
type ChatMessage = { role: "user" | "assistant"; content: string };

const money = (n: number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 0 });
const usd = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dhakaDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
function shiftDate(value: string, days: number) { const d = new Date(`${value}T12:00:00+06:00`); d.setDate(d.getDate() + days); return dhakaDate(d); }

export default function BusinessAdvisor() {
  const today = dhakaDate();
  const startDate = shiftDate(today, -29);
  const endExclusive = shiftDate(today, 1);
  const periodLabel = `${startDate} থেকে ${today}`;

  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [posts, setPosts] = useState<PostMetric[]>([]);
  const [goal, setGoal] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reports, setReports] = useState<any[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase connection পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true); setError(""); setNotice("");
    const [o, i, e, c, cp, cm, g, h] = await Promise.all([
      supabase.from("orders").select("id,order_date,status,discount,delivery_charge,cod_charge").gte("order_date", startDate).lt("order_date", endExclusive),
      supabase.from("order_items").select("order_id,quantity,unit_sale_price,unit_purchase_cost,unit_packaging_cost,unit_other_cost"),
      supabase.from("expenses").select("expense_date,category,amount").gte("expense_date", startDate).lt("expense_date", endExclusive),
      supabase.from("ads_campaigns").select("external_campaign_id,campaign_name,spend,purchase_value,results,last_synced_at"),
      supabase.from("content_posts").select("id").gte("published_at", `${startDate}T00:00:00`).lt("published_at", `${endExclusive}T00:00:00`),
      supabase.from("content_metrics").select("metric_date,reach,impressions,likes,comments,shares,saves,messages,attributed_orders,attributed_sales").gte("metric_date", startDate).lt("metric_date", endExclusive),
      supabase.from("business_goals").select("*").eq("goal_month", `${today.slice(0, 7)}-01`).maybeSingle(),
      supabase.from("advisor_reports").select("id,report_type,period_start,period_end,summary,created_at").order("created_at", { ascending: false }).limit(5)
    ]);
    const problem = o.error || i.error || e.error || c.error || cp.error || cm.error || g.error || h.error;
    if (problem) setError(problem.message);
    else { setOrders(o.data || []); setItems(i.data || []); setExpenses(e.data || []); setCampaigns(c.data || []); setPosts(cm.data || []); setGoal(g.data); setReports(h.data || []); }
    setLoading(false);
  }, [startDate, endExclusive, today]);
  useEffect(() => { void load(); }, [load]);

  const analysis = useMemo(() => {
    const delivered = orders.filter(x => x.status === "delivered");
    const returned = orders.filter(x => x.status === "returned");
    const deliveredIds = new Set(delivered.map(x => x.id));
    const deliveredItems = items.filter(x => deliveredIds.has(x.order_id));
    const salesBDT = deliveredItems.reduce((s, x) => s + Number(x.quantity || 0) * Number(x.unit_sale_price || 0), 0);
    const productCostBDT = deliveredItems.reduce((s, x) => s + Number(x.quantity || 0) * (Number(x.unit_purchase_cost || 0) + Number(x.unit_packaging_cost || 0) + Number(x.unit_other_cost || 0)), 0);
    const overheadBDT = expenses.filter(x => !["product purchase", "packaging"].includes(String(x.category || "").trim().toLowerCase())).reduce((s, x) => s + Number(x.amount || 0), 0);
    const discountBDT = delivered.reduce((s, x) => s + Number(x.discount || 0), 0);
    const deliveryBDT = delivered.reduce((s, x) => s + Number(x.delivery_charge || 0) + Number(x.cod_charge || 0), 0);
    // ads_campaigns contains one current Meta Last-30-Days aggregate per campaign.
    const adSpendUSD = campaigns.reduce((s, x) => s + Number(x.spend || 0), 0);
    const purchaseValueUSD = campaigns.reduce((s, x) => s + Number(x.purchase_value || 0), 0);
    const metaResults = campaigns.reduce((s, x) => s + Number(x.results || 0), 0);
    const lastMetaSync = campaigns.map(x => x.last_synced_at).filter(Boolean).sort().at(-1) || null;
    const reach = posts.reduce((s, x) => s + Number(x.reach || 0), 0);
    const engagement = posts.reduce((s, x) => s + Number(x.likes || 0) + Number(x.comments || 0) + Number(x.shares || 0) + Number(x.saves || 0), 0);
    const profitBeforeAdsBDT = salesBDT - productCostBDT - discountBDT - deliveryBDT - overheadBDT;
    const returnRate = orders.length ? returned.length / orders.length * 100 : 0;
    const roas = adSpendUSD > 0 ? purchaseValueUSD / adSpendUSD : 0;
    const targetBDT = Number(goal?.sales_target || 100000);
    const targetProgress = targetBDT > 0 ? salesBDT / targetBDT * 100 : 0;
    const tips: { level: "good" | "warn" | "info"; title: string; body: string }[] = [];
    if (!orders.length) tips.push({ level: "info", title: "অর্ডার ডেটা নেই", body: "গত ৩০ দিনের অর্ডার পাওয়া যায়নি।" });
    if (returnRate > 15) tips.push({ level: "warn", title: "Return Rate বেশি", body: `গত ৩০ দিনে Return Rate ${returnRate.toFixed(1)}%। অর্ডার কনফার্মের আগে ঠিকানা ও ফোন যাচাই করো।` });
    else if (orders.length) tips.push({ level: "good", title: "Return Rate পর্যবেক্ষণে আছে", body: `গত ৩০ দিনে Return Rate ${returnRate.toFixed(1)}%।` });
    if (!campaigns.length) tips.push({ level: "warn", title: "Meta Ads ডেটা নেই", body: "Ads Manager-এ Last 30 Days নির্বাচন করে Sync Ads Data চালাও।" });
    else if (adSpendUSD === 0) tips.push({ level: "warn", title: "Meta Ads Spend শূন্য", body: "Campaign পাওয়া গেছে, কিন্তু Spend শূন্য। Ads Manager-এর Last 30 Days রিপোর্টের সঙ্গে মিলিয়ে দেখো।" });
    if (adSpendUSD > 0 && purchaseValueUSD === 0) tips.push({ level: "info", title: "Purchase attribution পাওয়া যায়নি", body: "Meta Spend আছে, কিন্তু Purchase Value নেই। এটি বিজ্ঞাপন ব্যর্থ—এমন প্রমাণ নয়; attribution setup যাচাই করো।" });
    if (targetProgress < 50) tips.push({ level: "info", title: "Sales Target অগ্রগতি কম", body: `গত ৩০ দিনের Delivered Sales মাসিক লক্ষ্যের ${targetProgress.toFixed(1)}%।` });
    if (!posts.length) tips.push({ level: "info", title: "Content metrics নেই", body: "Content Manager-এর পোস্ট performance metrics update করো।" });
    if (!tips.length) tips.push({ level: "good", title: "প্রাথমিকভাবে সব ঠিক আছে", body: "সাপ্তাহিকভাবে Sales, Return ও Ads ফলাফল পর্যালোচনা করো।" });
    const summary = `গত ৩০ দিনে Delivered Sales ${money(salesBDT)}, Meta Ads Spend ${usd(adSpendUSD)}, Meta Purchase Value ${usd(purchaseValueUSD)}, Meta ROAS ${roas.toFixed(2)}x, Return Rate ${returnRate.toFixed(1)}% এবং Ads বাদে আনুমানিক লাভ ${money(profitBeforeAdsBDT)}।`;
    return { salesBDT, productCostBDT, overheadBDT, discountBDT, deliveryBDT, adSpendUSD, purchaseValueUSD, metaResults, lastMetaSync, reach, engagement, profitBeforeAdsBDT, returnRate, roas, targetBDT, targetProgress, delivered: delivered.length, returned: returned.length, orderCount: orders.length, campaignCount: campaigns.length, tips, summary };
  }, [orders, items, expenses, campaigns, posts, goal]);

  const askAI = async (prompt: string) => {
    if (!supabase || !prompt.trim() || aiLoading) return;
    const userMessage: ChatMessage = { role: "user", content: prompt.trim() };
    const previous = chat.slice(-10);
    const next = [...chat, userMessage];
    setChat(next); setQuestion(""); setAiLoading(true); setError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session?.access_token) throw new Error("Admin session পাওয়া যায়নি। আবার Login করো।");
      const response = await fetch("/api/ai-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ period: periodLabel, question: userMessage.content, history: previous, metrics: { ...analysis, tips: analysis.tips } })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "AI উত্তর দিতে পারেনি।");
      setChat([...next, { role: "assistant", content: result.analysis || "AI কোনো উত্তর ফেরত দেয়নি।" }]);
    } catch (err: any) { setError(err.message || "AI chat-এ সমস্যা হয়েছে।"); }
    finally { setAiLoading(false); }
  };

  const generatePlan = () => void askAI("আমার বর্তমান ব্যবসার ডেটা বিশ্লেষণ করে আগামী ৩০ দিনের বাস্তবসম্মত Action Plan তৈরি করো। সপ্তাহভিত্তিক Sales Target, USD Ads Budget, Campaign Strategy, প্রতিদিনের Content ও CTA, Return Rate কমানোর কাজ, KPI এবং দৈনিক করণীয় দাও। Sales/Profit BDT-তে এবং Meta Ads Spend/Purchase Value USD-তে রাখবে; দুই মুদ্রা যোগ বা বিয়োগ করবে না। কোনো ডেটা না থাকলে অনুমান না করে উল্লেখ করবে।");

  const saveReport = async () => {
    if (!supabase) return;
    setSaving(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("advisor_reports").insert({
      report_type: "monthly", period_start: startDate, period_end: today,
      summary: analysis.summary, metrics: { ...analysis, tips: undefined }, recommendations: analysis.tips,
      data_quality_notes: ["গত ৩০ দিনের Orders, Expenses, Meta Campaign ও Content metrics থেকে তৈরি।", "Sales/Expenses/Profit BDT-তে; Meta Ads Spend ও Purchase Value USD-তে। মুদ্রা মিশিয়ে হিসাব করা হয়নি।", "Meta Ads Campaign Spend Last 30 Days sync snapshot হিসেবে পড়া হয়েছে।"]
    });
    if (saveError) setError(saveError.message);
    else { setNotice("গত ৩০ দিনের Advisor Report সংরক্ষিত হয়েছে।"); void load(); }
    setSaving(false);
  };

  return <div style={{ display: "grid", gap: 18 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
      <div><h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 9 }}><Bot size={24} /> AI Business Advisor</h2><p style={{ margin: "5px 0 0", color: "var(--muted,#64748b)" }}>ব্যবসার ডেটা বিশ্লেষণ, প্রশ্নোত্তর ও পরবর্তী করণীয়</p><p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>Last 30 Days: {periodLabel}</p></div>
      <button className="btn secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Refresh Data</button>
    </div>
    {error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}
    {loading ? <div className="panel" style={{ padding: 24 }}>Business data বিশ্লেষণ হচ্ছে...</div> : <>
      <div className="panel" style={{ padding: 18 }}><b><Sparkles size={18} style={{ verticalAlign: "middle" }} /> Business Summary · Last 30 Days</b><p style={{ lineHeight: 1.8 }}>{analysis.summary}</p><p style={{ color: "#64748b", fontSize: 12, marginBottom: 0 }}>Sales, Expenses ও Profit BDT-তে; Meta Ads Spend ও Purchase Value USD-তে। ভিন্ন মুদ্রা যোগ/বিয়োগ করা হয়নি। {analysis.lastMetaSync ? `সর্বশেষ Meta Sync: ${new Date(analysis.lastMetaSync).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}` : "Meta Sync timestamp পাওয়া যায়নি।"}</p></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(175px,1fr))", gap: 12 }}>
        {[{ label: "Delivered Sales (BDT)", value: money(analysis.salesBDT), icon: TrendingUp }, { label: "Profit before Ads (BDT)", value: money(analysis.profitBeforeAdsBDT), icon: Target }, { label: "Meta Ads Spend (USD)", value: usd(analysis.adSpendUSD), icon: Bot }, { label: "Meta Purchase Value (USD)", value: usd(analysis.purchaseValueUSD), icon: TrendingUp }, { label: "Meta ROAS", value: `${analysis.roas.toFixed(2)}x`, icon: Target }, { label: "Return Rate", value: `${analysis.returnRate.toFixed(1)}%`, icon: AlertTriangle }].map(c => <div key={c.label} className="stat-card" style={{ padding: 16 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{c.label}</span><c.icon size={18} /></div><strong style={{ display: "block", fontSize: 21, marginTop: 12 }}>{c.value}</strong></div>)}
      </div>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Recommendations & Alerts</h3><div style={{ display: "grid", gap: 10 }}>{analysis.tips.map((tip, idx) => <div key={idx} style={{ padding: 14, borderRadius: 10, border: `1px solid ${tip.level === "warn" ? "#f2d3a0" : tip.level === "good" ? "#b9e4cc" : "#dbe3ee"}`, background: tip.level === "warn" ? "#fffaf0" : tip.level === "good" ? "#f2fbf5" : "#f8fafc" }}><b>{tip.level === "warn" ? <AlertTriangle size={16} /> : tip.level === "good" ? <CheckCircle2 size={16} /> : <Sparkles size={16} />} {tip.title}</b><p style={{ margin: "6px 0 0", lineHeight: 1.7 }}>{tip.body}</p></div>)}</div></div>
      <div className="panel" style={{ padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><div><h3 style={{ margin: 0 }}><MessageCircle size={18} style={{ verticalAlign: "middle" }} /> Business AI Chat</h3><p style={{ color: "#64748b", fontSize: 13, margin: "5px 0 0" }}>যেকোনো সময় ব্যবসার অবস্থা, লাভ-ক্ষতি, Ads বা Sales নিয়ে প্রশ্ন করো।</p></div><button className="btn secondary" onClick={generatePlan} disabled={aiLoading}><CalendarDays size={15} /> Generate 30-Day Action Plan</button></div>
        <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
          {chat.length === 0 && <div style={{ padding: 14, borderRadius: 10, background: "#f8fafc", lineHeight: 1.7 }}>উদাহরণ: “আমার ব্যবসা ভালো চলছে নাকি খারাপ?”, “কোন জায়গায় খরচ বেশি?”, “Ads-এর ফলাফল কেমন?”, “লাভ বাড়াতে এখন কী করা উচিত?”</div>}
          {chat.map((m, idx) => <div key={idx} style={{ justifySelf: m.role === "user" ? "end" : "stretch", maxWidth: m.role === "user" ? "85%" : "100%", padding: 13, borderRadius: 12, background: m.role === "user" ? "#ede9fe" : "#f8fafc", lineHeight: 1.75, whiteSpace: "pre-wrap" }}><b style={{ display: "block", fontSize: 12, marginBottom: 4, color: "#64748b" }}>{m.role === "user" ? "তোমার প্রশ্ন" : "Gift Vibes AI Advisor"}</b>{m.content}</div>)}
          {aiLoading && <div style={{ color: "#64748b", fontSize: 13 }}>ব্যবসার ডেটা দেখে উত্তর তৈরি হচ্ছে...</div>}
        </div>
        <form onSubmit={e => { e.preventDefault(); void askAI(question); }} style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}><input value={question} onChange={e => setQuestion(e.target.value)} placeholder="যেমন: আমার ব্যবসা ভালো চলছে নাকি খারাপ?" disabled={aiLoading} style={{ flex: "1 1 260px", minWidth: 0, padding: "12px 14px", border: "1px solid #dbe2ea", borderRadius: 10 }} /><button className="btn" type="submit" disabled={aiLoading || !question.trim()}><Send size={15} /> Ask</button></form>
        <p style={{ color: "#64748b", fontSize: 11, marginBottom: 0 }}>AI বর্তমান Last 30 Days ডেটা ব্যবহার করবে। নতুন ডেটা এলে Refresh Data চাপো। AI উত্তর সিদ্ধান্তের সহায়ক; গুরুত্বপূর্ণ হিসাব যাচাই করো।</p>
      </div>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Data Coverage</h3><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12 }}><div><b>{analysis.orderCount}</b><div>Orders checked</div></div><div><b>{analysis.returned}</b><div>Returned orders</div></div><div><b>{money(analysis.overheadBDT)}</b><div>Overhead expenses (BDT)</div></div><div><b>{usd(analysis.adSpendUSD)}</b><div>Meta Ad Spend (USD)</div></div><div><b>{analysis.reach.toLocaleString("en-BD")}</b><div>Content reach</div></div><div><b>{analysis.engagement.toLocaleString("en-BD")}</b><div>Content engagements</div></div></div></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><span style={{ color: "#64748b", fontSize: 12 }}>রিপোর্টটি advisor_reports টেবিলে সংরক্ষণ হবে।</span><button className="btn" onClick={() => void saveReport()} disabled={saving}><Save size={15} /> {saving ? "Saving..." : "Save Last 30 Days Report"}</button></div>
      {reports.length > 0 && <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Saved Reports</h3>{reports.map(r => <div key={r.id} style={{ padding: "10px 0", borderBottom: "1px solid #e5e7eb" }}><b>{r.period_start} — {r.period_end}</b><p style={{ margin: "5px 0", color: "#64748b", fontSize: 13 }}>{r.summary}</p></div>)}</div>}
    </>}
  </div>;
}
