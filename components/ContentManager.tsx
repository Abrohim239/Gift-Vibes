"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Plus, RefreshCw, FileText, Eye, Heart, MessageCircle, ShoppingBag, Trash2 } from "lucide-react";

type Post = {
  id: string; platform: string; post_type: string; title: string; content_url: string | null;
  content_pillar: string | null; published_at: string | null; status: string; notes: string | null;
};
type Metric = {
  id: string; post_id: string; metric_date: string; source: string; reach: number; impressions: number;
  likes: number; comments: number; shares: number; saves: number; clicks: number; messages: number;
  attributed_orders: number; attributed_sales: number; notes: string | null;
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const money = (n: number) => "৳" + Number(n || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });
const emptyPost = { title: "", platform: "Facebook", post_type: "post", content_url: "", content_pillar: "Product Promotion", published_at: today(), status: "published", notes: "" };
const emptyMetric = { post_id: "", metric_date: today(), reach: "0", impressions: "0", likes: "0", comments: "0", shares: "0", saves: "0", clicks: "0", messages: "0", attributed_orders: "0", attributed_sales: "0", notes: "" };

export default function ContentManager() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [postForm, setPostForm] = useState(emptyPost);
  const [metricForm, setMetricForm] = useState(emptyMetric);
  const [showPost, setShowPost] = useState(false);
  const [showMetric, setShowMetric] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [selectedInsightsId, setSelectedInsightsId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setBusy(true); setError("");
    const [p, m] = await Promise.all([
      supabase.from("content_posts").select("*").order("created_at", { ascending: false }),
      supabase.from("content_metrics").select("*").order("metric_date", { ascending: false })
    ]);
    if (p.error || m.error) setError((p.error || m.error)!.message);
    else { setPosts((p.data || []) as Post[]); setMetrics((m.data || []) as Metric[]); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function syncFacebook() {
    if (!supabase) return;
    setSyncBusy(true); setError(""); setNotice("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        setError("Facebook Sync করতে Admin হিসেবে Login করতে হবে।");
        return;
      }
      const response = await fetch("/api/facebook-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ limit: 25 }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result?.error || "Facebook Sync সম্পন্ন হয়নি।");
        return;
      }
      const warningText = Array.isArray(result.warnings) && result.warnings.length
        ? ` কিছু পোস্টের Insights পাওয়া যায়নি: ${result.warnings.slice(0, 2).join(" | ")}`
        : "";
      setNotice(`Facebook Sync সম্পন্ন: ${result.imported}টি নতুন পোস্ট, ${result.updated}টি আপডেট, ${result.metricsSaved}টি Metrics সংরক্ষিত হয়েছে।${warningText}`);
      await load();
    } catch (err: any) {
      setError(err?.message || "Facebook Sync-এ সমস্যা হয়েছে।");
    } finally {
      setSyncBusy(false);
    }
  }

  const monthMetrics = useMemo(() => metrics.filter(x => (x.metric_date || "").slice(0, 7) === month), [metrics, month]);
  const totals = useMemo(() => monthMetrics.reduce((a, x) => ({
    reach: a.reach + Number(x.reach || 0), impressions: a.impressions + Number(x.impressions || 0),
    engagement: a.engagement + Number(x.likes || 0) + Number(x.comments || 0) + Number(x.shares || 0) + Number(x.saves || 0),
    messages: a.messages + Number(x.messages || 0), orders: a.orders + Number(x.attributed_orders || 0),
    sales: a.sales + Number(x.attributed_sales || 0), clicks: a.clicks + Number(x.clicks || 0)
  }), { reach: 0, impressions: 0, engagement: 0, messages: 0, orders: 0, sales: 0, clicks: 0 }), [monthMetrics]);

  async function addPost(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("content_posts").insert({
      platform: postForm.platform, post_type: postForm.post_type, title: postForm.title.trim(),
      content_url: postForm.content_url || null, content_pillar: postForm.content_pillar || null,
      published_at: postForm.published_at ? postForm.published_at + "T12:00:00+06:00" : null,
      status: postForm.status, notes: postForm.notes || null
    });
    if (error) setError(error.message);
    else { setNotice("কনটেন্ট যোগ হয়েছে।"); setPostForm(emptyPost); setShowPost(false); await load(); }
    setBusy(false);
  }
  async function addMetric(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const payload = { post_id: metricForm.post_id, metric_date: metricForm.metric_date, source: "manual",
      reach: Number(metricForm.reach || 0), impressions: Number(metricForm.impressions || 0),
      likes: Number(metricForm.likes || 0), comments: Number(metricForm.comments || 0), shares: Number(metricForm.shares || 0),
      saves: Number(metricForm.saves || 0), clicks: Number(metricForm.clicks || 0), messages: Number(metricForm.messages || 0),
      attributed_orders: Number(metricForm.attributed_orders || 0), attributed_sales: Number(metricForm.attributed_sales || 0), notes: metricForm.notes || null };
    const { error } = await supabase.from("content_metrics").insert(payload);
    if (error) setError(error.message);
    else { setNotice("কনটেন্টের পারফরম্যান্স সংরক্ষণ হয়েছে।"); setMetricForm(emptyMetric); setShowMetric(false); await load(); }
    setBusy(false);
  }
  async function deletePost(id: string) {
    if (!supabase || !window.confirm("এই কনটেন্টটি মুছে ফেলতে চান? এর Metrics-ও মুছে যাবে।")) return;
    setBusy(true); const { error } = await supabase.from("content_posts").delete().eq("id", id);
    if (error) setError(error.message); else { setNotice("কনটেন্ট মুছে ফেলা হয়েছে।"); await load(); }
    setBusy(false);
  }

  const inputStyle: React.CSSProperties = { width: "100%", padding: 10, border: "1px solid #ddd", borderRadius: 8, background: "white" };
  const field = (label: string, value: string, onChange: (v: string) => void, type = "text", required = false) => <label className="field" key={label}><span>{label}</span><input style={inputStyle} type={type} value={value} onChange={e => onChange(e.target.value)} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "1" : undefined}/></label>;
  const stat = (title: string, value: string, detail: string, icon: React.ReactNode) => <div className="stat-card" key={title}><div className="stat-icon purple">{icon}</div><span className="stat-title">{title}</span><strong className="stat-value">{value}</strong><small>{detail}</small></div>;
  const updatePost = (key: keyof typeof emptyPost, value: string) => setPostForm(old => ({ ...old, [key]: value }));
  const updateMetric = (key: keyof typeof emptyMetric, value: string) => setMetricForm(old => ({ ...old, [key]: value }));

  return <>
    <div className="section-heading"><div><h3><FileText size={18}/> Content Manager</h3><p>Facebook পোস্ট, Reels ও কনটেন্টের ফলাফল সংরক্ষণ ও বিশ্লেষণ করুন</p></div><div className="row-actions"><input type="month" value={month} onChange={e => setMonth(e.target.value)} style={inputStyle}/><button className="btn secondary" onClick={() => void syncFacebook()} disabled={busy || syncBusy}><RefreshCw size={15}/> {syncBusy ? "Syncing..." : "Sync Facebook"}</button><button className="btn secondary" onClick={() => void load()} disabled={busy || syncBusy}><RefreshCw size={15}/> Refresh</button></div></div>
    {error && <div className="alert error">{error}</div>}{notice && <div className="notice">{notice}</div>}
    <div className="stats-grid">
      {stat("Published Content", String(posts.filter(p => p.status === "published").length), "মোট Published content", <FileText size={18}/>)}
      {stat("Total Reach", totals.reach.toLocaleString(), `${month} total`, <Eye size={18}/>)}
      {stat("Engagement", totals.engagement.toLocaleString(), "Likes + Comments + Shares + Saves", <Heart size={18}/>)}
      {stat("Messages", totals.messages.toLocaleString(), "কনটেন্ট থেকে পাওয়া মেসেজ", <MessageCircle size={18}/>)}
      {stat("Attributed Orders", totals.orders.toLocaleString(), `${totals.clicks.toLocaleString()} clicks`, <ShoppingBag size={18}/>)}
      {stat("Attributed Sales", money(totals.sales), "কনটেন্ট থেকে রিপোর্ট করা বিক্রি", <ShoppingBag size={18}/>)}
    </div>
    <div className="panel" style={{ marginBottom: 18 }}><div className="panel-title"><div><h3>Content Actions</h3><p>নতুন পোস্ট যোগ করুন অথবা পারফরম্যান্স লিখুন</p></div><div className="row-actions"><button className="btn secondary" onClick={() => { setShowMetric(v => !v); setShowPost(false); }}><Plus size={15}/> Add Metrics</button><button className="btn primary" onClick={() => { setShowPost(v => !v); setShowMetric(false); }}><Plus size={15}/> Add Content</button></div></div>
      {showPost && <form onSubmit={addPost} className="form-grid">
        {field("Content Title", postForm.title, v => updatePost("title", v), "text", true)}
        <label className="field"><span>Platform</span><select style={inputStyle} value={postForm.platform} onChange={e => updatePost("platform", e.target.value)}><option>Facebook</option><option>Instagram</option><option>TikTok</option><option>YouTube</option></select></label>
        <label className="field"><span>Content Type</span><select style={inputStyle} value={postForm.post_type} onChange={e => updatePost("post_type", e.target.value)}>{["post","reel","story","video","live","other"].map(x => <option key={x} value={x}>{x.toUpperCase()}</option>)}</select></label>
        <label className="field"><span>Content Pillar</span><select style={inputStyle} value={postForm.content_pillar} onChange={e => updatePost("content_pillar", e.target.value)}>{["Product Promotion","Engagement","Customer Review","Educational","Offer/Campaign","Behind the Scenes","Brand Awareness","Other"].map(x => <option key={x}>{x}</option>)}</select></label>
        {field("Published Date", postForm.published_at, v => updatePost("published_at", v), "date")}
        {field("Content URL (optional)", postForm.content_url, v => updatePost("content_url", v), "url")}
        <label className="field"><span>Status</span><select style={inputStyle} value={postForm.status} onChange={e => updatePost("status", e.target.value)}><option value="published">Published</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option></select></label>
        <label className="field"><span>Notes</span><input style={inputStyle} value={postForm.notes} onChange={e => updatePost("notes", e.target.value)}/></label>
        <div className="form-actions"><button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save Content"}</button><button className="btn secondary" type="button" onClick={() => setShowPost(false)}>Cancel</button></div>
      </form>}
      {showMetric && <form onSubmit={addMetric} className="form-grid">
        <label className="field"><span>Select Content</span><select style={inputStyle} required value={metricForm.post_id} onChange={e => updateMetric("post_id", e.target.value)}><option value="">Select a post/reel</option>{posts.map(p => <option key={p.id} value={p.id}>{p.title} ({p.post_type})</option>)}</select></label>
        {field("Metric Date", metricForm.metric_date, v => updateMetric("metric_date", v), "date", true)}
        {field("Reach", metricForm.reach, v => updateMetric("reach", v), "number")}{field("Impressions", metricForm.impressions, v => updateMetric("impressions", v), "number")}
        {field("Likes", metricForm.likes, v => updateMetric("likes", v), "number")}{field("Comments", metricForm.comments, v => updateMetric("comments", v), "number")}
        {field("Shares", metricForm.shares, v => updateMetric("shares", v), "number")}{field("Saves", metricForm.saves, v => updateMetric("saves", v), "number")}
        {field("Clicks", metricForm.clicks, v => updateMetric("clicks", v), "number")}{field("Messages", metricForm.messages, v => updateMetric("messages", v), "number")}
        {field("Attributed Orders", metricForm.attributed_orders, v => updateMetric("attributed_orders", v), "number")}{field("Attributed Sales (৳)", metricForm.attributed_sales, v => updateMetric("attributed_sales", v), "number")}
        <label className="field"><span>Notes</span><input style={inputStyle} value={metricForm.notes} onChange={e => updateMetric("notes", e.target.value)}/></label>
        <div className="form-actions"><button className="btn primary" disabled={busy || !posts.length} type="submit">{busy ? "Saving..." : "Save Metrics"}</button><button className="btn secondary" type="button" onClick={() => setShowMetric(false)}>Cancel</button></div>
      </form>}
    </div>
    <div className="panel"><div className="panel-title"><div><h3>Content Library</h3><p>{posts.length}টি কনটেন্ট রেকর্ড</p></div></div>
      {!posts.length ? <div className="empty-state">এখনো কোনো কনটেন্ট যোগ করা হয়নি। Add Content দিয়ে শুরু করুন।</div> : <div className="table-wrap"><table><thead><tr><th>Content</th><th>Platform / Type</th><th>Pillar</th><th>Published</th><th>Status</th><th>Metrics</th><th>Action</th></tr></thead><tbody>{posts.map(p => { const pm = metrics.filter(m => m.post_id === p.id).sort((a,b) => (b.metric_date || "").localeCompare(a.metric_date || "")); const latest = pm[0]; return <tr key={p.id}><td><strong>{p.title}</strong>{p.content_url && <div><a href={p.content_url} target="_blank" rel="noreferrer">Open content</a></div>}</td><td>{p.platform} / {p.post_type}</td><td>{p.content_pillar || "—"}</td><td>{p.published_at ? new Date(p.published_at).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" }) : "—"}</td><td><span className="status">{p.status}</span></td><td>{pm.length} report(s), {Number(latest?.reach || 0).toLocaleString()} latest reach</td><td><div className="row-actions"><button className="btn secondary small" onClick={() => setSelectedInsightsId(p.id)}><Eye size={14}/> View Insights</button><button className="btn danger small" onClick={() => void deletePost(p.id)} disabled={busy}><Trash2 size={14}/></button></div></td></tr>; })}</tbody></table></div>}
    </div>
    {selectedInsightsId && (() => { const selectedPost = posts.find(p => p.id === selectedInsightsId); const postMetrics = metrics.filter(m => m.post_id === selectedInsightsId).sort((a,b) => (b.metric_date || "").localeCompare(a.metric_date || "")); const latest = postMetrics[0]; return <div role="dialog" aria-modal="true" aria-label="Post insights" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(20,15,30,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={() => setSelectedInsightsId(null)}><div className="panel" style={{ width: "min(760px, 100%)", maxHeight: "85vh", overflowY: "auto", background: "#fff", boxShadow: "0 20px 60px rgba(0,0,0,.2)" }} onClick={e => e.stopPropagation()}><div className="panel-title"><div><h3>Post Insights</h3><p>{selectedPost?.title || "Selected post"}</p></div><button className="btn secondary small" onClick={() => setSelectedInsightsId(null)}>Close</button></div>{selectedPost?.content_url && <p><a href={selectedPost.content_url} target="_blank" rel="noreferrer">Open Facebook content</a></p>}{!latest ? <div className="empty-state">এই পোস্টের জন্য এখনো কোনো Metrics সংরক্ষিত নেই।</div> : <><p style={{ color: "#666", fontSize: 13, marginBottom: 12 }}>সর্বশেষ রিপোর্ট: {latest.metric_date} · Source: {latest.source}</p><div className="stats-grid">{stat("Reach", Number(latest.reach || 0).toLocaleString(), "Distinct people reached", <Eye size={18}/>)}{stat("Impressions / Views", Number(latest.impressions || 0).toLocaleString(), "Saved in impressions field", <Eye size={18}/>)}{stat("Likes", Number(latest.likes || 0).toLocaleString(), "Post likes", <Heart size={18}/>)}{stat("Comments", Number(latest.comments || 0).toLocaleString(), "Post comments", <MessageCircle size={18}/>)}{stat("Shares", Number(latest.shares || 0).toLocaleString(), "Post shares", <ShoppingBag size={18}/>)}{stat("Clicks", Number(latest.clicks || 0).toLocaleString(), "Recorded clicks", <Eye size={18}/>)}</div>{latest.notes && <p style={{ color: "#777", fontSize: 12, marginTop: 12 }}>Note: {latest.notes}</p>}</>}{postMetrics.length > 1 && <div style={{ marginTop: 18 }}><h4>রিপোর্টের ইতিহাস</h4><div className="table-wrap"><table><thead><tr><th>Date</th><th>Source</th><th>Reach</th><th>Impressions / Views</th></tr></thead><tbody>{postMetrics.map(m => <tr key={m.id}><td>{m.metric_date}</td><td>{m.source}</td><td>{Number(m.reach || 0).toLocaleString()}</td><td>{Number(m.impressions || 0).toLocaleString()}</td></tr>)}</tbody></table></div></div>}</div></div>; })()}
    <p style={{ color: "#777", fontSize: 12, marginTop: 12 }}>Facebook Sync বাটনে ক্লিক করলে Meta থেকে সাম্প্রতিক ২৫টি পোস্ট এবং API-তে উপলব্ধ মৌলিক Metrics আনা হবে। Reach আলাদাভাবে পাওয়া না গেলে ০ রাখা হবে; Impressions ফিল্ডে post_media_view সংরক্ষিত হয়। View Insights-এ সর্বশেষ সংরক্ষিত রিপোর্ট দেখানো হয়। Manual Entry আগের মতোই চালু আছে।</p>
  </>;
}
