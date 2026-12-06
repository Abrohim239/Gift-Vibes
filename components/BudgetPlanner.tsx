"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { RefreshCw, Save, Target, Wallet, ShoppingBag, Megaphone } from "lucide-react";

type Goal = { id?: string; goal_month: string; sales_target: number; ads_budget: number; order_target: number | null; return_rate_target: number | null; notes: string | null };
type Order = { id: string; order_date: string; status: string };
type Item = { order_id: string; quantity: number; unit_sale_price: number };
type Metric = { report_date: string; spend: number };
const monthNow = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7);
const money = (n: number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 0 });
const defaultGoal = (month: string): Goal => ({ goal_month: `${month}-01`, sales_target: 100000, ads_budget: 15000, order_target: 0, return_rate_target: 0, notes: "" });

export default function BudgetPlanner() {
  const [month, setMonth] = useState(monthNow());
  const [goal, setGoal] = useState<Goal>(defaultGoal(monthNow()));
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase connection পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true); setError(""); setNotice("");
    const firstDay = `${month}-01`;
    const [year, monthNumber] = month.split("-").map(Number);
    const nextMonth = monthNumber === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
    const [g, o, i, a] = await Promise.all([
      supabase.from("business_goals").select("*").eq("goal_month", firstDay).maybeSingle(),
      supabase.from("orders").select("id,order_date,status").gte("order_date", firstDay).lt("order_date", nextMonth),
      supabase.from("order_items").select("order_id,quantity,unit_sale_price"),
      supabase.from("ad_daily_metrics").select("report_date,spend").gte("report_date", firstDay).lt("report_date", nextMonth)
    ]);
    const problem = g.error || o.error || i.error || a.error;
    if (problem) setError(problem.message);
    else {
      setGoal(g.data ? { ...g.data, notes: g.data.notes || "" } as Goal : defaultGoal(month));
      setOrders((o.data || []) as Order[]); setItems((i.data || []) as Item[]); setMetrics((a.data || []) as Metric[]);
    }
    setLoading(false);
  }, [month]);
  useEffect(() => { void load(); }, [load]);

  const actual = useMemo(() => {
    const delivered = orders.filter(o => o.status === "delivered");
    const deliveredIds = new Set(delivered.map(o => o.id));
    const sales = items.filter(i => deliveredIds.has(i.order_id)).reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_sale_price || 0), 0);
    const spend = metrics.reduce((s, m) => s + Number(m.spend || 0), 0);
    const returned = orders.filter(o => o.status === "returned").length;
    const returnRate = orders.length ? returned / orders.length * 100 : 0;
    return { sales, spend, delivered: delivered.length, orderCount: orders.length, returned, returnRate };
  }, [orders, items, metrics]);

  const save = async () => {
    if (!supabase) return;
    setSaving(true); setError(""); setNotice("");
    const payload = { goal_month: `${month}-01`, sales_target: Number(goal.sales_target || 0), ads_budget: Number(goal.ads_budget || 0), order_target: Number(goal.order_target || 0) || null, return_rate_target: Number(goal.return_rate_target || 0) || null, notes: goal.notes || null };
    const { error: saveError } = await supabase.from("business_goals").upsert(payload, { onConflict: "goal_month" });
    if (saveError) setError(saveError.message); else setNotice("এই মাসের Budget ও Target সংরক্ষণ হয়েছে।");
    setSaving(false);
  };

  const salesProgress = Number(goal.sales_target) > 0 ? actual.sales / Number(goal.sales_target) * 100 : 0;
  const adsRemaining = Number(goal.ads_budget || 0) - actual.spend;
  const Field = ({ label, value, onChange, type = "number", step }: { label: string; value: any; onChange: (v: string) => void; type?: string; step?: string }) => <label style={{ display: "grid", gap: 6, fontSize: 13, color: "#475569" }}>{label}<input type={type} step={step} value={value ?? ""} onChange={e => onChange(e.target.value)} style={{ width: "100%", padding: "10px 12px", border: "1px solid #dbe2ea", borderRadius: 9, background: "white", color: "#0f172a" }} /></label>;

  return <div style={{ display: "grid", gap: 18 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><h2 style={{ margin: 0 }}>Budget Planner</h2><p style={{ margin: "5px 0 0", color: "var(--muted,#64748b)" }}>মাসিক Sales Target, Ads Budget ও বাস্তব অগ্রগতি পরিকল্পনা করো</p></div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}><input aria-label="Select month" type="month" value={month} onChange={e => setMonth(e.target.value)} style={{ padding: "9px 12px", border: "1px solid #dbe2ea", borderRadius: 9 }} /><button className="btn secondary" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
    </div>
    {error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}
    {loading ? <div className="panel" style={{ padding: 24 }}>Budget data লোড হচ্ছে...</div> : <>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Monthly Plan</h3><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 14 }}>
        <Field label="Monthly Sales Target (৳)" value={goal.sales_target} onChange={v => setGoal(p => ({ ...p, sales_target: Number(v) }))} />
        <Field label="Monthly Ads Budget (৳)" value={goal.ads_budget} onChange={v => setGoal(p => ({ ...p, ads_budget: Number(v) }))} />
        <Field label="Order Target (সংখ্যা)" value={goal.order_target || ""} onChange={v => setGoal(p => ({ ...p, order_target: Number(v) }))} />
        <Field label="Return Rate Target (%)" value={goal.return_rate_target || ""} step="0.1" onChange={v => setGoal(p => ({ ...p, return_rate_target: Number(v) }))} />
      </div><label style={{ display: "grid", gap: 6, marginTop: 14, fontSize: 13, color: "#475569" }}>Notes<textarea value={goal.notes || ""} onChange={e => setGoal(p => ({ ...p, notes: e.target.value }))} rows={3} placeholder="এই মাসের পরিকল্পনা বা গুরুত্বপূর্ণ নোট..." style={{ width: "100%", padding: 11, border: "1px solid #dbe2ea", borderRadius: 9 }} /></label><div style={{ marginTop: 14 }}><button className="btn" onClick={() => void save()} disabled={saving}><Save size={15} /> {saving ? "Saving..." : "Save Monthly Plan"}</button></div></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        {[{ label: "Delivered Sales", value: money(actual.sales), icon: ShoppingBag }, { label: "Sales Target Progress", value: `${salesProgress.toFixed(1)}%`, icon: Target }, { label: "Ads Spend", value: money(actual.spend), icon: Megaphone }, { label: "Ads Budget Remaining", value: money(adsRemaining), icon: Wallet }, { label: "Delivered Orders", value: String(actual.delivered), icon: ShoppingBag }, { label: "Return Rate", value: `${actual.returnRate.toFixed(1)}%`, icon: Target }].map(c => <div key={c.label} className="stat-card" style={{ padding: 16 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{c.label}</span><c.icon size={18} /></div><strong style={{ display: "block", fontSize: 22, marginTop: 12 }}>{c.value}</strong></div>)}
      </div>
      <div className="panel" style={{ padding: 18 }}><h3 style={{ marginTop: 0 }}>Plan vs Actual</h3><div style={{ display: "grid", gap: 16 }}>
        <div><div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 7 }}><b>Sales target</b><span>{money(actual.sales)} / {money(Number(goal.sales_target || 0))}</span></div><div style={{ height: 11, background: "#e2e8f0", borderRadius: 20, overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, Math.max(0, salesProgress))}%`, background: "#16a34a", borderRadius: 20 }} /></div></div>
        <div><div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 7 }}><b>Ads budget used</b><span>{money(actual.spend)} / {money(Number(goal.ads_budget || 0))}</span></div><div style={{ height: 11, background: "#e2e8f0", borderRadius: 20, overflow: "hidden" }}><div style={{ height: "100%", width: `${Number(goal.ads_budget) > 0 ? Math.min(100, actual.spend / Number(goal.ads_budget) * 100) : 0}%`, background: adsRemaining < 0 ? "#dc2626" : "#2563eb", borderRadius: 20 }} /></div></div>
      </div><p style={{ fontSize: 12, color: "#64748b", marginBottom: 0 }}>অগ্রগতি হিসাব করা হয়েছে নির্বাচিত মাসের delivered orders এবং Ads Manager-এর manual/API metrics থেকে। Budget remaining ঋণাত্মক হলে নির্ধারিত Ads Budget অতিক্রম করেছে।</p></div>
    </>}
  </div>;
}
