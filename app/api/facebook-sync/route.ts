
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
  const url = new URL(
    `https://graph.facebook.com/${GRAPH_VERSION}/${path}`
  );

  url.searchParams.set("access_token", pageToken);

  const response = await fetch(url.toString(), {
    cache: "no-store",
  });

  const data = await response.json();

  if (!response.ok || data?.error) {
    const metaError = data?.error || {};

    throw new Error(
      JSON.stringify({
        message:
          metaError.message ||
          `Meta API request failed (${response.status})`,
        type: metaError.type || null,
        code: metaError.code ?? null,
        error_subcode: metaError.error_subcode ?? null,
        fbtrace_id: metaError.fbtrace_id || null,
        http_status: response.status,
      })
    );
  }

  return data;
}

// Likes / Comments আলাদাভাবে সংগ্রহ
async function getPostCount(
  postId: string,
  field: "likes" | "comments",
  pageToken: string
): Promise<number> {
  const data = await graphGet(
    `${encodeURIComponent(postId)}?fields=${field}.limit(0).summary(true)`,
    pageToken
  );

  return Number(data?.[field]?.summary?.total_count || 0);
}

export async function POST(request: NextRequest) {
  try {
    const authorization =
      request.headers.get("authorization") || "";

    const userToken = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!userToken) {
      return NextResponse.json(
        { error: "Admin login প্রয়োজন।" },
        { status: 401 }
      );
    }

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const pageId = process.env.META_PAGE_ID;
    const pageToken = process.env.META_PAGE_ACCESS_TOKEN;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { error: "Supabase server configuration পাওয়া যায়নি।" },
        { status: 500 }
      );
    }

    if (!pageId || !pageToken) {
      return NextResponse.json(
        {
          error:
            "Facebook Sync configure করা হয়নি। Vercel-এ META_PAGE_ID এবং META_PAGE_ACCESS_TOKEN যোগ করতে হবে।",
        },
        { status: 503 }
      );
    }

    const supabase = createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        global: {
          headers: {
            Authorization: `Bearer ${userToken}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const { data: userData, error: authError } =
      await supabase.auth.getUser(userToken);

    if (authError || !userData.user) {
      return NextResponse.json(
        {
          error: "Admin session বৈধ নয়। আবার Login করো।",
        },
        { status: 401 }
      );
    }

    const requestBody = await request
      .json()
      .catch(() => ({}));

    const limit = Math.min(
      Math.max(Number(requestBody?.limit || 25), 1),
      50
    );

    // ১. প্রথমে শুধু মূল পোস্টের তথ্য সংগ্রহ
    // Likes / Comments এখানে রাখা হয়নি।
    const postsResponse = await graphGet(
      `${encodeURIComponent(pageId)}/posts?fields=id,message,created_time,permalink_url,shares&limit=${limit}`,
      pageToken
    );

    const remotePosts = Array.isArray(postsResponse.data)
      ? postsResponse.data.slice(0, limit)
      : [];

    let imported = 0;
    let updated = 0;
    let metricsSaved = 0;

    const warnings: string[] = [];

    for (const remote of remotePosts) {
      if (!remote?.id) continue;

      const postId = String(remote.id);
      const link = String(remote.permalink_url || "");

      const postType = /\/reel\//i.test(link)
        ? "reel"
        : "post";

      const title =
        String(remote.message || "").trim().slice(0, 180) ||
        `${postType.toUpperCase()} · ${String(
          remote.created_time || ""
        ).slice(0, 10)}`;

      const postPayload = {
        platform: "Facebook",
        post_type: postType,
        title,
        content_url: link || null,
        published_at: remote.created_time || null,
        status: "published",
        notes: "Automatically synced from Meta Graph API",
        external_post_id: postId,
      };

      // ২. Supabase-এ পোস্ট খুঁজে বের করা
      const { data: existing, error: findError } =
        await supabase
          .from("content_posts")
          .select("id")
          .eq("external_post_id", postId)
          .maybeSingle();

      if (findError) {
        warnings.push(
          `Post lookup failed (${postId}): ${findError.message}`
        );
        continue;
      }

      let savedPostId = existing?.id;

      if (savedPostId) {
        const { error } = await supabase
          .from("content_posts")
          .update(postPayload)
          .eq("id", savedPostId);

        if (error) {
          warnings.push(
            `Post update failed (${postId}): ${error.message}`
          );
          continue;
        }

        updated++;
      } else {
        const { data, error } = await supabase
          .from("content_posts")
          .insert(postPayload)
          .select("id")
          .single();

        if (error || !data) {
          warnings.push(
            `Post insert failed (${postId}): ${
              error?.message || "No row returned"
            }`
          );
          continue;
        }

        savedPostId = data.id;
        imported++;
      }

      // ৩. Likes আলাদাভাবে সংগ্রহ
      let likesCount: number | null = null;

      try {
        likesCount = await getPostCount(
          postId,
          "likes",
          pageToken
        );
      } catch (error: any) {
        warnings.push(
          `Likes unavailable (${postId}): ${
            error?.message || "Unknown error"
          }`
        );
      }

      // ৪. Comments আলাদাভাবে সংগ্রহ
      let commentsCount: number | null = null;

      try {
        commentsCount = await getPostCount(
          postId,
          "comments",
          pageToken
        );
      } catch (error: any) {
        warnings.push(
          `Comments unavailable (${postId}): ${
            error?.message || "Unknown error"
          }`
        );
      }

      // ৫. Insights সংগ্রহ
      let mediaViews = 0;

      try {
        const insights = await graphGet(
          `${encodeURIComponent(postId)}/insights?metric=post_media_view`,
          pageToken
        );

        mediaViews = Number(
          insights?.data?.[0]?.values?.[0]?.value || 0
        );
      } catch (error: any) {
        warnings.push(
          `Insights unavailable (${postId}): ${
            error?.message || "Unknown error"
          }`
        );
      }

      // ৬. আগের Metrics খুঁজে বের করা
      const metricDate = todayDhaka();

      const {
        data: existingMetric,
        error: metricFindError,
      } = await supabase
        .from("content_metrics")
        .select("id,likes,comments")
        .eq("post_id", savedPostId)
        .eq("metric_date", metricDate)
        .eq("source", "meta")
        .maybeSingle();

      if (metricFindError) {
        warnings.push(
          `Metric lookup failed (${postId}): ${metricFindError.message}`
        );
        continue;
      }

      // Permission না থাকলে আগের Metrics অক্ষত রাখা
      const metricPayload = {
        post_id: savedPostId,
        metric_date: metricDate,
        source: "meta",
        reach: 0,
        impressions: mediaViews,

        likes:
          likesCount ??
          Number(existingMetric?.likes || 0),

        comments:
          commentsCount ??
          Number(existingMetric?.comments || 0),

        shares: Number(remote.shares?.count || 0),

        notes:
          "Meta sync: unavailable metrics retain previous values. Reach is not supplied by this sync.",
      };

      const metricResult = existingMetric?.id
        ? await supabase
            .from("content_metrics")
            .update(metricPayload)
            .eq("id", existingMetric.id)
        : await supabase
            .from("content_metrics")
            .insert(metricPayload);

      if (metricResult.error) {
        warnings.push(
          `Metric save failed (${postId}): ${metricResult.error.message}`
        );
      } else {
        metricsSaved++;
      }
    }

    return NextResponse.json({
      success: true,
      fetched: remotePosts.length,
      imported,
      updated,
      metricsSaved,
      warnings: warnings.slice(0, 20),
      syncedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: error?.message || "Facebook sync failed.",
      },
      { status: 502 }
    );
  }
}
