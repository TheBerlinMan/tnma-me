"use server";

import { addPoke, MAX_POKE_NAME } from "@/lib/pokes";

/**
 * "Poke me" on Support: counts a poke with the visitor's name (see
 * lib/pokes.ts; the count shows in /admin). A filled-in honeypot field means
 * a bot: it's told it worked, and nothing is counted.
 */
export async function poke(form: FormData): Promise<boolean> {
  const name = String(form.get("name") ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_POKE_NAME);
  if (String(form.get("_honey") ?? "") !== "") return true;
  if (!name) return false;
  try {
    await addPoke(name);
    return true;
  } catch (error) {
    console.error("Counting a poke failed:", error);
    return false;
  }
}
