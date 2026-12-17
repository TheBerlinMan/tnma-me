import { redirect } from "next/navigation";
import { sectionHref } from "@/lib/galleries";

// About me is now a section of the landing page; keep old links working.
export default function AboutPage() {
  redirect(sectionHref("about"));
}
