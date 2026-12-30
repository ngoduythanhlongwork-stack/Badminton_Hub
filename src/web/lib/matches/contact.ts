/*
 * The Host's contact for one match (D-33): one line in the Host's own words, a phone number, a Zalo
 * name or both. The API decides who may read it (MA-BR12) and has the final word on its shape.
 */

export const HOST_CONTACT_MAX = 200;

const CONTROL = /[\p{Cc}\u2028\u2029]/u;

/** What is wrong with a contact the Host typed (already trimmed), or null. */
export function contactProblem(contact: string): string | null {
  if (!contact) return "Ghi số điện thoại hoặc Zalo để người chơi liên hệ với bạn.";
  if (CONTROL.test(contact)) return "Ghi liên hệ trên một dòng.";
  // Characters, not UTF-16 units: the API counts them that way.
  if ([...contact].length > HOST_CONTACT_MAX) return `Liên hệ tối đa ${HOST_CONTACT_MAX} ký tự.`;
  return null;
}

/** A Vietnamese mobile (10 digits) or landline (11), with the usual separators. */
const NUMBER = String.raw`(?:\+84|0)[ .-]?(?:[35789](?:[ .-]?\d){8}|2(?:[ .-]?\d){9})(?!\d)`;
/** Not part of a longer number, even one written in groups (a bank account), unless what follows is another phone number. */
const PHONE = new RegExp(String.raw`(?<!\d[ .-]?)${NUMBER}(?![ .-]?(?!${NUMBER})\d)`);

/** The first phone number in a contact, ready for a tel: link; null when there is none to be sure of. */
export function phoneIn(contact: string): string | null {
  return PHONE.exec(contact)?.[0].replace(/[ .-]/g, "") ?? null;
}
