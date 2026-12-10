import Link from "next/link";
import { privacyPath, refundsPath, termsPath } from "@/lib/routes";

const link = "underline text-ink hover:text-ink";

/** "By continuing, you agree to our Terms and confirm you have read our Privacy policy." (docs/design/SignIn.dc.html). */
export function SignInConsent({ className = "m-0 text-caption text-slate" }: { className?: string }) {
  return (
    <p className={className}>
      By continuing, you agree to our{" "}
      <Link href={termsPath()} className={link}>
        Terms
      </Link>{" "}
      and confirm you have read our{" "}
      <Link href={privacyPath()} className={link}>
        Privacy policy
      </Link>
      .
    </p>
  );
}

/** Under the Full access button: "By subscribing, you agree to the Terms and the Refunds and cancellation policy." (docs/design/Pricing.dc.html). */
export function CheckoutConsent({ className = "m-0 text-caption" }: { className?: string }) {
  return (
    <p className={className}>
      Prices include VAT. You pay on Stripe&apos;s secure page. By subscribing, you agree to the{" "}
      <Link href={termsPath()} className="underline text-cream hover:text-cream">
        Terms
      </Link>{" "}
      and the{" "}
      <Link href={refundsPath()} className="underline text-cream hover:text-cream">
        Refunds and cancellation
      </Link>{" "}
      policy.
    </p>
  );
}
