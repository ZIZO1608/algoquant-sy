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
        title: "Everything about your site is here",
        text: "Leads, content and notifications. The owner sees both sites; each site can also have an admin of its own.",
      },
      {
        target: '[data-tour="admin-nav"]',
        ...inSidebar,
        title: "Every job has its page",
        text: "Sales holds leads and Algo chats. Each site has its own group for its content. Engage is email and notifications. System is settings.",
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
    id: "admin-content",
    path: tab("bots"),
    title: "Bots, services and prices",
    description: "Change what visitors see on both sites",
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
