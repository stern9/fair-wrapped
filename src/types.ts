export interface WrappedData {
  schema_version: number;
  community: string;
  title: string;
  subtitle: string;
  generated_at: string;
  cta: {
    headline: string;
    body: string;
    whatsapp_url: string;
    site_url: string;
  };
  channels: WrappedChannel[];
}

export interface WrappedChannel {
  id: string;
  label: string;
  timezone: string;
  period_badge: string;
  period_span: string;
  include_authors: boolean;
  totals: {
    records: number;
    participant_messages: number;
    system_notices: number;
    unrecognized: number;
    flagged_for_review: number;
    messages_with_text: number;
    active_authors: number;
    single_message_authors?: number;
    author_labels: number;
    attributed_messages: number;
    active_days: number;
    calendar_days: number;
    conversation_days: number;
    silent_days: number;
    messages_with_links: number;
    total_links: number;
    distinct_domains: number;
    media_omitted_messages: number;
    deleted_messages: number;
    edited_messages: number;
    polls: number;
  };
  averages: {
    per_day: number | null;
    per_day_denominator: number;
    per_active_day: number | null;
    per_month: number | null;
    per_month_denominator: number;
    per_month_messages: number;
    per_hour: number | null;
    per_hour_denominator: number;
    peak_hour: number | null;
    peak_hour_messages: number;
    peak_hour_per_day: number | null;
  };
  peak_day: { day: string; messages: number; authors: number; label: string } | null;
  peak_month: {
    month: string;
    messages: number;
    authors: number;
    active_days: number;
    partial: boolean;
    label: string;
  } | null;
  longest_streak: { days: number; start: string; end: string } | null;
  peak_weekday: { index: number; label: string; messages: number; share: number } | null;
  monthly: Array<{
    month: string;
    messages: number;
    authors: number;
    active_days: number;
    partial: boolean;
    days_in_month: number;
    days_covered: number;
  }>;
  weekday: number[];
  hour: number[];
  weekday_hour: Array<{ weekday: number; hour: number; messages: number }>;
  dayparts: Array<{
    key: string;
    label: string;
    span: string;
    messages: number;
    share: number | null;
  }>;
  concentration: {
    top5: { n: number; messages: number; denominator: number; share: number | null };
    top10: { n: number; messages: number; denominator: number; share: number | null };
    half_rank: number | null;
    curve: Array<{ rank: number; messages: number; share: number | null }>;
    denominator: number;
  };
  top_domains: Array<{ domain: string; links: number; messages: number; share: number | null }>;
  link_ecosystem?: Array<{ key: string; label: string; links: number; share: number | null }>;
  ai_tech_domains?: Array<{ domain: string; links: number; messages: number; share: number | null }>;
  media_outlets?: {
    total_links: number;
    distinct_links: number;
    distinct_outlets: number;
    cr_links: number;
    intl_links: number;
    all_outlets: Array<{ domain: string; name: string; scope: "cr" | "intl"; messages: number; links: number; distinct_links: number }>;
    cr_outlets: Array<{ domain: string; name: string; scope: "cr" | "intl"; messages: number; links: number; distinct_links: number }>;
    intl_outlets: Array<{ domain: string; name: string; scope: "cr" | "intl"; messages: number; links: number; distinct_links: number }>;
    top_links: Array<{ url: string; domain: string; outlet: string; scope: "cr" | "intl"; shares: number; last_shared: string }>;
    note: string;
  };
  top_links: Array<{ url: string; domain: string; shares: number; first_shared: string; last_shared: string }>;
  top_documents: Array<{ title: string; shares: number; versions: number; last_shared: string }>;
  documents_total: number;
  stickers: {
    sticker_messages: number;
    with_image: number;
    distinct: number;
    items: Array<{
      id: string;
      src: string | null;
      times: number;
      first_day: string;
      last_day: string;
      senders: Array<{ label: string; times: number }>;
      pack_label?: string;
      pack?: Array<{
        id: string;
        src: string | null;
        times: number;
        first_day: string;
        last_day: string;
      }>;
    }>;
    senders: Array<{ label: string; times: number }>;
    filtered_spam?: {
      total_times: number;
      count: number;
      items: Array<{
        id: string;
        src: string | null;
        times: number;
        first_day: string;
        last_day: string;
      }>;
    } | null;
  };
  words: { total_words: number; text_messages: number; avg_words: number | null };
  formats: Array<{ label: string; count: number }>;
  authors: Array<{ label: string; messages: number; share: number | null; active_days: number }> | null;
  top_link_sharers: Array<{ label: string; links: number; messages: number }>;
  awards: Array<{ kicker: string; label: string; value: string; rule: string }>;
}

export type RoundtableTip = string | { title?: string; text: string };

export interface RoundtableModelResponse {
  id: string;
  label: string;
  badge: string;
  headline: string;
  strengths: string;
  opportunities: string;
  agentic_tips: RoundtableTip[];
  wildcard?: { kind: "prediccion" | "critica" | "sorpresa" | "apodo" | "duda" | string; text: string };
  closing: string;
}

export interface RoundtableFamily {
  id: string;
  name: string;
  accent: string;
  tagline: string;
  models: RoundtableModelResponse[];
}

export interface RoundtableData {
  prompt: string;
  privacy_note: string;
  context_summary: string;
  generated_at: string;
  consensus: string[];
  families: RoundtableFamily[];
}
