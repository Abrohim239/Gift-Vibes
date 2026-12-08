"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Plus, RefreshCw, Megaphone, MousePointerClick,
  MessageCircle, ShoppingBag, TrendingUp, Trash2
} from "lucide-react";

type Campaign = {
  id: string;
  platform: string;
  campaign_name: string;
  objective: string | null;
  start_date: string | null;
  end_date: string | null;
  daily_budget: number;
  status: string;
  notes: string | null;
  spend?: number;
  impressions?: number;
  reach?: number;
  clicks?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  results?: number;
  purchase_value?: number;
  roas?: number;
  external_campaign_id?: string;
};

type AdSet = {
  id: string;
  campaign_id: string;
  adset_name: string;
  status: string;
  daily_budget: number;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  results: number;
  cost_per_result: number;
  roas: number;
  external_adset_id: string;
};

type Ad = {
  id: string;
  adset_id: string;
  ad_name: string;
  status: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  results: number;
  cost_per_result: number;
  roas: number;
  external_ad_id: string;
};

type Metric = {
  id: string;
  campaign_id: string | null;
  report_date: string;
  source: string;
  campaign_name_snapshot: string | null;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  link_clicks: number;
  messages: number;
  leads: number;
  attributed_orders: number;
  attributed_sales: number;
  purchases: number;
  notes: string | null;
};

const today = () =>
  new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Dhaka",
  });

const money = (n: number) =>
  "৳" + Number(n || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
