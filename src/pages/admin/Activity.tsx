import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { detailWords, titleWords, WHO } from "./auditWords";
import { Empty, Panel, Skeleton, useAction } from "./kit";
import { ago, api, fmt, type Json } from "./lib";
import { tr } from "./tr";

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
        <Empty icon={History} title={tr("No activity yet")} />
      ) : (
        <ul className="divide-y divide-ink-line/50">
          {rows.map((r) => {
            const warn = r.action === "login.failed" || r.action === "login.lockout" || r.action === "password.failed";
            return (
              <li key={r.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${warn ? "bg-rose-400" : r.action.includes("delete") ? "bg-amber-400" : "bg-aq"}`} />
                <div className="min-w-0 flex-1">
                  <p className={warn ? "font-semibold text-rose-300" : "font-semibold"}>{titleWords(r.action, tr)}</p>
                  {r.detail && <p className="line-clamp-3 break-words text-xs text-mute">{detailWords(r.action, r.detail, tr)}</p>}
                </div>
                <div className="shrink-0 text-end text-xs text-mute">
                  <p title={fmt(r.created_at)}>{ago(r.created_at)}</p>
                  <p>{WHO[r.who] ? tr(WHO[r.who]) : ""}</p>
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
