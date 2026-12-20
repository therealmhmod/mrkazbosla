import { NotFoundContent } from "@/components/domain/not-found-content";

/** Lighter variant inside the (app) shell: keeps sidebar/topbar. */
export default function AppNotFound() {
  return <NotFoundContent compact />;
}
