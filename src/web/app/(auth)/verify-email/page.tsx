import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/components/auth/auth-heading";
import { FormAlert } from "@/components/auth/form-message";
import { ResendVerificationForm } from "@/components/auth/resend-form";
import { TextLink } from "@/components/auth/text-link";
import { buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError, messageFor, NETWORK_ERROR, unwrap } from "@/lib/api/errors";

export const metadata: Metadata = { title: "Xác minh email · Badminton Hub" };

/** The link in the email lands here; the token is spent on arrival and the player goes on to log in. */
async function verify(token: string): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    unwrap(await (await api({ anonymous: true })).POST("/api/v1/auth/verify-email", { body: { token } }));
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, code: error.code };
    console.error("Email verification could not reach the API", error);
    return { ok: false, code: NETWORK_ERROR };
  }
}

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const result = typeof token === "string" && token ? await verify(token) : null;
  if (result?.ok) redirect("/login?verified=1");

  return (
    <>
      <AuthHeading title="Xác minh email">
        {result ? null : "Mở liên kết trong email chúng tôi gửi khi bạn đăng ký. Chưa nhận được? Nhập email để gửi lại."}
      </AuthHeading>
      <div className="space-y-6">
        {result && (
          <FormAlert>
            <p>{messageFor(result.code)}</p>
            {result.code === "invalid_or_expired_token" && (
              <p>
                Nếu bạn đã xác minh rồi, cứ{" "}
                <Link href="/login" className="font-semibold text-court underline underline-offset-4">
                  đăng nhập
                </Link>
                . Nếu chưa, gửi lại email xác minh bên dưới.
              </p>
            )}
          </FormAlert>
        )}
        {result?.code === NETWORK_ERROR ? (
          <a
            href={`/verify-email?token=${encodeURIComponent(String(token))}`}
            className={buttonVariants({ className: "w-full" })}
          >
            Thử lại
          </a>
        ) : (
          <ResendVerificationForm />
        )}
      </div>
      <p className="mt-8 text-[0.9375rem] text-ink-muted">
        Đã xác minh rồi? <TextLink href="/login">Đăng nhập</TextLink>
      </p>
    </>
  );
}
