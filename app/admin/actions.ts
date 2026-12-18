"use server";

import { redirect } from "next/navigation";
import { adminEnabled, checkAdminPassword, startAdminSession } from "@/lib/admin-auth";

export type LogInState = { error: string } | null;

/** The /admin password form: signs in on the right password, else waits a
 * second (to slow down guessing) and says so. */
export async function logIn(_previous: LogInState, formData: FormData): Promise<LogInState> {
  const input = formData.get("password");
  if (typeof input !== "string" || !checkAdminPassword(input)) {
    if (!adminEnabled()) {
      console.error("/admin is switched off here (needs ADMIN_ENABLED=true and ADMIN_PASSWORD, and never runs on production).");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return { error: "Wrong password." };
  }
  await startAdminSession();
  redirect("/admin");
}
