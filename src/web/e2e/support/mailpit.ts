/** Mailpit catches every email the API sends in development and CI (infra/compose.yaml). */
const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

type MailpitSearch = { messages: { ID: string; Created: string }[] };

/**
 * The path and query of the newest link in the newest email to `recipient` that starts with
 * `pathPrefix`, e.g. "/verify-email?token=…". Polls for up to 10 s because the API sends
 * mail from its outbox worker, not inside the request.
 */
export async function latestLink(recipient: string, pathPrefix: "/verify-email" | "/reset-password", since = 0): Promise<string> {
  const deadline = Date.now() + 10_000;
  const pattern = new RegExp(`https?://[^\\s"'<>]+${pathPrefix}\\?token=[^\\s"'<>]+`);
  while (Date.now() < deadline) {
    const search = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${recipient}"`)}`);
    const { messages } = (await search.json()) as MailpitSearch;
    for (const message of messages.filter((m) => Date.parse(m.Created) >= since)) {
      const detail = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json()) as { Text: string };
      const match = detail.Text.match(pattern);
      if (match) {
        const url = new URL(match[0]);
        return `${url.pathname}${url.search}`;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No ${pathPrefix} link for ${recipient} in Mailpit within 10 s`);
}
