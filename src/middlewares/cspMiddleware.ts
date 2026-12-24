import { Request, Response, NextFunction } from 'express';
import config from '../config';
import { resolvePazeWebConfig } from '../paze/webConfig';

const appConnectSources = config.publicAppOrigin;

// Not mounted yet: app.use(cspMiddleware) is commented out in app.ts, so none of this applies
// until it is. When it is, the web Paze page loads Paze's SDK from the host /paze/web-config
// gives it.
const pazeCheckoutOrigin = `https://${
  resolvePazeWebConfig({
    environment: config.pazeEnvironment,
    clientId: config.pazeClientId,
    clientName: config.pazeClientName,
    profileId: config.pazeProfileId,
  }).checkoutHost
}`;

export const cspMiddleware = (req: Request, res: Response, next: NextFunction) => {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      `script-src 'self' https://*.spreedly.com https://cdn.jsdelivr.net ${pazeCheckoutOrigin} https://checkout.paze.com https://applepay.cdn-apple.com https://pay.google.com https://js.squarecdn.com https://js-sandbox.squarecdn.com https://sandbox.kit.cash.app https://kit.cash.app`,
      "style-src 'self' 'unsafe-inline'",
      `connect-src 'self' ${appConnectSources} https://*.spreedly.com https://pci.browser-intake-datadoghq.com ${pazeCheckoutOrigin} https://checkout.paze.com https://pay.google.com https://sandbox.kit.cash.app https://kit.cash.app`,
      `frame-src 'self' https://*.spreedly.com ${pazeCheckoutOrigin} https://checkout.paze.com https://applepay.cdn-apple.com https://pay.google.com https://sandbox.kit.cash.app https://kit.cash.app`,
      "img-src 'self' data: https://applepay.cdn-apple.com https://static.afterpaycdn.com",
      "font-src 'self'",
    ].join('; ')
  );
  next();
};

