import { Request, Response } from 'express';
import { createCashAppPayPurchaseHandler } from '../cashAppPay/purchase';
import config from '../config';
import { core, isSpreedlyToken, sendCoreError } from '../coreClient';

export const getCashAppPayConfig = (_req: Request, res: Response): void => {
  const clientId = config.cashAppClientId || null;
  const merchantId = config.cashAppMerchantId || null;
  res.set('Cache-Control', 'no-store').json({
    clientId,
    merchantId,
    configured: Boolean(clientId && merchantId),
  });
};

// Purchases on the Afterpay gateway with the token and grant from cashAppTokenGenerated.
export const createCashAppPayPurchase = createCashAppPayPurchaseHandler({
  gatewayToken: () => config.afterpayGatewayToken,
  popupOriginUrl: config.publicAppOrigin,
  isSpreedlyToken,
  purchase: async (gatewayToken, body) =>
    (await core.post(`/v1/gateways/${gatewayToken}/purchase.json`, body)).data,
  sendCoreError,
});
