// Tours for the admin (English only, like the admin itself). Loaded only after sign-in.
// Text only: edit freely, keep each `text` to one or two short sentences.
// Nothing here presses Save, Send or Delete: the tours only point and explain.
import type { TourDefinition, TourStep } from "./site-tour";

const tab = (id: string) => `/admin?tab=${id}`;

/** On phones the sidebar is a drawer: open it for the step, close it with its X afterwards. */
const inSidebar: Pick<TourStep, "reveal" | "conceal"> = {
  reveal: '[data-tour="admin-menu-button"]',
  conceal: '[data-tour="admin-menu-close"]',
};

export const adminTours: TourDefinition[] = [
  {
    id: "admin-start",
    path: tab("overview"),
    title: "Admin in 2 minutes",
    description: "Where everything is, and what to check each day",
    steps: [
      {
        roles: ["owner"],
        title: "Both sites, one place",
        text: "Leads, content and notifications for the AI site and the trading site. Each site can also have an admin of its own.",
      },
      {
        roles: ["trading"],
        title: "Welcome to the trading admin",
        text: "You look after the trading site: its bots, customers, opportunities and leads. This takes about two minutes.",
      },
      {
        roles: ["ai"],
        title: "Welcome to the AI admin",
        text: "You look after the AI site: its services, prices, Instagram chats and leads. This takes about two minutes.",
      },
      {
        target: '[data-tour="admin-nav"]',
        ...inSidebar,
        title: "Every job has its page",
        text: "Sales holds leads and chats, and the site's group holds its content. Engage is email and notifications. System is settings and the log.",
      },
      {
        target: '[data-tour="overview-stats"]',
        title: "How the sites are doing",
        text: "Views, visitors, leads, chats, Orbex clicks and practice trades, each compared with the period before.",
      },
      {
        target: '[data-tour="overview-conversion"]',
        title: "Are visits turning into business?",
        text: "The share of visitors who sent a lead or clicked through to Orbex, and how many leads you've won.",
      },
      {
        target: '[data-tour="overview-latest-leads"]',
        title: "Newest leads first",
        text: "Click one to open it. A lead still marked New after a day also sends a reminder to your phone.",
      },
      {
        target: '[data-tour="admin-bell"]',
        title: "Every alert lands here",
        text: "New leads, new chats and reminders. The number is how many you haven't read yet.",
      },
      {
        target: '[data-tour="nav-leads"]',
        ...inSidebar,
        title: "Start your day in Leads",
        text: "The number next to Leads is how many are still waiting for a reply.",
      },
      {
        target: '[data-tour-start]',
        title: "Every page has its own tour",
        text: "Press Tour whenever you need it: pick a job, or choose to have the page you are on explained.",
      },
    ],
  },
  {
    id: "admin-leads",
    path: tab("leads"),
    title: "Leads and Algo chats",
    description: "Find a lead, follow it up, export the list",
    steps: [
      {
        target: '[data-tour="leads-search"]',
        title: "Find any lead",
        text: "Search by name, phone, email, service or your own notes. Next to it, show only the AI or the trading site.",
      },
      {
        target: '[data-tour="leads-status"]',
        title: "Work through them by status",
        text: "New, Contacted, Qualified, Won, Lost. Start with New; each tab shows how many leads it holds.",
      },
      {
        target: '[data-tour="leads-list"]',
        title: "Open a lead to act on it",
        text: "Change its status, keep private notes, or reach them by email, WhatsApp or phone in one click.",
      },
      {
        target: '[data-tour="leads-export"]',
        title: "Export to Excel",
        text: "Downloads the leads you're looking at, with totals by status, site and service. Arabic stays intact.",
      },
      {
        path: tab("chats"),
        target: '[data-tour="chats-search"]',
        title: "Read what visitors asked Algo",
        text: "Search every conversation to spot common questions and hot leads, then open one to read it.",
      },
    ],
  },
  {
    id: "admin-instagram",
    path: tab("instagram"),
    title: "The Instagram agent",
    description: "Replies, approvals and connecting ManyChat",
    steps: [
      {
        target: '[data-tour="ig-mode"]',
        title: "Choose who presses send",
        text: "Off: it stays quiet. Drafts: it writes and you approve each reply. Automatic: it answers by itself and calls you when a person is needed.",
      },
      {
        target: '[data-tour="ig-view"]',
        title: "Chats, a test, and the setup",
        text: "Try it lets you talk to the agent like a customer; nothing reaches Instagram. Setup connects ManyChat and holds the facts the agent may use.",
      },
      {
        target: '[data-tour="ig-list"]',
        optional: true,
        title: "Who needs you is at the top",
        text: "Drafts to approve and customers asking for a person come first. If you write a reply yourself, the agent pauses for that chat.",
      },
    ],
  },
  {
    id: "admin-market",
    path: tab("opportunities"),
    title: "Opportunities and market view",
    description: "What the trading site says about the markets",
    steps: [
      {
        target: '[data-tour="opps-check"]',
        title: "The site looks for setups itself",
        text: "It checks 11 markets every hour and adds an opportunity when several profitable indicators agree. Check now runs it straight away.",
      },
      {
        target: '[data-tour="opps-list"]',
        optional: true,
        title: "How each one ended",
        text: "Target, stop or time ran out: the result stays on the site either way. On an open one you can add a note, or close it at the last price.",
      },
      {
        target: '[data-tour="opps-add"]',
        title: "Add your own setup",
        text: "Choose the market and side, write the entry, stop and target, and add a note in both languages. It goes on the site when you add it.",
      },
      {
        path: tab("market"),
        target: '[data-tour="brief-write"]',
        title: "The daily market text",
        text: "Written twice a day from real prices. Press this for a fresh one. Below, you can edit any text or hide it from the site.",
      },
      {
        path: tab("market"),
        target: '[data-tour="brief-notes"]',
        title: "Tell the AI what you know",
        text: "Write news or your opinion in any language, with an end date. The next market view and the Algo chat use it.",
      },
      {
        path: tab("catalog"),
        target: '[data-tour="catalog-add"]',
        title: "Extra indicators",
        text: "Add one from Orbex or your own, with a picture and a link. The tested indicators are on the site already.",
      },
      {
        path: tab("settings"),
        target: '[data-tour="settings-sections"]',
        title: "By itself, or after your approval",
        text: "Switch sections of the trading site on or off, and decide if new opportunities and market views wait for you.",
      },
    ],
  },
  {
    id: "admin-bots",
    path: tab("bots"),
    title: "Bots, developers and customers",
    description: "The Bot Vault, and who may use what",
    steps: [
      {
        target: '[data-tour="bots-add"]',
        title: "Add a bot to the Bot Vault",
        text: "Fill in the name, platform and market and save. Then upload its file or its whole folder, and lock it to Orbex if you want.",
      },
      {
        path: tab("customers"),
        target: '[data-tour="customers-search"]',
        title: "Who has an account",
        text: "Open a person to give them a paid bot, take one back, or make a link for a new password.",
      },
      {
        path: tab("submissions"),
        target: '[data-tour="subs-kind"]',
        title: "Bots and ideas people send",
        text: "Open a developer's bot to test it, send an offer, sign the agreement and record sales. Ideas you mark as Planned show on the site for votes.",
      },
      {
        path: tab("settings"),
        target: '[data-tour="settings-access"]',
        title: "Codes for after the free days",
        text: "Make a code when a client's free days are over. It opens the entry, stop and target in their browser for good. Each code is for one person.",
      },
    ],
  },
  {
    id: "admin-research",
    path: tab("research"),
    title: "Research: tested models",
    description: "Studies, private trials and your rules",
    steps: [
      {
        target: '[data-tour="research-studies"]',
        optional: true,
        title: "What was studied, and the verdict",
        text: "Each line is one indicator on one market. Details shows every timeframe and why it was refused. Most are refused, and that is normal.",
      },
      {
        // the buttons themselves, when a model is waiting
        target: () => document.querySelector('[data-tour="research-try"]') ?? document.querySelector('[data-tour="research-studies"]'),
        optional: true,
        title: "Test it privately before you publish",
        text: "A model that passed waits here. A private trial follows it on new prices that only the admin sees. Publish puts it on the visitors' page.",
      },
      {
        target: '[data-tour="research-trials"]',
        optional: true,
        wait: 1500,
        title: "How the trials are doing",
        text: "Finished trades, the total, and the average next to what the study expected. Signals lists each one. A handful of trades proves nothing yet.",
      },
      {
        target: '[data-tour="research-schedule"]',
        optional: true,
        title: "Choose when it studies",
        text: "Studies run by themselves. Let the engine decide, or give your own hours. Here you also choose whether a model that passes starts its private trial alone.",
      },
      {
        target: '[data-tour="research-decisions"]',
        optional: true,
        title: "Your rules decide what may pass",
        text: "Saving a change here studies everything again. Loosening a rule only to let a model pass makes the test worthless.",
      },
    ],
  },
  {
    id: "admin-content",
    path: tab("services"),
    title: "AI services and prices",
    description: "Change what visitors see on the AI site",
    steps: [
      {
        path: tab("services"),
        target: '[data-tour="services-add"]',
        title: "Add a new AI service",
        text: "It appears on its page after the built-in services, with a New tag for 30 days.",
      },
      {
        path: tab("prices"),
        target: '[data-tour="prices-group"]',
        title: "Prices on the service cards",
        text: "Write each price in English and Arabic. Nothing changes on the site until you press Save prices in the bar below.",
      },
      {
        path: tab("prices"),
        title: "You decide what visitors hear",
        text: "After a new bot, service or price, a Tell your visitors? window offers a ready message. Nothing goes out unless you press Send.",
      },
    ],
  },
  {
    id: "admin-email",
    path: tab("email"),
    title: "Email leads and clients",
    description: "Write, preview, test, send",
    steps: [
      {
        target: '[data-tour="email-tabs"]',
        title: "Compose, or check History",
        text: "History lists every email sent and whether it went through.",
      },
      {
        target: '[data-tour="email-to"]',
        title: "Choose who gets it",
        text: "Type addresses, or Pick from Leads. Each person gets their own copy.",
      },
      {
        target: '[data-tour="email-preview"]',
        title: "See it before they do",
        text: "The branded email, exactly as the first person on the list will see it.",
      },
      {
        target: '[data-tour="email-actions"]',
        title: "Test first, then send",
        text: "Send test to me puts one copy in the team inbox. Sending to the list asks you to confirm first.",
      },
    ],
  },
  {
    id: "admin-notifications",
    path: tab("notifications"),
    title: "Phone alerts and push messages",
    description: "Alerts for you, messages for visitors",
    steps: [
      {
        target: '[data-tour="notif-device"]',
        title: "Alerts on your phone",
        text: "Turn them on once on each phone you use. On iPhone, add the admin to the Home Screen first.",
      },
      {
        target: '[data-tour="notif-inbox"]',
        title: "The inbox",
        text: "Every alert is also kept here, even on devices where phone alerts are off.",
      },
      {
        target: '[data-tour="notif-market"]',
        title: "Market alerts run by themselves",
        text: "When bitcoin, ether or gold moves past its level, visitors who follow market moves get an alert. Set the levels or switch it off here.",
      },
      {
        target: '[data-tour="notif-broadcast"]',
        title: "Send a message to visitors",
        text: "Write it in English and Arabic, then pick the site and the page it opens. Each visitor gets their own language.",
      },
    ],
  },
  {
    id: "admin-settings",
    path: tab("settings"),
    title: "Settings, backups and activity",
    description: "Links, contact details, AI limits, safety",
    steps: [
      {
        target: '[data-tour="settings-orbex"]',
        title: "Your Orbex link",
        text: "Every Orbex button and logo on the site uses it. Leave it empty to use AlgoQuant's own link.",
      },
      {
        target: '[data-tour="settings-contact"]',
        title: "Contact details",
        text: "The WhatsApp number, email and Instagram that visitors see on both sites.",
      },
      {
        target: '[data-tour="settings-ai"]',
        title: "Keep AI costs in check",
        text: "Choose the model, the free questions per visitor, and the daily limit for AI replies.",
      },
      {
        target: '[data-tour="settings-save"]',
        title: "Nothing changes until you save",
        text: "This bar tells you when there are unsaved changes. Press Save settings when you're done.",
      },
      {
        target: '[data-tour="settings-admins"]',
        roles: ["owner"],
        optional: true,
        title: "One admin for each site",
        text: "Give the trading admin and the AI admin a username and password. Each signs in on their own site's address and sees only that site.",
      },
      {
        target: '[data-tour="settings-backup"]',
        title: "Keep a backup",
        text: "Download a full copy of the database before any big change.",
      },
      {
        target: '[data-tour="settings-security"]',
        title: "Lost a phone?",
        text: "Sign out of all devices ends every admin session at once, this one included.",
      },
      {
        path: tab("activity"),
        target: '[data-tour="activity-list"]',
        title: "Who did what",
        text: "Sign-ins, failed sign-in attempts, and every change made in the admin.",
      },
    ],
  },
];
