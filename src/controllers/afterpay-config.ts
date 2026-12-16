import axios from 'axios';
import { Request, Response } from 'express';
import config from '../config';

// GET /api/v1/afterpay/merchant-config — the backend endpoint behind SpreedlyAfterpay's
// `getAfterpayConfig`. Calls Afterpay's GET /v2/configuration with your Afterpay merchant ID and
// secret key (the credentials of your Spreedly Afterpay gateway), caches the answer for a day as
// Afterpay recommends, and returns only public values. The secret key never leaves the server.
const AFTERPAY_API_BASE = {
  sandbox: 'https://global-api-sandbox.afterpay.com',
  production: 'https://global-api.afterpay.com',
} as const;
const MERCHANT_CONFIG_TTL_MS = 24 * 60 * 60 * 1000;

interface AfterpayMoney {
  amount?: string;
  currency?: string;
}
interface AfterpayConfigurationResponse {
  publicId?: string;
  minimumAmount?: AfterpayMoney;
  maximumAmount?: AfterpayMoney;
  payByInstallment?: { minimumAmount?: AfterpayMoney; maximumAmount?: AfterpayMoney };
}

let merchantConfigCache: { at: number; body: Record<string, unknown> } | null = null;

export const getAfterpayMerchantConfig = async (_req: Request, res: Response): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  if (!config.afterpayMerchantId || !config.afterpaySecretKey) {
    res.status(503).json({
      error: 'Afterpay API credentials are not configured (AFTERPAY_MERCHANT_ID, AFTERPAY_SECRET_KEY).',
    });
    return;
  }
  if (merchantConfigCache && Date.now() - merchantConfigCache.at < MERCHANT_CONFIG_TTL_MS) {
    res.json(merchantConfigCache.body);
    return;
  }

  const environment = config.afterpayEnvironment;
  let data: AfterpayConfigurationResponse;
  try {
    const response = await axios.get<AfterpayConfigurationResponse>(
      `${AFTERPAY_API_BASE[environment]}/v2/configuration`,
      {
        // Repeated `include` parameters, as Afterpay expects.
        params: new URLSearchParams([
          ['include', 'publicid'],
          ['include', 'paybyinstallment'],
        ]),
        auth: { username: config.afterpayMerchantId, password: config.afterpaySecretKey },
        headers: {
          'User-Agent': `SpreedlyWebSdkSampleApp/1.0 (Merchant/${config.afterpayMerchantId})`,
          Accept: 'application/json',
        },
        timeout: 20000,
      }
    );
    data = response.data;
  } catch (error) {
    // Afterpay's status only; its body and the request (with credentials) are not passed on.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    console.error('Afterpay GET /v2/configuration failed', status ?? (error as Error).message);
    res.status(502).json({ error: 'Could not read the Afterpay configuration.' });
    return;
  }

  const currency = data.maximumAmount?.currency;
  if (!data.publicId || !currency) {
    res.status(502).json({
      error: !data.publicId
        ? 'Afterpay returned no publicId (MPID) for this merchant.'
        : 'Afterpay returned no currency.',
    });
    return;
  }
  // Pay-in-4 limits when Afterpay returns them; the top-level maximum can be the Pay Monthly one.
  const limits = data.payByInstallment ?? data;
  const placementIds = Object.fromEntries(
    Object.entries(config.afterpayPlacementIds).filter(([, id]) => id)
  );
  const body = {
    environment,
    mpid: data.publicId,
    currency,
    ...(limits.minimumAmount?.amount ? { minAmount: limits.minimumAmount.amount } : {}),
    ...(limits.maximumAmount?.amount ? { maxAmount: limits.maximumAmount.amount } : {}),
    ...(Object.keys(placementIds).length > 0 ? { placementIds } : {}),
  };
  merchantConfigCache = { at: Date.now(), body };
  res.json(body);
};

// The page needs the Afterpay gateway token to hand to the SDK. A gateway token identifies the
// gateway and authorizes nothing by itself (purchases need the server's API credentials), so a
// merchant page can hold it. 404 until AFTERPAY_GATEWAY_TOKEN_NEW is set.
export const getAfterpayGatewayToken = (_req: Request, res: Response): void => {
  if (!config.afterpayGatewayToken) {
    res.status(404).json({ error: 'Afterpay gateway is not configured on the server' });
    return;
  }
  res.json({ gatewayToken: config.afterpayGatewayToken });
};
