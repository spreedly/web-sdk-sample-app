import axios from 'axios';
import { Request, Response } from 'express';

// Cash App grant IDs are GRG_ followed by letters, digits, '-', '_' and ':'.
const GRANT_ID_PATTERN = /^GRG_[A-Za-z0-9_:-]{1,1020}$/;
const MAX_ORDER_ID_LENGTH = 255;

// The demo's largest cart (5 of each product in src/static/cash-app-pay/products.js). The browser
// can send any amount, so the limit is enforced here. A real store charges its own order total.
export const MAX_PURCHASE_CENTS = 20500;

export interface CashAppPayPurchaseBody {
  transaction: {
    payment_method_token: string;
    amount: number;
    currency_code: string;
    order_id?: string;
    description: string;
    gateway_specific_fields: {
      afterpay: { grant_id: string; popup_origin_url: string };
    };
  };
}

export interface CashAppPayPurchaseDeps {
  gatewayToken: () => string;
  popupOriginUrl: string;
  isSpreedlyToken: (value: unknown) => value is string;
  /** Posts the purchase to Core and resolves to Core's response body */
  purchase: (
    gatewayToken: string,
    body: CashAppPayPurchaseBody
  ) => Promise<unknown>;
  sendCoreError: (error: unknown, res: Response) => void;
}

/** Only the transaction fields the page shows */
export const purchaseResult = (transaction: unknown) => {
  const t = (transaction ?? {}) as Record<string, unknown>;
  return {
    succeeded: t.succeeded === true,
    token: t.token,
    state: t.state,
    message: t.message,
    amount: t.amount,
  };
};

const coreTransaction = (data: unknown): unknown =>
  data && typeof data === 'object'
    ? (data as { transaction?: unknown }).transaction
    : undefined;

// POST /api/v1/cash-app-pay-purchase
// body: { payment_method_token, grant_id, amount (cents), currency_code?, order_id? }
export const createCashAppPayPurchaseHandler =
  (deps: CashAppPayPurchaseDeps) =>
  async (req: Request, res: Response): Promise<void> => {
    const gatewayToken = deps.gatewayToken();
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

    if (!deps.isSpreedlyToken(payment_method_token)) {
      res.status(422).json({ error: 'payment_method_token is required' });
      return;
    }
    if (typeof grant_id !== 'string' || !GRANT_ID_PATTERN.test(grant_id)) {
      res.status(422).json({ error: 'grant_id must be a Cash App grant ID' });
      return;
    }
    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > MAX_PURCHASE_CENTS
    ) {
      res.status(422).json({
        error: `amount must be a whole number of cents from 1 to ${MAX_PURCHASE_CENTS}`,
      });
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
      res.status(422).json({
        error: `order_id must be at most ${MAX_ORDER_ID_LENGTH} characters`,
      });
      return;
    }

    const body: CashAppPayPurchaseBody = {
      transaction: {
        payment_method_token,
        amount,
        currency_code,
        ...(order_id ? { order_id } : {}),
        description: 'Cash App Pay purchase',
        gateway_specific_fields: {
          afterpay: { grant_id, popup_origin_url: deps.popupOriginUrl },
        },
      },
    };

    try {
      const data = await deps.purchase(gatewayToken, body);
      res.json(purchaseResult(coreTransaction(data)));
    } catch (error) {
      // A failed purchase comes back as a 4xx with the whole transaction: return only its result.
      const transaction = axios.isAxiosError(error)
        ? coreTransaction(error.response?.data)
        : undefined;
      if (axios.isAxiosError(error) && error.response && transaction) {
        res.status(error.response.status).json(purchaseResult(transaction));
        return;
      }
      deps.sendCoreError(error, res);
    }
  };
