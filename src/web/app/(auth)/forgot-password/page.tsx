import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";
import { TextLink } from "@/components/form/text-link";

export const metadata: Metadata = { title: "Quên mật khẩu · Badminton Hub" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Quên mật khẩu">Nhập email bạn dùng để đăng nhập. Chúng tôi sẽ gửi liên kết để bạn đặt mật khẩu mới.</AuthHeading>
      <ForgotPasswordForm />
      <p className="mt-8 text-[0.9375rem] text-ink-muted">
        Nhớ ra rồi? <TextLink href="/login">Đăng nhập</TextLink>
      </p>
    </>
  );
}
