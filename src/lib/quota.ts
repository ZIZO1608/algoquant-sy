import { useCallback, useEffect, useState } from "react";

/**
 * Free questions left per bot for this visitor (null = no limit), from /api/ai/quota and then from the
 * X-Questions-Left header of each reply. The server decides; this only shows it.
 */
export function useQuota(bots: string[], site = "") {
  const [left, setLeft] = useState<Record<string, number | null>>({});
  const list = bots.join(",");
  useEffect(() => {
    if (!list) return;
    let off = false;
    fetch(`/api/ai/quota?bots=${encodeURIComponent(list)}&site=${site}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((v) => !off && setLeft(v))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [list, site]);

  /** Reads the count from a reply. Returns true when the visitor has hit the limit. */
  const fromResponse = useCallback((bot: string, res: Response) => {
    const h = res.headers.get("X-Questions-Left");
    if (h !== null) setLeft((s) => ({ ...s, [bot]: Number(h) }));
    return res.status === 429 && res.headers.get("X-Limit-Reached") === "1";
  }, []);

  return { left, fromResponse };
}
