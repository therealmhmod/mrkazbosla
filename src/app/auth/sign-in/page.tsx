import { redirect } from "next/navigation";

/** Legacy path kept as a redirect to the canonical /login page. */
export default function LegacySignInPage() {
  redirect("/login");
}
