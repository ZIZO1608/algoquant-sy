import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { Empty, Panel, Skeleton, useAction } from "./kit";
import { ago, api, fmt, type Json } from "./lib";

const LABELS: Record<string, string> = {
  login: "Signed in",
  "login.failed": "Failed sign-in attempt",
  "settings.update": "Changed settings",
  "bot.create": "Added bot",
  "bot.update": "Edited bot",
  "bot.delete": "Deleted bot",
  "prices.update": "Updated prices",
  "lead.status": "Lead status",
  "lead.delete": "Deleted lead",
  "chat.delete": "Deleted conversation",
  "broadcast.send": "Sent push notification",
  "email.send": "Sent email",
  "email.test": "Sent test email",
  "push.device_added": "Added alert device",
  "push.device_removed": "Removed alert device",
  "backup.download": "Downloaded backup",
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
            const warn = r.action === "login.failed";
            return (
              <li key={r.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${warn ? "bg-rose-400" : r.action.includes("delete") ? "bg-amber-400" : "bg-aq"}`} />
                <div className="min-w-0 flex-1">
                  <p className={warn ? "font-semibold text-rose-300" : "font-semibold"}>{LABELS[r.action] ?? r.action}</p>
                  {r.detail && <p className="truncate text-xs text-mute">{r.detail}</p>}
                </div>
                <div className="shrink-0 text-end text-xs text-mute">
                  <p title={fmt(r.created_at)}>{ago(r.created_at)}</p>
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
