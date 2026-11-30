import { Request, Response } from 'express';
import config from '../config';
import { resolvePazeWebConfig } from '../paze/webConfig';

// GET /api/v1/paze/web-config
// The Paze client settings and wallet host the web demo page needs. With PAZE_ENVIRONMENT,
// PAZE_CLIENT_ID, PAZE_CLIENT_NAME and PAZE_PROFILE_ID all set it follows them; otherwise it
// answers the built-in CAT client, so this route never fails.
export const getPazeWebConfig = (_req: Request, res: Response): void => {
  res.set('Cache-Control', 'no-store');
  res.json(
    resolvePazeWebConfig({
      environment: config.pazeEnvironment,
      clientId: config.pazeClientId,
      clientName: config.pazeClientName,
      profileId: config.pazeProfileId,
    })
  );
};
