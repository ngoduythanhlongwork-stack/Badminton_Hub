import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { FormAlert } from "@/components/form/form-message";
import { ResetPasswordForm } from "@/components/auth/password-reset-forms";
import { TextLink } from "@/components/form/text-link";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Đặt mật khẩu mới · Badminton Hub" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !token) {
    return (
      <>
        <AuthHeading title="Đặt mật khẩu mới" />
        <div className="space-y-5">
          <FormAlert>
            <p>Liên kết này thiếu mã đặt lại. Hãy mở đúng liên kết trong email, hoặc yêu cầu một liên kết mới.</p>
          </FormAlert>
          <Link href="/forgot-password" className={buttonVariants({ className: "w-full" })}>
            Yêu cầu liên kết mới
          </Link>
        </div>
      </>
    );
  }
  return (
    <>
      <AuthHeading title="Đặt mật khẩu mới">Chọn mật khẩu mới cho tài khoản của bạn. Sau khi đổi, bạn đăng nhập lại bằng mật khẩu này.</AuthHeading>
      <ResetPasswordForm token={token} />
      <p className="mt-8 text-[0.9375rem] text-ink-muted">
        Không cần đổi nữa? <TextLink href="/login">Đăng nhập</TextLink>
      </p>
    </>
  );
}
