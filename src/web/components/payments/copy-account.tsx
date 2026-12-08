"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { accountNumber } from "@/lib/payments/payments";

/** "Sao chép số tài khoản" beside the Host's recipient text; nothing when no account number can be found in it. */
export function CopyAccount({ recipient }: { recipient: string }) {
  const number = accountNumber(recipient);
  const [copied, setCopied] = useState(false);
  if (!number) return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(number);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 3000);
          } catch {
            setCopied(false);
          }
        }}
        className="max-sm:w-full"
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Đã sao chép" : "Sao chép số tài khoản"}
      </Button>
      <p role="status" className="sr-only">
        {copied ? `Đã sao chép số tài khoản ${number}.` : ""}
      </p>
    </>
  );
}
