import { Request, Response } from 'express';
import config from '../config';
import { core, isSpreedlyToken, sendCoreError } from '../coreClient';

// Cash App grant IDs are GRG_ followed by letters, digits, '-', '_' and ':'.
const GRANT_ID_PATTERN = /^GRG_[A-Za-z0-9_:-]{1,1020}$/;
const MAX_ORDER_ID_LENGTH = 255;

export const getCashAppPayConfig = (_req: Request, res: Response): void => {
  const clientId = config.cashAppClientId || null;
  const merchantId = config.cashAppMerchantId || null;
  res.set('Cache-Control', 'no-store').json({
    clientId,
    merchantId,
    configured: Boolean(clientId && merchantId),
  });
};

// POST /api/v1/cash-app-pay-purchase
// body: { payment_method_token, grant_id, amount (cents), currency_code?, order_id? }
// Purchases on the Afterpay gateway with the token and grant the SDK's cashAppTokenGenerated gave
// the page.
export const createCashAppPayPurchase = async (
  req: Request,
  res: Response
): Promise<void> => {
  const gatewayToken = config.afterpayGatewayToken;
  if (!gatewayToken) {
    res.status(503).json({ error: 'not_configured' });
    return;
  }

  const {
    payment_method_token,
    grant_id,
    amount,
    currency_code = 'USD',
    order_id,
  } = req.body || {};

  if (!isSpreedlyToken(payment_method_token)) {
    res.status(422).json({ error: 'payment_method_token is required' });
    return;
  }
  if (typeof grant_id !== 'string' || !GRANT_ID_PATTERN.test(grant_id)) {
    res.status(422).json({ error: 'grant_id must be a Cash App grant ID' });
    return;
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    res
      .status(422)
      .json({ error: 'amount must be a positive integer in cents' });
    return;
  }
  if (currency_code !== 'USD') {
    res.status(422).json({ error: 'Cash App Pay only supports USD' });
    return;
  }
  if (
    order_id !== undefined &&
    (typeof order_id !== 'string' ||
      !order_id ||
      order_id.length > MAX_ORDER_ID_LENGTH)
  ) {
    res
      .status(422)
      .json({
        error: `order_id must be at most ${MAX_ORDER_ID_LENGTH} characters`,
      });
    return;
  }

  const body = {
    transaction: {
      payment_method_token,
      amount,
      currency_code,
      ...(order_id ? { order_id } : {}),
      description: 'Cash App Pay purchase',
      gateway_specific_fields: {
        afterpay: {
          grant_id,
          popup_origin_url: config.publicAppOrigin,
        },
      },
    },
  };

  try {
    const response = await core.post(
      `/v1/gateways/${gatewayToken}/purchase.json`,
      body
    );
    const transaction = response.data?.transaction;
    res.json({ success: transaction?.succeeded || false, transaction });
  } catch (error) {
    sendCoreError(error, res);
  }
};
