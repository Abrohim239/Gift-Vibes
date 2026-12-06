"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { RefreshCw, TrendingUp, ShoppingBag, RotateCcw, Wallet, Megaphone } from "lucide-react";

type Order = { id: string; order_date: string; status: string; discount?: number; delivery_charge?: number; cod_charge?: number; return_courier_loss?: number };
type Item = { order_id: string; quantity: number; unit_sale_price: number; unit_purchase_cost: number; unit_packaging_cost: number; unit_other_cost: number };
type Expense = { expense_date: string; category: string; amount: number };
type Metric = { report_date: string; spend: number; attributed_sales: number; attributed_orders: number; messages: number; clicks: number; impressions: number };
const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0,7);
const money = (n:number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });

export default function BusinessAnalytics() {
  const [month,setMonth] = useState(thisMonth());
  const [orders,setOrders] = useState<Order[]>([]);
  const [items,setItems] = useState<Item[]>([]);
  const [expenses,setExpenses] = useState<Expense[]>([]);
  const [metrics,setMetrics] = useState<Metric[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase connection পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true); setError("");
    const [o,i,e,a] = await Promise.all([
      supabase.from("orders").select("id,order_date,status,discount,delivery_charge,cod_charge,return_courier_loss"),
      supabase.from("order_items").select("order_id,quantity,unit_sale_price,unit_purchase_cost,unit_packaging_cost,unit_other_cost"),
      supabase.from("expenses").select("expense_date,category,amount"),
      supabase.from("ad_daily_metrics").select("report_date,spend,attributed_sales,attributed_orders,messages,clicks,impressions")
    ]);
    const issue = o.error || i.error || e.error || a.error;
    if (issue) setError(issue.message);
    else { setOrders((o.data||[]) as Order[]); setItems((i.data||[]) as Item[]); setExpenses((e.data||[]) as Expense[]); setMetrics((a.data||[]) as Metric[]); }
    setLoading(false);
  },[]);
  useEffect(()=>{ void load(); },[load]);
  const data = useMemo(()=>{
    const monthOrders=orders.filter(x=>(x.order_date||"").slice(0,7)===month);
    const delivered=monthOrders.filter(x=>x.status==="delivered");
    const returned=monthOrders.filter(x=>x.status==="returned");
    const monthItems=items.filter(i=>delivered.some(o=>o.id===i.order_id));
    const sales=monthItems.reduce((s,i)=>s+Number(i.quantity||0)*Number(i.unit_sale_price||0),0);
    const productCost=monthItems.reduce((s,i)=>s+Number(i.quantity||0)*(Number(i.unit_purchase_cost||0)+Number(i.unit_packaging_cost||0)+Number(i.unit_other_cost||0)),0);
    const discounts=delivered.reduce((s,o)=>s+Number(o.discount||0),0);
    const delivery=delivered.reduce((s,o)=>s+Number(o.delivery_charge||0)+Number(o.cod_charge||0),0);
    const returnLoss=returned.reduce((s,o)=>s+Number(o.return_courier_loss||0),0);
    const monthExpenses=expenses.filter(e=>(e.expense_date||"").slice(0,7)===month && !["product purchase","packaging"].includes(String(e.category||"").trim().toLowerCase()));
    const overhead=monthExpenses.reduce((s,e)=>s+Number(e.amount||0),0);
    const ads=metrics.filter(m=>(m.report_date||"").slice(0,7)===month);
    const spend=ads.reduce((s,m)=>s+Number(m.spend||0),0);
    const attributed=ads.reduce((s,m)=>s+Number(m.attributed_sales||0),0);
    const adOrders=ads.reduce((s,m)=>s+Number(m.attributed_orders||0),0);
    const messages=ads.reduce((s,m)=>s+Number(m.messages||0),0);
    const clicks=ads.reduce((s,m)=>s+Number(m.clicks||0),0);
    const impressions=ads.reduce((s,m)=>s+Number(m.impressions||0),0);
    const profit=sales-productCost-discounts-delivery-overhead-returnLoss-spend;
    return {sales,productCost,discounts,delivery,returnLoss,overhead,spend,attributed,adOrders,messages,clicks,impressions,profit,deliveredCount:delivered.length,returnedCount:returned.length,orderCount:monthOrders.length,roas:spend?attributed/spend:0,netMargin:sales?(profit/sales)*100:0};
  },[orders,items,expenses,metrics,month]);
  const cards=[
    {label:"Delivered Sales",value:money(data.sales),icon:ShoppingBag},
    {label:"Net Profit (after Ads)",value:money(data.profit),icon:TrendingUp},
    {label:"Ad Spend",value:money(data.spend),icon:Megaphone},
    {label:"ROAS (Attributed Sales ÷ Spend)",value:data.roas.toFixed(2)+"x",icon:TrendingUp},
    {label:"Returned Orders",value:String(data.returnedCount),icon:RotateCcw},
    {label:"Overhead Expenses",value:money(data.overhead),icon:Wallet}
  ];
  return <div style={{display:"grid",gap:18}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
      <div><h2 style={{margin:0}}>Business Analytics</h2><p style={{margin:"5px 0 0",color:"var(--muted,#64748b)"}}>Sales, returns, advertising ও profit-এর মাসিক বিশ্লেষণ</p></div>
      <div style={{display:"flex",gap:8,alignItems:"center"}}><input aria-label="Select month" type="month" value={month} onChange={e=>setMonth(e.target.value)} style={{padding:"9px 12px",border:"1px solid #dbe2ea",borderRadius:9}}/><button className="btn secondary" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></div>
    </div>
    {error && <div className="alert error">{error}</div>}
    {loading ? <div className="panel" style={{padding:24}}>Analytics data লোড হচ্ছে...</div> : <>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
        {cards.map(c=><div key={c.label} className="stat-card" style={{padding:16}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><span>{c.label}</span><c.icon size={18}/></div><strong style={{display:"block",fontSize:22,marginTop:12}}>{c.value}</strong></div>)}
      </div>
      <div className="panel" style={{padding:18}}><h3 style={{marginTop:0}}>Sales & Profit Breakdown</h3>
        {[['Product cost',data.productCost],['Discounts',data.discounts],['Delivery + COD charges',data.delivery],['Overhead expenses',data.overhead],['Returned courier loss',data.returnLoss],['Advertising spend',data.spend]].map(([label,val])=><div key={String(label)} style={{display:"flex",justifyContent:"space-between",padding:"9px 0",borderBottom:"1px solid #edf0f4"}}><span>{label}</span><b>{money(Number(val))}</b></div>)}
        <div style={{display:"flex",justifyContent:"space-between",paddingTop:14,fontSize:18}}><strong>Estimated Net Profit / Loss</strong><strong style={{color:data.profit<0?"#dc2626":"#15803d"}}>{money(data.profit)}</strong></div>
        <p style={{fontSize:12,color:"#64748b",marginBottom:0}}>হিসাব: Delivered sales − product cost − discount − delivery/COD − overhead − returned courier loss − ad spend. Product Purchase ও Packaging expense category পুনরায় যোগ করা হয়নি।</p>
      </div>
      <div className="panel" style={{padding:18}}><h3 style={{marginTop:0}}>Sales & Advertising Performance</h3>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:16}}>
          {[['Total Orders',data.orderCount],['Delivered Orders',data.deliveredCount],['Ad-attributed Orders',data.adOrders],['Ad Messages',data.messages],['Ad Clicks',data.clicks],['Impressions',data.impressions],['Attributed Sales',money(data.attributed)],['Net Margin',data.netMargin.toFixed(1)+'%']].map(([l,v])=><div key={String(l)}><div style={{fontSize:12,color:"#64748b"}}>{l}</div><b style={{fontSize:19}}>{v}</b></div>)}
        </div>
      </div>
      <div className="panel" style={{padding:16,fontSize:13,color:"#64748b"}}>নোট: ROAS হিসাব করা হয়েছে Ads Manager-এ দেওয়া attributed sales দিয়ে। এটি অর্ডারের মোট বিক্রির সমান নাও হতে পারে। Ads Manager-এ ডেটা না থাকলে ROAS 0.00x দেখাবে। এই রিপোর্ট নির্বাচিত মাসের তথ্যের ওপর নির্ভরশীল।</div>
    </>}
  </div>;
}
