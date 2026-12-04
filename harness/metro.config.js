// Expo's Metro config for an app inside the app-kit repository: it watches
// the repository, so the screen draws app-kit's components from `src/` as
// they are, and one copy of every package is installed at the root (the
// harness lists its packages for autolinking; nothing installs it). Lexical resolves to the one build this bundle is, as in the
// apps, or a bundle carries both.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '..')];
config.cacheStores = ({ FileStore }) => [new FileStore({ root: path.resolve(__dirname, '.metro-cache') })];

const lexicalBuild = process.env.NODE_ENV === 'production' ? 'production' : 'development';
config.resolver.resolveRequest = (context, moduleName, platform) =>
  context.resolveRequest(
    /^(lexical|@lexical\/[^/]+)(\/.*)?$/.test(moduleName)
      ? { ...context, unstable_conditionNames: [...context.unstable_conditionNames, lexicalBuild] }
      : context,
    moduleName,
    platform,
  );

module.exports = config;
