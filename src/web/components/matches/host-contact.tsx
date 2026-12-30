import { Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { phoneIn } from "@/lib/matches/contact";
import { cn } from "@/lib/utils";

/**
 * How to reach the Host, exactly as the Host wrote it (always as text). "Gọi" appears only when a phone
 * number is found in it; the API sends the contact only to people who may see it (MA-BR12).
 */
export function HostContact({ contact }: { contact: string }) {
  const phone = phoneIn(contact);
  return (
    <div data-testid="host-contact" className="space-y-3 border-t-2 border-border pt-4">
      <div className="space-y-1">
        <h3 className="text-sm font-medium text-ink-muted">Liên hệ Host</h3>
        <p className="text-[1.0625rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">{contact}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {phone && (
          <a href={`tel:${phone}`} className={cn(buttonVariants({ variant: "court", size: "sm" }), "max-sm:w-full")}>
            <Phone aria-hidden="true" />
            Gọi
          </a>
        )}
        <CopyText value={phone ?? contact} label={phone ? "Sao chép số" : "Sao chép"} />
      </div>
    </div>
  );
}
