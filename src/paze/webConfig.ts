import { PAZE_ENVIRONMENTS, PazeEnvironment } from './pazeClient';

// The Paze settings the web demo page (src/static/paze/) uses. None of these are secret: Paze's
// web SDK puts them in the page.

export interface PazeWebConfig {
  environment: PazeEnvironment;
  checkoutHost: string;
  clientConfig: { id: string; name: string; profileId: string };
}

export interface PazeWebSettings {
  environment: PazeEnvironment | null;
  clientId: string;
  clientName: string;
  profileId: string;
}

// The CAT client the page had built in before the settings existed. Used whenever the settings
// are incomplete, so an app without them (or with a mistyped PAZE_ENVIRONMENT) keeps the web demo
// working as it did.
export const DEFAULT_PAZE_WEB_CONFIG: PazeWebConfig = {
  environment: 'cat',
  checkoutHost: PAZE_ENVIRONMENTS.cat.checkoutHost,
  clientConfig: {
    id: 'Q8U2W6W9EYCO205KT5LO13iO4a4w6J-fjAjd51d2qYk96jx2M',
    name: 'Spreedly',
    profileId: 'Spreedly',
  },
};

export const resolvePazeWebConfig = (
  settings: PazeWebSettings
): PazeWebConfig => {
  const { environment, clientId, clientName, profileId } = settings;
  if (!environment || !clientId || !clientName || !profileId) {
    return DEFAULT_PAZE_WEB_CONFIG;
  }
  return {
    environment,
    checkoutHost: PAZE_ENVIRONMENTS[environment].checkoutHost,
    clientConfig: { id: clientId, name: clientName, profileId },
  };
};
