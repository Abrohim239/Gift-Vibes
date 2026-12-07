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
