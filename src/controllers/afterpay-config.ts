import axios from 'axios';
import { Request, Response } from 'express';
import config from '../config';

// Afterpay recommends caching GET /v2/configuration for a day.
const AFTERPAY_API_BASE = {
  sandbox: 'https://global-api-sandbox.afterpay.com',
  production: 'https://global-api.afterpay.com',
} as const;
const MERCHANT_CONFIG_TTL_MS = 24 * 60 * 60 * 1000;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const EXPRESS_VERSION: string = require('express/package.json').version;
const afterpayUserAgent = (): string =>
  `SpreedlyWebSdkSampleApp/1.0 (Express/${EXPRESS_VERSION}; Node/${process.versions.node}; ` +
  `Merchant/${config.afterpayMerchantId}) ${config.publicAppOrigin}`;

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
    console.warn('Afterpay merchant-config: AFTERPAY_MERCHANT_ID and AFTERPAY_SECRET_KEY are not set');
    res.status(503).json({ error: 'Afterpay is not configured on this server.' });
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
        params: new URLSearchParams([
          ['include', 'publicid'],
          ['include', 'paybyinstallment'],
        ]),
        auth: { username: config.afterpayMerchantId, password: config.afterpaySecretKey },
        headers: {
          'User-Agent': afterpayUserAgent(),
          Accept: 'application/json',
        },
        timeout: 20000,
      }
    );
    data = response.data;
  } catch (error) {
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
