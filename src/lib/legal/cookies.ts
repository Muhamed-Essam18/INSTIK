// Every cookie the site sets (spec 017). Only essential cookies exist, so there is no cookie banner; the privacy page says so and
// lists them. Each name is listed without the "__Secure-" or "__Host-" prefix the browser adds on https. A test checks the code
// sets no other cookie.

export type CookieInfo = { name: string; purpose: string; duration: string };

export const COOKIES: readonly CookieInfo[] = [
  { name: "authjs.session-token", purpose: "Keeps you signed in", duration: "30 days" },
  { name: "authjs.csrf-token", purpose: "Protects the sign-in form", duration: "Until you close the browser" },
  { name: "authjs.callback-url", purpose: "Returns you to the right page after sign-in", duration: "Until you close the browser" },
];

export const COOKIE_STATEMENT = "We only use cookies the site needs to work. We don't use advertising or tracking cookies, so there is no cookie banner.";
