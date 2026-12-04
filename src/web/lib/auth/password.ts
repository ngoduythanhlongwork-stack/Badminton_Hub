/** D-10. The API decides; the form checks first so the player hears about it before submitting. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const NEW_PASSWORD_HINT = "Từ 12 đến 128 ký tự. Một cụm từ dễ nhớ là đủ mạnh.";

/** What is wrong with a new password, in Vietnamese, or null. Counts code points, as the API does. */
export function passwordProblem(value: string): string | null {
  const length = [...value].length;
  if (length === 0) return "Nhập mật khẩu.";
  if (length < PASSWORD_MIN) return `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`;
  if (length > PASSWORD_MAX) return `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`;
  return null;
}

/** Light check only: the API owns email validation. Catches empty and obviously malformed input. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "Nhập email.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Email chưa đúng định dạng, ví dụ ten@gmail.com.";
  return null;
}
