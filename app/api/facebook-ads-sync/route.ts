
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GRAPH_VERSION = "v27.0";
const ACCOUNT_ID = process.env.META_AD_ACCOUNT_ID || "1904278717231977";

function getNumber(value: any) {
  return Number(value || 0);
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
    .reduce((sum: number, item: any) => sum + getNumber(item.value), 0);

  return {
    results: getNumber(result?.value),
    cost_per_result: getNumber(cost?.value),
    purchase_value: purchaseValue,
  };
}

async function graphGet(path: string, token: string) {
  const url = new URL(
    `https://graph.facebook.com/${GRAPH_VERSION}/${path}`
  );

  url.searchParams.set("access_token", token);

  const response = await fetch(url.toString(), {
    cache: "no-store",
  });

  const data = await response.json();

  if (!response.ok || data?.error) {
      const metaError = data?.error || {};
      throw new Error(JSON.stringify({
        message: metaError.message || `Meta API error (${response.status})`,
        type: metaError.type || null,
        code: metaError.code ?? null,
        error_subcode: metaError.error_subcode ?? null,
        fbtrace_id: metaError.fbtrace_id || null,
        http_status: response.status,
      }));
    }

  return data;
}

async function graphList(path: string, token: string) {
  let url: string | null =
    `https://graph.facebook.com/${GRAPH_VERSION}/${path}`;

  const all: any[] = [];

  while (url) {
    const currentUrl = new URL(url);

    if (!currentUrl.searchParams.has("access_token")) {
      currentUrl.searchParams.set("access_token", token);
    }

    const response = await fetch(currentUrl.toString(), {
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok || data?.error) {
      const metaError = data?.error || {};
      throw new Error(JSON.stringify({
        message: metaError.message || `Meta API error (${response.status})`,
        type: metaError.type || null,
        code: metaError.code ?? null,
        error_subcode: metaError.error_subcode ?? null,
        fbtrace_id: metaError.fbtrace_id || null,
        http_status: response.status,
      }));
    }

    all.push(...(Array.isArray(data.data) ? data.data : []));
    url = data.paging?.next || null;
  }

  return all;
}

async function getInsights(id: string, token: string, datePreset: string) {
  try {
    const result = await graphGet(
      `${encodeURIComponent(id)}/insights?fields=spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type,action_values,date_start,date_stop&date_preset=${encodeURIComponent(datePreset)}`,
      token
    );

    return result?.data?.[0] || {};
  } catch {
    return {};
  }
}

function metricsPayload(insight: any) {
  const result = getResultMetric(insight);

  return {
    spend: getNumber(insight.spend),
    impressions: getNumber(insight.impressions),
    reach: getNumber(insight.reach),
    clicks: getNumber(insight.clicks),
    ctr: getNumber(insight.ctr),
    cpc: getNumber(insight.cpc),
    cpm: getNumber(insight.cpm),
    results: result.results,
    cost_per_result: result.cost_per_result,
    purchase_value: result.purchase_value,
    roas: getNumber(insight.spend)
      ? result.purchase_value / getNumber(insight.spend)
      : 0,
    date_start: insight.date_start || null,
    date_stop: insight.date_stop || null,
    last_synced_at: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  try {
    // Admin authentication
    const authorization = request.headers.get("authorization") || "";
    const userToken = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!userToken) {
      return NextResponse.json(
        { error: "Admin login প্রয়োজন।" },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const adsToken = process.env.META_ADS_ACCESS_TOKEN;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { error: "Supabase configuration পাওয়া যায়নি।" },
        { status: 500 }
      );
    }

    if (!adsToken) {
      return NextResponse.json(
        {
          error:
            "META_ADS_ACCESS_TOKEN Vercel Environment Variables-এ যোগ করতে হবে।",
        },
        { status: 503 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: `Bearer ${userToken}` },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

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

    const warnings: string[] = [];

    let campaignsSaved = 0;
    let adSetsSaved = 0;
    let adsSaved = 0;

    // 1. Fetch campaigns
const graphAccountId = ACCOUNT_ID.startsWith("act_")
  ? ACCOUNT_ID
  : `act_${ACCOUNT_ID}`;

const campaigns = await graphList(
  `${graphAccountId}/campaigns?fields=id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time&limit=100`,
  adsToken
);

    for (const campaign of campaigns) {
      try {
        const campaignInsight = await getInsights(
          campaign.id,
          adsToken,
          datePreset
        );

        const campaignPayload = {
          platform: "Facebook",
          account_id: ACCOUNT_ID,
          campaign_name: campaign.name || "Unnamed Campaign",
          objective: campaign.objective || null,
          status: campaign.status || "UNKNOWN",
          daily_budget: getNumber(campaign.daily_budget) / 100,
          start_date: campaign.start_time || null,
          end_date: campaign.stop_time || null,
          external_campaign_id: String(campaign.id),
          ...metricsPayload(campaignInsight),
          notes: `Meta Ads Sync · ${datePreset}`,
        };

        const { data: existingCampaign, error: lookupError } =
          await supabase
            .from("ads_campaigns")
            .select("id")
            .eq("external_campaign_id", String(campaign.id))
            .maybeSingle();

        if (lookupError) throw lookupError;

        let campaignDbId = existingCampaign?.id;

        if (campaignDbId) {
          const { error } = await supabase
            .from("ads_campaigns")
            .update(campaignPayload)
            .eq("id", campaignDbId);

          if (error) throw error;
        } else {
          const { data, error } = await supabase
            .from("ads_campaigns")
            .insert(campaignPayload)
            .select("id")
            .single();

          if (error || !data) throw error || new Error("Campaign insert failed");
          campaignDbId = data.id;
        }

        campaignsSaved++;

        // 2. Fetch Ad Sets
        const adSets = await graphList(
          `${encodeURIComponent(String(campaign.id))}/adsets?fields=id,name,status,daily_budget,lifetime_budget,targeting,optimization_goal,billing_event&limit=100`,
          adsToken
        );

        for (const adSet of adSets) {
          try {
            const adSetInsight = await getInsights(
              adSet.id,
              adsToken,
              datePreset
            );

            const adSetPayload = {
              campaign_id: campaignDbId,
              external_adset_id: String(adSet.id),
              adset_name: adSet.name || "Unnamed Ad Set",
              status: adSet.status || "UNKNOWN",
              daily_budget: getNumber(adSet.daily_budget) / 100,
              lifetime_budget: getNumber(adSet.lifetime_budget) / 100,
              targeting: adSet.targeting || {},
              optimization_goal: adSet.optimization_goal || null,
              billing_event: adSet.billing_event || null,
              ...metricsPayload(adSetInsight),
              updated_at: new Date().toISOString(),
            };

            const { error: adSetError } = await supabase
              .from("ads_ad_sets")
              .upsert(adSetPayload, {
                onConflict: "external_adset_id",
              });

            if (adSetError) throw adSetError;

            adSetsSaved++;

            // 3. Fetch Ads
            const ads = await graphList(
              `${encodeURIComponent(String(adSet.id))}/ads?fields=id,name,status,creative{id,name,thumbnail_url}&limit=100`,
              adsToken
            );

            for (const ad of ads) {
              try {
                const adInsight = await getInsights(
                  ad.id,
                  adsToken,
                  datePreset
                );

                const adPayload = {
                  adset_id: (
                    await supabase
                      .from("ads_ad_sets")
                      .select("id")
                      .eq("external_adset_id", String(adSet.id))
                      .single()
                  ).data?.id,
                  external_ad_id: String(ad.id),
                  ad_name: ad.name || "Unnamed Ad",
                  status: ad.status || "UNKNOWN",
                  creative_id: ad.creative?.id || null,
                  creative_name: ad.creative?.name || null,
                  creative_thumbnail_url:
                    ad.creative?.thumbnail_url || null,
                  ...metricsPayload(adInsight),
                  updated_at: new Date().toISOString(),
                };

                const { error: adError } = await supabase
                  .from("ads_ads")
                  .upsert(adPayload, {
                    onConflict: "external_ad_id",
                  });

                if (adError) throw adError;

                adsSaved++;
              } catch (error: any) {
                warnings.push(
                  `Ad ${ad.id}: ${error?.message || "Save failed"}`
                );
              }
            }
          } catch (error: any) {
            warnings.push(
              `Ad Set ${adSet.id}: ${error?.message || "Save failed"}`
            );
          }
        }
      } catch (error: any) {
        warnings.push(
          `Campaign ${campaign.id}: ${error?.message || "Save failed"}`
        );
      }
    }

    return NextResponse.json({
      success: true,
      account_id: ACCOUNT_ID,
      date_preset: datePreset,
      campaignsFetched: campaigns.length,
      campaignsSaved,
      adSetsSaved,
      adsSaved,
      warnings: warnings.slice(0, 20),
      syncedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Facebook Ads Sync failed." },
      { status: 502 }
    );
  }
}
