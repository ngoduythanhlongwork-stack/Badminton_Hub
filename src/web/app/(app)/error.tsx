"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageTitle } from "@/components/app/page-title";

/**
 * When a page's data cannot be loaded (the API is down or slow), keep the app frame and say what
 * to do, instead of Next's blank error page. The digest helps support match the server log.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  // reset() alone re-renders with the same failed server data; refresh asks the server again.
  function retry() {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }
  useEffect(() => {
    console.error("App page failed to render", error);
    heading.current?.focus();
  }, [error]);
  return (
    <section className="max-w-[40rem] space-y-4">
      <PageTitle ref={heading} tabIndex={-1} className="outline-none">
        Chưa tải được trang này
      </PageTitle>
      <p className="text-base leading-relaxed text-pretty text-ink-muted">
        Có thể mạng đang chập chờn hoặc hệ thống đang bận. Dữ liệu của bạn không bị mất; thử lại sau vài giây.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="court" onClick={retry}>
          <RotateCw aria-hidden="true" />
          Thử lại
        </Button>
        <Link href="/matches" className={buttonVariants({ variant: "outline" })}>
          Về trang tìm kèo
        </Link>
      </div>
      {error.digest && <p className="text-sm text-ink-muted">Mã lỗi: {error.digest}</p>}
    </section>
  );
}
