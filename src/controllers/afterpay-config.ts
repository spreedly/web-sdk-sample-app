import axios from 'axios';
import { Request, Response } from 'express';
import config from '../config';

// Afterpay recommends caching GET /v2/configuration for a day. A failed call is kept for a minute,
// and requests that arrive while a call is running share it, so an Afterpay outage doesn't turn
// every page load into another call with the merchant's credentials.
const AFTERPAY_API_BASE = {
  sandbox: 'https://global-api-sandbox.afterpay.com',
  production: 'https://global-api.afterpay.com',
} as const;
const MERCHANT_CONFIG_TTL_MS = 24 * 60 * 60 * 1000;
const MERCHANT_CONFIG_FAILURE_TTL_MS = 60 * 1000;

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

type MerchantConfigResult = { status: number; body: Record<string, unknown> };

let merchantConfigCache: { expiresAt: number; result: MerchantConfigResult } | null = null;
let merchantConfigRequest: Promise<MerchantConfigResult> | null = null;

const readMerchantConfig = async (): Promise<MerchantConfigResult> => {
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
    return { status: 502, body: { error: 'Could not read the Afterpay configuration.' } };
  }

  const currency = data?.maximumAmount?.currency;
  if (!data?.publicId || !currency) {
    return {
      status: 502,
      body: {
        error: !data?.publicId
          ? 'Afterpay returned no publicId (MPID) for this merchant.'
          : 'Afterpay returned no currency.',
      },
    };
  }
  // Pay-in-4 limits when Afterpay returns them; the top-level maximum can be the Pay Monthly one.
  const limits = data.payByInstallment ?? data;
  const placementIds = Object.fromEntries(
    Object.entries(config.afterpayPlacementIds).filter(([, id]) => id)
  );
  return {
    status: 200,
    body: {
      environment,
      mpid: data.publicId,
      currency,
      ...(limits.minimumAmount?.amount ? { minAmount: limits.minimumAmount.amount } : {}),
      ...(limits.maximumAmount?.amount ? { maxAmount: limits.maximumAmount.amount } : {}),
      ...(Object.keys(placementIds).length > 0 ? { placementIds } : {}),
    },
  };
};

export const getAfterpayMerchantConfig = async (_req: Request, res: Response): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  if (!config.afterpayMerchantId || !config.afterpaySecretKey) {
    console.warn('Afterpay merchant-config: AFTERPAY_MERCHANT_ID and AFTERPAY_SECRET_KEY are not set');
    res.status(503).json({ error: 'Afterpay is not configured on this server.' });
    return;
  }
  if (!merchantConfigCache || Date.now() >= merchantConfigCache.expiresAt) {
    if (!merchantConfigRequest) {
      merchantConfigRequest = readMerchantConfig()
        .then((result) => {
          const ttl = result.status === 200 ? MERCHANT_CONFIG_TTL_MS : MERCHANT_CONFIG_FAILURE_TTL_MS;
          merchantConfigCache = { expiresAt: Date.now() + ttl, result };
          return result;
        })
        .finally(() => {
          merchantConfigRequest = null;
        });
    }
    const result = await merchantConfigRequest;
    res.status(result.status).json(result.body);
    return;
  }
  res.status(merchantConfigCache.result.status).json(merchantConfigCache.result.body);
};
