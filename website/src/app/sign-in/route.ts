import { redirect } from "next/navigation";
import { siteConfig } from "@/content/site";

// Convenience route so internal /sign-in links resolve to the live app login.
export function GET() {
  redirect(siteConfig.appUrl);
}
