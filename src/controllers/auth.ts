import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import config from '../config';
import { clientIp } from '../clientIp';
import { visitorIdOf } from '../visitorSession';

const ISSUE_LOG_INTERVAL_MS = 60_000;
const issued = {
  count: 0,
  visitors: new Set<string>(),
  ips: new Set<string>(),
};

const logIssuance = (): void => {
  if (issued.count === 0) return;
  const line =
    `auth_params_issued count=${issued.count} visitors=${issued.visitors.size} ` +
    `ips=${issued.ips.size} window_s=${ISSUE_LOG_INTERVAL_MS / 1000}`;
  if (issued.count > config.rateLimits.authIssueWarnPerMinute) {
    console.warn(
      `${line} above_threshold=${config.rateLimits.authIssueWarnPerMinute}`
    );
  } else {
    console.log(line);
  }
  issued.count = 0;
  issued.visitors.clear();
  issued.ips.clear();
};

setInterval(logIssuance, ISSUE_LOG_INTERVAL_MS).unref();

const noteIssued = (req: Request, res: Response): void => {
  issued.count++;
  // The sets only count distinct callers; hashing keeps raw ids and IPs out of memory dumps.
  const hash = (value: string) =>
    crypto.createHash('sha256').update(value).digest('base64url');
  issued.visitors.add(hash(visitorIdOf(res)));
  issued.ips.add(hash(clientIp(req, Boolean(config.edgeGuard))));
};

export const getAuthParams = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const privateKey = config.privateKey;
    const certificateToken = config.certificateToken;
    const uuid = crypto.randomUUID();
    const timestamp = Math.floor(Date.now() / 1000);
    const signatureData = `${uuid}${timestamp}${certificateToken}`;
    const environmentKey = config.spreedlyEnvironmentKey;

    if (!privateKey || !certificateToken) {
      console.error(
        'Error: PRIVATE_KEY and CERTIFICATE_TOKEN environment variables are required'
      );
      throw new Error(
        'PRIVATE_KEY and CERTIFICATE_TOKEN environment variables are required'
      );
    }

    try {
      const sign = crypto.createSign('SHA256');
      sign.write(signatureData);
      const signature = sign.sign(privateKey, 'base64');
      res.set('Cache-Control', 'no-store');
      res.json({
        nonce: uuid,
        timestamp,
        signature,
        certificateToken,
        environmentKey,
      });
      noteIssued(req, res);
    } catch {
      // The error can describe the private key, so it is not logged.
      console.error('Error generating signature');
      throw new Error('Error generating signature');
    }
  } catch (error) {
    next(error);
  }
};
