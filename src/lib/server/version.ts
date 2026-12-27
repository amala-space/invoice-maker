import pkg from '../../../package.json';

/**
 * Version of the running build. CI stamps package.json from the release tag before
 * building, so a packaged desktop app reports exactly the release it was cut from.
 */
export const APP_VERSION: string = pkg.version;
