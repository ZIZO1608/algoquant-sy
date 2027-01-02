// Plain words for the activity log. The server stores short codes; they are turned into words here, so old lines read well too.

export const WHO: Record<string, string> = { owner: "Owner", trading: "Trading admin", ai: "AI admin" };
export const LABELS: Record<string, string> = {
  login: "Signed in",
  "login.failed": "Failed sign-in attempt",
  "login.lockout": "Sign-in locked (too many failed attempts)",
  "logout.all": "Signed out on every device",
  "password.change": "Changed admin password",
  "password.failed": "Wrong current password when changing it",
  "settings.update": "Changed settings",
  "bot.create": "Added bot",
  "bot.update": "Edited bot",
  "bot.delete": "Deleted bot",
  "prices.update": "Updated prices",
  "service.create": "Added AI service",
  "service.update": "Edited AI service",
  "service.delete": "Deleted AI service",
  "ai.key_set": "Set AI key",
  "ai.key_removed": "Removed AI key",
  "indicators.run": "Ran indicator study",
  "indexing.submit": "Sent pages to search engines",
  "lead.status": "Lead status",
  "lead.delete": "Deleted lead",
  "chat.delete": "Deleted conversation",
  "broadcast.send": "Sent push notification",
  "email.send": "Sent email",
  "email.test": "Sent test email",
  "push.device_added": "Added alert device",
  "push.device_removed": "Removed alert device",
  "backup.download": "Downloaded backup",
  "bot.file": "Uploaded bot file",
  "bot.file_delete": "Deleted bot file",
  "bot.lock": "Locked bot to Orbex",
  "bot.unlock": "Took the lock off a bot",
  "bot.licence_code": "Downloaded a bot's lock code",
  "grant.add": "Gave a bot",
  "grant.revoke": "Took a bot back",
  "grant.reset": "Cleared MetaTrader numbers",
  "account.block": "Blocked an account",
  "account.unblock": "Unblocked an account",
  "account.reset_link": "Made a new-password link",
  "admin.set": "Changed a site admin's sign-in",
  "admin.username": "Changed the owner's username",
  "admin.remove": "Removed a site admin",
  "research.study": "Asked for a new study",
  "research.publish": "Published a studied model",
  "research.reject": "Turned down a studied model",
  "research.suspend": "Took a studied model off the site",
  "research.rollback": "Went back to an earlier model",
  "research.try": "Started a private trial",
  "research.stop_try": "Stopped a private trial",
  "research.schedule": "Changed the study hours",
  "research.policy": "Changed the research decisions",
  "brief.write": "Wrote a new market text",
  "brief.update": "Edited, published or hid a market text",
  "brief.note": "Added a note for the AI",
  "opportunities.refresh": "Checked the markets for opportunities",
  "opportunity.create": "Added an opportunity",
  "opportunity.publish": "Published an opportunity",
  "opportunity.discard": "Discarded an opportunity",
  "opportunity.close": "Closed an opportunity",
  "opportunity.note": "Changed the note on an opportunity",
  "indicator.create": "Added an indicator",
  "indicator.update": "Edited an indicator",
  "indicator.delete": "Deleted an indicator",
  "access.code": "Made an access code",
  "access.code.delete": "Deleted an access code",
  "submission.status": "Changed the status of a bot or idea",
  "submission.offer": "Sent a developer an offer",
  "submission.tests": "Changed a developer bot's test results",
  "submission.publish": "Published a developer's bot",
  "submission.file": "Downloaded a developer's file",
  "submission.delete": "Deleted a bot or idea",
  "agreement.countersign": "Signed a developer agreement",
  "sale.create": "Recorded a sale",
  "sale.delete": "Deleted a sale",
  "sale.paid": "Marked a sale as paid to the developer",
  "sale.unpaid": "Marked a sale as not paid yet",
  "instagram.settings": "Changed the Instagram agent",
  "instagram.chat_deleted": "Deleted an Instagram chat",
  "instagram.token_set": "Connected ManyChat",
  "instagram.token_removed": "Disconnected ManyChat",
  "instagram.secret_changed": "Changed the ManyChat secret",
};

/** Settings, by the names they have on their screens. */
export const SETTING: Record<string, string> = {
  orbex_referral_url: "Orbex referral link",
  whatsapp: "WhatsApp number",
  email: "email",
  instagram: "Instagram account",
  practice_trades: "free practice trades",
  licence_brokers: "brokers a locked bot runs at",
  openrouter_model: "AI model",
  notify_lead: "alerts for new leads",
  notify_chat: "alerts for new Algo chats",
  notify_stale: "alerts for leads waiting over a day",
  notify_submission: "alerts for developers and bot ideas",
  google_site_verification: "Google verification code",
  bing_site_verification: "Bing verification code",
  market_alerts: "market alerts",
  market_th_BTC: "Bitcoin alert level",
  market_th_ETH: "Ethereum alert level",
  market_th_GOLD: "gold alert level",
  market_cooldown_h: "wait between market alerts",
  market_daily_max: "most market alerts in 24 hours",
  ai_daily_cap: "daily limit for AI replies",
  ai_questions_per_bot: "questions per agent demo",
  ai_questions_algo: "Algo messages per visitor",
  ai_questions_scope: "who gets the AI limit",
  feature_opportunities: "Opportunities section",
  feature_insights: "Market view section",
  feature_submissions: "Suggest or sell a bot section",
  feature_mt5: "opportunities on MetaTrader 5",
  feature_quant: "Tested models section",
  feature_trial: "free trial",
  trial_days: "free days",
  mt5_download_url: "connector download link",
  opps_line_en: "the English sentence on the opportunities page",
  opps_line_ar: "the Arabic sentence on the opportunities page",
  opps_mode: "how new opportunities are published",
  brief_mode: "how a new market view is published",
  legal_entity: "company's legal name",
  legal_law: "governing law",
};

/** The Instagram agent's settings; these lines carry the value too. */
export const INSTAGRAM: Record<string, string> = {
  ig_mode: "agent",
  ig_scope: "account is for",
  ig_knowledge: "what the agent knows",
  ig_model: "AI model",
  ig_wait_s: "seconds before replying",
  ig_pause_h: "hours of pause after a person steps in",
  ig_contact_cap: "replies per customer a day",
  ig_daily_cap: "replies a day",
  notify_instagram: "phone alerts",
};
const VALUE: Record<string, Record<string, string>> = {
  ig_mode: { off: "off", draft: "drafts", auto: "automatic" },
  ig_scope: { both: "services and trading", ai: "AI and business services", trading: "trading" },
  ig_model: { "": "the website's model" },
  notify_instagram: { "0": "off", "1": "on" },
};

/** The owner's decisions in Research. */
export const DECISION: Record<string, string> = {
  min_events: "fewest signals",
  min_resolved_trades: "fewest finished trades",
  min_oos_folds: "fewest re-studies with trades",
  max_drawdown_pct: "largest drop allowed",
  min_coverage_pct: "least price data",
  max_ambiguous_pct: "most unclear trades",
  max_cost_stress_degradation: "most result lost when costs grow",
  switch_margin: "points needed to replace a winner",
  costs_approved: "trading costs",
  execution_scalp: "prices for scalping",
  execution_long: "prices for long term",
  publish_mode: "publishing",
  show_params_to_clients: "showing the indicator's numbers",
};

const STATUS: Record<string, string> = {
  new: "New", contacted: "Contacted", qualified: "Qualified", won: "Won", lost: "Lost",
  reviewing: "Reviewing", testing: "Testing", offer: "Offer sent", signed: "Signed", live: "Published", rejected: "Declined", planned: "Planned", building: "Being built",
};
const MODE: Record<string, string> = { scalp: "scalping", long: "long term" };

const plain = (code: string) => code.replace(/[_.]/g, " ");
const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Turns a sentence into the admin's language; {0}, {1}… are the values. English as it is by default. */
type Say = (en: string, ...values: unknown[]) => string;
const english: Say = (en, ...values) => en.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)]));
const comma = (say: Say) => (say === english ? ", " : say(", "));
const list = (detail: string, words: Record<string, string>, say: Say) => start(detail.split(", ").map((k) => say(words[k] ?? plain(k))).join(comma(say)));

export const titleWords = (action: string, say: Say = english) => say(LABELS[action] ?? start(plain(action)));

export function detailWords(action: string, detail: string, say: Say = english): string {
  if (action === "settings.update") return list(detail, SETTING, say);
  if (action === "research.policy") return list(detail, DECISION, say);
  if (action === "instagram.settings")
    return start(
      detail
        .split(", ")
        .map((part) => {
          const [k, ...rest] = part.split("=");
          const v = rest.join("=");
          const name = say(INSTAGRAM[k] ?? plain(k));
          return rest.length ? `${name}: ${VALUE[k]?.[v] ? say(VALUE[k][v]) : v}` : name;
        })
        .join(comma(say)),
    );
  if (action === "brief.write") return detail === "ai" ? say("Written by the AI") : detail === "rules" ? say("Written from the numbers, without the AI") : detail;
  if (action === "research.study") {
    const [mode, symbol, ...indicator] = detail.split(" ");
    return MODE[mode] ? say("{0} on {1}, {2}", indicator.join(" "), symbol, say(MODE[mode])) : detail;
  }
  if (action.startsWith("admin.")) return WHO[detail] ? say(WHO[detail]) : detail;
  if (action === "lead.status" || action === "submission.status") return detail.replace(/: (\w+) → (\w+)$/, (_, a, b) => `: ${say(STATUS[a] ?? a)} → ${say(STATUS[b] ?? b)}`);
  if (action.startsWith("research.")) {
    // a model's version, such as zscore-xauusd-l-0001
    const m = /^(.+)-([a-z0-9]+)-([sl])-(\d+)$/.exec(detail);
    if (m) return say("{0} on {1}, {2}, version {3}", plain(m[1]).toUpperCase(), m[2].toUpperCase(), say(m[3] === "s" ? MODE.scalp : MODE.long), Number(m[4]));
  }
  return detail;
}
