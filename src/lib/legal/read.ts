import "server-only";
import { connection } from "next/server";
import { getLegalPage } from "./instance";
import type { LegalKind } from "./placeholders";

/**
 * The reader the public legal pages use. Reading the database makes the page dynamic (`connection()`), so the build never needs a
 * database and an owner's edit shows on the next visit. The page still prerenders its shell (partial prerendering); only the text streams in.
 */
export async function readLegalPage(kind: LegalKind) {
  await connection();
  return getLegalPage(kind);
}
