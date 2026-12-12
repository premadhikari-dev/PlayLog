import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { reviewError } from "@/lib/reviews";

// Parents key each resource by its query so stale responses never replace a new page or account.
export function ReviewResource<T>({ load, label, children }: {
  load: (signal: AbortSignal) => Promise<T>; label: string; children: (data: T) => ReactNode;
}) {
  const [result, setResult] = useState<{ data: T } | { error: string } | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    load(request.signal).then(data => {
      if (!request.signal.aborted) setResult({ data });
    }).catch(error => {
      if (!request.signal.aborted) setResult({ error: reviewError(error) });
    });
    return () => request.abort();
  }, [load, attempt]);
  if (!result) return <Spinner label={label} />;
  if ("error" in result) return <div role="alert"><p>{result.error}</p><Button variant="secondary" onClick={() => {
    setResult(null);
    retry(n => n + 1);
  }}>Try again</Button></div>;
  return children(result.data);
}
