"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field } from "@/lib/actions/form";
import { isUuid } from "@/lib/ids";
import { internalPath } from "@/lib/navigation";

/**
 * Opening a notification marks it read, then goes where it points (its actionPath). The path comes
 * from the API's answer, and only a path on this site is followed; anything else stays on the list.
 */
export async function openNotification(formData: FormData): Promise<void> {
  const id = field(formData, "id");
  let target = internalPath(field(formData, "actionPath")) ?? "/notifications";
  if (isUuid(id)) {
    try {
      const read = unwrap(
        await (await api()).POST("/api/v1/notifications/{notificationID}/read", { params: { path: { notificationID: id } } }),
      );
      target = internalPath(read.actionPath) ?? "/notifications";
    } catch (error) {
      unstable_rethrow(error);
      // Still take the player where they asked to go; the item stays unread and can be opened again.
      console.warn("Could not mark a notification read", error);
    }
  }
  revalidatePath("/notifications");
  redirect(target);
}
