
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const GRAPH_VERSION = "v27.0";
const ACCOUNT_ID =
  process.env.META_AD_ACCOUNT_ID || "1904278717231977";

const RETRY_DELAYS = [2000, 5000, 10000];

function num(value: any) {
  return Number(value || 0);
}

async function wait(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json();

    if (response.ok && !data?.error) return data;

    const meta = data?.error || {};
    const retryable =
      [4, 17, 32].includes(Number(meta.code)) ||
      response.status === 429;

    const error = new Error(
      JSON.stringify({
        message: meta.message || `Meta API error (${response.status})`,
        type: meta.type || null,
        code: meta.code ?? null,
        error_subcode: meta.error_subcode ?? null,
        fbtrace_id: meta.fbtrace_id || null,
        http_status: response.status,
      })
    );

    if (!retryable || attempt >= RETRY_DELAYS.length) {
      throw error;
    }

    await wait(RETRY_DELAYS[attempt]);
  }
}

async function graphGet(path: string, token: string) {
  const url = new URL(
    `https://graph.facebook.com/${GRAPH_VERSION}/${path}`
  );

  url.searchParams.set("access_token", token);
  return fetchWithRetry(url.toString());
}

async function graphList(path: string, token: string) {
  let url: string | null =
    `https://graph.facebook.com/${GRAPH_VERSION}/${path}`;

  const all: any[] = [];

  while (url) {
    const current = new URL(url);

    if (!current.searchParams.has("access_token")) {
      current.searchParams.set("access_token", token);
    }

    const data = await fetchWithRetry(current.toString());

    all.push(...(Array.isArray(data.data) ? data.data : []));
    url = data.paging?.next || null;
  }

  return all;
}

function getResultMetric(insight: any) {
  const actions = insight?.actions || [];
  const costs = insight?.cost_per_action_type || [];
  const values = insight?.action_values || [];

  const preferred = ["purchase", "lead", "link_click"];

  const selected = preferred.find((type) =>
    actions.some((item: any) => item.action_type === type)
  );

  const result = selected
    ? actions.find((item: any) => item.action_type === selected)
    : null;

  const cost = selected
    ? costs.find((item: any) => item.action_type === selected)
    : null;

  const purchaseValue = values
    .filter((item: any) => item.action_type === "purchase")
    .reduce(
      (sum: number, item: any) => sum + num(item.value),
      0
    );

  return {
    results: num(result?.value),
    cost_per_result: num(cost?.value),
    purchase_value: purchaseValue,
  };
}

// Insights না এলে আগের Metrics অক্ষত রাখবে।
function metricsPayload(insight: any, existing: any = {}) {
  if (!insight) {
    return {
      spend: num(existing.spend),
      impressions: num(existing.impressions),
      reach: num(existing.reach),
      clicks: num(existing.clicks),
      ctr: num(existing.ctr),
      cpc: num(existing.cpc),
      cpm: num(existing.cpm),
      results: num(existing.results),
      cost_per_result: num(existing.cost_per_result),
      purchase_value: num(existing.purchase_value),
      roas: num(existing.roas),
      date_start: existing.date_start || null,
      date_stop: existing.date_stop || null,
      last_synced_at: existing.last_synced_at || null,
    };
  }

  const result = getResultMetric(insight);
  const spend = num(insight.spend);

  return {
    spend,
    impressions: num(insight.impressions),
    reach: num(insight.reach),
    clicks: num(insight.clicks),
    ctr: num(insight.ctr),
    cpc: num(insight.cpc),
    cpm: num(insight.cpm),
    results: result.results,
    cost_per_result: result.cost_per_result,
    purchase_value: result.purchase_value,
    roas: spend ? result.purchase_value / spend : 0,
    date_start: insight.date_start || null,
    date_stop: insight.date_stop || null,
    last_synced_at: new Date().toISOString(),
  };
}

function makeInsightMap(rows: any[], key: string) {
  const map = new Map<string, any>();

  for (const row of rows) {
    if (row[key]) map.set(String(row[key]), row);
  }

  return map;
}

function buildInsightsPath(
  accountId: string,
  level: string,
  fields: string,
  datePreset: string
) {
  const params = new URLSearchParams({
    level,
    fields,
    date_preset: datePreset,
    limit: "500",
  });

  return `${accountId}/insights?${params.toString()}`;
}

export async function POST(request: NextRequest) {
  try {
    // Admin authentication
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

    const adsToken = process.env.META_ADS_ACCESS_TOKEN;

    if (!supabaseUrl || !supabaseAnonKey || !adsToken) {
      return NextResponse.json(
        { error: "Supabase অথবা Meta Ads configuration পাওয়া যায়নি।" },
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
        { error: "Admin session বৈধ নয়। আবার Login করো।" },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));

    const allowedPresets = [
      "last_7d",
      "last_14d",
      "last_30d",
      "this_month",
      "last_month",
      "maximum",
    ];

    const datePreset = allowedPresets.includes(body?.date_preset)
      ? body.date_preset
      : "last_30d";

    const accountId = ACCOUNT_ID.startsWith("act_")
      ? ACCOUNT_ID
      : `act_${ACCOUNT_ID}`;

    const warnings: string[] = [];

    let campaignsSaved = 0;
    let adSetsSaved = 0;
    let adsSaved = 0;

    // ==========================================
    // 1. Fetch all campaign, ad set and ad lists
    // ==========================================

    const campaigns = await graphList(
      `${accountId}/campaigns?fields=id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time&limit=500`,
      adsToken
    );

    const adSets = await graphList(
      `${accountId}/adsets?fields=id,name,status,campaign_id,daily_budget,lifetime_budget,targeting,optimization_goal,billing_event&limit=500`,
      adsToken
    );

    const ads = await graphList(
      `${accountId}/ads?fields=id,name,status,adset_id,campaign_id,creative{id,name,thumbnail_url}&limit=500`,
      adsToken
    );

    // ==========================================
    // 2. Fetch Insights in bulk (3 API requests)
    // ==========================================

    let campaignInsights: any[] = [];
    let adSetInsights: any[] = [];
    let adInsights: any[] = [];

    try {
      campaignInsights = await graphList(
        buildInsightsPath(
          accountId,
          "campaign",
          "campaign_id,campaign_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type,action_values,date_start,date_stop",
          datePreset
        ),
        adsToken
      );
    } catch (error: any) {
      warnings.push(`Campaign Insights: ${error.message}`);
    }

    try {
      adSetInsights = await graphList(
        buildInsightsPath(
          accountId,
          "adset",
          "campaign_id,adset_id,adset_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type,action_values,date_start,date_stop",
          datePreset
        ),
        adsToken
      );
    } catch (error: any) {
      warnings.push(`Ad Set Insights: ${error.message}`);
    }

    try {
      adInsights = await graphList(
        buildInsightsPath(
          accountId,
          "ad",
          "campaign_id,adset_id,ad_id,ad_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type,action_values,date_start,date_stop",
          datePreset
        ),
        adsToken
      );
    } catch (error: any) {
      warnings.push(`Ad Insights: ${error.message}`);
    }

    const campaignMap = makeInsightMap(
      campaignInsights,
      "campaign_id"
    );

    const adSetMap = makeInsightMap(
      adSetInsights,
      "adset_id"
    );

    const adMap = makeInsightMap(adInsights, "ad_id");

    // ==========================================
    // 3. Read existing records to preserve metrics
    // ==========================================

    const [
      { data: oldCampaigns, error: oldCampaignError },
      { data: oldAdSets, error: oldAdSetError },
      { data: oldAds, error: oldAdError },
    ] = await Promise.all([
      supabase.from("ads_campaigns").select("*"),
      supabase.from("ads_ad_sets").select("*"),
      supabase.from("ads_ads").select("*"),
    ]);

    if (oldCampaignError) throw oldCampaignError;
    if (oldAdSetError) throw oldAdSetError;
    if (oldAdError) throw oldAdError;

    const oldCampaignMap = new Map(
      (oldCampaigns || []).map((row: any) => [
        String(row.external_campaign_id),
        row,
      ])
    );

    const oldAdSetMap = new Map(
      (oldAdSets || []).map((row: any) => [
        String(row.external_adset_id),
        row,
      ])
    );

    const oldAdMap = new Map(
      (oldAds || []).map((row: any) => [
        String(row.external_ad_id),
        row,
      ])
    );

    // ==========================================
    // 4. Save Campaigns
    // ==========================================

    const campaignDbMap = new Map<string, string>();

    for (const campaign of campaigns) {
      try {
        const existing: any = oldCampaignMap.get(
          String(campaign.id)
        );

        const insight = campaignMap.get(String(campaign.id));

        const payload = {
          platform: "Facebook",
          account_id: ACCOUNT_ID,
          campaign_name: campaign.name || "Unnamed Campaign",
          objective: campaign.objective || null,
          status: campaign.status || "UNKNOWN",
          daily_budget: num(campaign.daily_budget) / 100,
          start_date: campaign.start_time || null,
          end_date: campaign.stop_time || null,
          external_campaign_id: String(campaign.id),
          ...metricsPayload(insight, existing),
          notes: `Meta Ads Sync · ${datePreset}`,
        };

        let dbId = existing?.id;

        if (dbId) {
          const { error } = await supabase
            .from("ads_campaigns")
            .update(payload)
            .eq("id", dbId);

          if (error) throw error;
        } else {
          const { data, error } = await supabase
            .from("ads_campaigns")
            .insert(payload)
            .select("id")
            .single();

          if (error || !data) {
            throw error || new Error("Campaign insert failed");
          }

          dbId = data.id;
        }

        campaignDbMap.set(String(campaign.id), dbId);
        campaignsSaved++;
      } catch (error: any) {
        warnings.push(
          `Campaign ${campaign.id}: ${error.message}`
        );
      }
    }

    // ==========================================
    // 5. Save Ad Sets
    // ==========================================

    const adSetPayloads: any[] = [];

    for (const adSet of adSets) {
      try {
        const existing: any = oldAdSetMap.get(
          String(adSet.id)
        );

        const campaignDbId = campaignDbMap.get(
          String(adSet.campaign_id)
        );

        if (!campaignDbId) {
          warnings.push(
            `Ad Set ${adSet.id}: Campaign mapping unavailable`
          );
          continue;
        }

        adSetPayloads.push({
          campaign_id: campaignDbId,
          external_adset_id: String(adSet.id),
          adset_name: adSet.name || "Unnamed Ad Set",
          status: adSet.status || "UNKNOWN",
          daily_budget: num(adSet.daily_budget) / 100,
          lifetime_budget: num(adSet.lifetime_budget) / 100,
          targeting: adSet.targeting || {},
          optimization_goal: adSet.optimization_goal || null,
          billing_event: adSet.billing_event || null,
          ...metricsPayload(
            adSetMap.get(String(adSet.id)),
            existing
          ),
          updated_at: new Date().toISOString(),
        });
      } catch (error: any) {
        warnings.push(
          `Ad Set ${adSet.id}: ${error.message}`
        );
      }
    }

    const adSetDbMap = new Map<string, string>();

    if (adSetPayloads.length) {
      const { data, error } = await supabase
        .from("ads_ad_sets")
        .upsert(adSetPayloads, {
          onConflict: "external_adset_id",
        })
        .select("id,external_adset_id");

      if (error) throw error;

      for (const row of data || []) {
        adSetDbMap.set(
          String(row.external_adset_id),
          row.id
        );
      }

      adSetsSaved = adSetPayloads.length;
    }

    // Existing IDs may not be returned by some upsert configurations.
    for (const adSet of adSets) {
      if (!adSetDbMap.has(String(adSet.id))) {
        const existing: any = oldAdSetMap.get(String(adSet.id));

        if (existing?.id) {
          adSetDbMap.set(String(adSet.id), existing.id);
        }
      }
    }

    // ==========================================
    // 6. Save Ads
    // ==========================================

    const adPayloads: any[] = [];

    for (const ad of ads) {
      try {
        const adSetDbId = adSetDbMap.get(
          String(ad.adset_id)
        );

        if (!adSetDbId) {
          warnings.push(
            `Ad ${ad.id}: Ad Set mapping unavailable`
          );
          continue;
        }

        const existing: any = oldAdMap.get(String(ad.id));

        adPayloads.push({
          adset_id: adSetDbId,
          external_ad_id: String(ad.id),
          ad_name: ad.name || "Unnamed Ad",
          status: ad.status || "UNKNOWN",
          creative_id: ad.creative?.id || null,
          creative_name: ad.creative?.name || null,
          creative_thumbnail_url:
            ad.creative?.thumbnail_url || null,
          ...metricsPayload(
            adMap.get(String(ad.id)),
            existing
          ),
          updated_at: new Date().toISOString(),
        });
      } catch (error: any) {
        warnings.push(`Ad ${ad.id}: ${error.message}`);
      }
    }

    if (adPayloads.length) {
      const { error } = await supabase
        .from("ads_ads")
        .upsert(adPayloads, {
          onConflict: "external_ad_id",
        });

      if (error) throw error;

      adsSaved = adPayloads.length;
    }

    return NextResponse.json({
      success: true,
      account_id: ACCOUNT_ID,
      date_preset: datePreset,
      campaignsFetched: campaigns.length,
      adSetsFetched: adSets.length,
      adsFetched: ads.length,
      campaignsSaved,
      adSetsSaved,
      adsSaved,
      campaignInsightsFetched: campaignInsights.length,
      adSetInsightsFetched: adSetInsights.length,
      adInsightsFetched: adInsights.length,
      warnings: warnings.slice(0, 30),
      syncedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: error?.message || "Facebook Ads Sync failed.",
      },
      { status: 502 }
    );
  }
}
