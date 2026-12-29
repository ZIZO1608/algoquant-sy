import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { Empty, Panel, Skeleton, useAction } from "./kit";
import { ago, api, fmt, type Json } from "./lib";

const WHO: Record<string, string> = { owner: "Owner", trading: "Trading admin", ai: "AI admin" };
const LABELS: Record<string, string> = {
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
  "instagram.settings": "Changed the Instagram agent",
  "instagram.chat_deleted": "Deleted an Instagram chat",
  "instagram.token_set": "Connected ManyChat",
  "instagram.token_removed": "Disconnected ManyChat",
  "instagram.secret_changed": "Changed the ManyChat secret",
};

export function Activity() {
  const [rows, setRows] = useState<Json[] | null>(null);
  const { run } = useAction();
  useEffect(() => {
    run(() => api<Json[]>("/audit").then(setRows));
  }, [run]);

  return (
    <Panel pad={false} tour="activity-list">
      {!rows ? (
        <Skeleton className="m-4 h-40" />
      ) : rows.length === 0 ? (
        <Empty icon={History} title="No activity yet" />
      ) : (
        <ul className="divide-y divide-ink-line/50">
          {rows.map((r) => {
            const warn = r.action === "login.failed" || r.action === "login.lockout" || r.action === "password.failed";
            return (
              <li key={r.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${warn ? "bg-rose-400" : r.action.includes("delete") ? "bg-amber-400" : "bg-aq"}`} />
                <div className="min-w-0 flex-1">
                  <p className={warn ? "font-semibold text-rose-300" : "font-semibold"}>{LABELS[r.action] ?? r.action}</p>
                  {r.detail && <p className="truncate text-xs text-mute">{r.detail}</p>}
                </div>
                <div className="shrink-0 text-end text-xs text-mute">
                  <p title={fmt(r.created_at)}>{ago(r.created_at)}</p>
                  <p>{WHO[r.who] ?? ""}</p>
                  <p className="hidden sm:block" dir="ltr">
                    {r.ip}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
