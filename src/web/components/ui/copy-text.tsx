"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";

/** A button that copies `value`; `label` names it, and the result is said on the button and to screen readers. */
export function CopyText({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setResult("copied");
            window.setTimeout(() => setResult(null), 3000);
          } catch {
            setResult("failed");
          }
        }}
        className="max-sm:w-full"
      >
        {result === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {result === "copied" ? "Đã sao chép" : label}
      </Button>
      <p role="status" className={result === "failed" ? "basis-full text-sm text-ink" : "sr-only"}>
        {result === "copied" ? "Đã sao chép." : result === "failed" ? "Không sao chép được. Hãy chọn dòng chữ phía trên rồi chép." : ""}
      </p>
    </>
  );
}
