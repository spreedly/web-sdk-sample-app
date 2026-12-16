import { Request, Response } from 'express';

// GET the PayPal / Venmo return and cancel URLs of the iOS demo apps and the React Native app.
// These are Universal Links (see the AASA in well-known.ts): normally iOS opens the app and the
// buyer never sees this page. It only loads when iOS keeps the link in the browser, for example
// when the phone stored "open in Safari" for this domain. The page then just tells the buyer to go
// back to the app. It deliberately does not redirect to the app's custom scheme or show a link to
// it: either one makes iOS ask "Open in app?", and the return must never prompt.
//
// Each app has its own paths so iOS never opens the other demo app for a return. Keep this list in
// step with the AASA in well-known.ts: it also feeds the staging login's open paths, so a path
// listed here is both served and reachable without the login.
export const PPCP_RETURN_PATHS = {
  return: [
    '/paypal-ppcp-return',
    '/objc/paypal-ppcp-return',
    '/rn/paypal-ppcp-return',
  ],
  cancel: [
    '/paypal-ppcp-cancel',
    '/objc/paypal-ppcp-cancel',
    '/rn/paypal-ppcp-cancel',
  ],
} as const;

export const ALL_PPCP_RETURN_PATHS: string[] = [
  ...PPCP_RETURN_PATHS.return,
  ...PPCP_RETURN_PATHS.cancel,
];

// Exact match, like the staging login's open paths: a trailing slash never gets this far.
const isCancelPath = (path: string): boolean =>
  (PPCP_RETURN_PATHS.cancel as readonly string[]).includes(path);

// Static text only: nothing from the request is written into the page.
const renderPage = (cancelled: boolean): string => {
  const heading = cancelled ? 'Payment cancelled' : 'Payment approved';
  const message = cancelled
    ? 'You cancelled the payment. Go back to the app to continue.'
    : 'Go back to the app to finish your payment.';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${heading}</title>
<style>
  body { font-family: -apple-system, system-ui, sans-serif; margin: 0; padding: 48px 24px;
    text-align: center; color: #333; }
  h1 { font-size: 22px; margin: 0 0 12px; }
  p { font-size: 16px; color: #555; margin: 0; }
</style>
</head>
<body>
<h1>${heading}</h1>
<p>${message}</p>
</body>
</html>
`;
};

export const servePPCPReturnPage = (req: Request, res: Response): void => {
  res
    // The URL carries the PayPal order id and payer id: keep it out of caches and Referer headers.
    .set('Cache-Control', 'no-store')
    .set('Referrer-Policy', 'no-referrer')
    .set('X-Robots-Tag', 'noindex')
    .set('X-Content-Type-Options', 'nosniff')
    .set(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    )
    .type('html')
    .send(renderPage(isCancelPath(req.path)));
};
