import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GRAPH_VERSION = "v27.0";

function todayDhaka() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function graphGet(path: string, pageToken: string) {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  url.searchParams.set("access_token", pageToken);
  const response = await fetch(url.toString(), { cache: "no-store" });
  const data = await response.json();

  if (!response.ok || data?.error) {
    const metaError = data?.error || {};
    throw new Error(JSON.stringify({
      message: metaError.message || `Meta API request failed (${response.status})`,
      type: metaError.type || null,
      code: metaError.code ?? null,
      error_subcode: metaError.error_subcode ?? null,
      fbtrace_id: metaError.fbtrace_id || null,
      http_status: response.status,
    }));
  }
  return data;
}

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const userToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!userToken) {
      return NextResponse.json({ error: "Admin login প্রয়োজন।" }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const pageId = process.env.META_PAGE_ID;
    const pageToken = process.env.META_PAGE_ACCESS_TOKEN;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json({ error: "Supabase server configuration পাওয়া যায়নি।" }, { status: 500 });
    }
    if (!pageId || !pageToken) {
      return NextResponse.json({
        error: "Facebook Sync এখনো configure করা হয়নি। Vercel-এ META_PAGE_ID এবং META_PAGE_ACCESS_TOKEN যোগ করতে হবে।",
      }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${userToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: authError } = await supabase.auth.getUser(userToken);
    if (authError || !userData.user) {
      return NextResponse.json({ error: "Admin session বৈধ নয়। আবার Login করো।" }, { status: 401 });
    }

    const requestBody = await request.json().catch(() => ({}));
    const limit = Math.min(Math.max(Number(requestBody?.limit || 25), 1), 50);
    const postsResponse = await graphGet(
      `${encodeURIComponent(pageId)}/posts?fields=id,message,created_time,permalink_url,shares,likes.limit(0).summary(true),comments.limit(0).summary(true),attachments{media_type}`,
      pageToken
    );

    const remotePosts = Array.isArray(postsResponse.data) ? postsResponse.data.slice(0, limit) : [];
    let imported = 0;
    let updated = 0;
    let metricsSaved = 0;
    const warnings: string[] = [];

    for (const remote of remotePosts) {
      if (!remote?.id) continue;
      const attachmentType = remote.attachments?.data?.[0]?.media_type || "";
      const link = String(remote.permalink_url || "");
      const postType = /\/reel\//i.test(link) ? "reel" : attachmentType === "video" ? "video" : "post";
      const title = String(remote.message || "").trim().slice(0, 180) || `${postType.toUpperCase()} · ${String(remote.created_time || "").slice(0, 10)}`;

      const postPayload = {
        platform: "Facebook",
        post_type: postType,
        title,
        content_url: link || null,
        published_at: remote.created_time || null,
        status: "published",
        notes: "Automatically synced from Meta Graph API",
        external_post_id: String(remote.id),
      };

      const { data: existing, error: findError } = await supabase
        .from("content_posts").select("id")
        .eq("external_post_id", String(remote.id)).maybeSingle();

      if (findError) {
        warnings.push(`Post lookup failed: ${findError.message}`);
        continue;
      }

      let postId = existing?.id;
      if (postId) {
        const { error } = await supabase.from("content_posts").update(postPayload).eq("id", postId);
        if (error) {
          warnings.push(`Post update failed: ${error.message}`);
          continue;
        }
        updated++;
      } else {
        const { data, error } = await supabase.from("content_posts").insert(postPayload).select("id").single();
        if (error || !data) {
          warnings.push(`Post insert failed: ${error?.message || "No row returned"}`);
          continue;
        }
        postId = data.id;
        imported++;
      }

      let mediaViews = 0;
      try {
        const insights = await graphGet(
          `${encodeURIComponent(String(remote.id))}/insights?metric=post_media_view`,
          pageToken
        );
        mediaViews = Number(insights?.data?.[0]?.values?.[0]?.value || 0);
      } catch (error: any) {
        warnings.push(`Insights unavailable for ${remote.id}: ${error?.message || "Unknown error"}`);
      }

      const metricDate = todayDhaka();
      const metricPayload = {
        post_id: postId,
        metric_date: metricDate,
        source: "meta",
        reach: 0,
        impressions: mediaViews,
        likes: Number(remote.likes?.summary?.total_count || 0),
        comments: Number(remote.comments?.summary?.total_count || 0),
        shares: Number(remote.shares?.count || 0),
        notes: "Meta sync: impressions field stores post_media_view. Reach is not supplied by this sync.",
      };

      const { data: existingMetric, error: metricFindError } = await supabase
        .from("content_metrics").select("id")
        .eq("post_id", postId).eq("metric_date", metricDate).eq("source", "meta")
        .maybeSingle();

      if (metricFindError) {
        warnings.push(`Metric lookup failed: ${metricFindError.message}`);
        continue;
      }

      const metricResult = existingMetric?.id
        ? await supabase.from("content_metrics").update(metricPayload).eq("id", existingMetric.id)
        : await supabase.from("content_metrics").insert(metricPayload);

      if (metricResult.error) warnings.push(`Metric save failed: ${metricResult.error.message}`);
      else metricsSaved++;
    }

    return NextResponse.json({
      success: true, fetched: remotePosts.length, imported, updated, metricsSaved,
      warnings: warnings.slice(0, 12), syncedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Facebook sync failed." }, { status: 502 });
  }
}
