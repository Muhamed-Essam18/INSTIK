"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorCard, errorButtonClasses } from "@/components/errors/ErrorCard";
import { ErrorFrame } from "@/components/errors/ErrorFrame";
import { errorReference } from "@/lib/log";
import { defaultLanguage } from "@/lib/languages";
import { libraryPath } from "@/lib/routes";
import { contactEmail } from "@/lib/site";

// The friendly error page (spec 017, docs/design/ErrorPage.dc.html). It shows a short reference from the error's digest, never the
// message or the stack. The server has already logged the error (src/instrumentation.ts onRequestError).
// Next 16 passes `retry` (not `reset`): see node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md.

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  useEffect(() => {
    // Nothing is sent anywhere from the browser; the server log is the record.
  }, [error]);
  const email = contactEmail();
  return (
    <ErrorFrame>
      <ErrorCard
        big="Oops"
        title="Something went wrong on our side."
        body={
          <>
            It&apos;s not you. Try again in a moment. If it keeps happening, write to us at{" "}
            <a href={`mailto:${email}`} className="underline">
              {email}
            </a>
            .
          </>
        }
        reference={errorReference(digest)}
      >
        <button type="button" onClick={() => retry()} className={`${errorButtonClasses.primary} cursor-pointer border-0`}>
          Try again
        </button>
        <Link href={libraryPath(defaultLanguage.slug)} className={errorButtonClasses.secondary}>
          Back to the library
        </Link>
      </ErrorCard>
    </ErrorFrame>
  );
}
