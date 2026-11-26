import { sanitiseReturnTo } from "@/lib/auth/return-to";
import { defaultLanguage } from "@/lib/languages";
import { libraryPath } from "@/lib/routes";

type Query = Record<string, string | string[] | undefined>;

/** Where the sign-in and sign-up pages send someone who is already signed in: the safe returnTo, or the Library. */
export function signedInDestination(query: Query): string {
  const raw = query.returnTo;
  return sanitiseReturnTo(Array.isArray(raw) ? raw[0] : raw, libraryPath(defaultLanguage.slug));
}
