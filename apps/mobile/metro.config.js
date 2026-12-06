// Learn more: https://docs.expo.dev/guides/customizing-metro/
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

/**
 * zeego 3.0.6 pins exact peer versions of these two packages, so npm installs a second, older
 * copy at the repo root for it. Native code is autolinked from this app's copies (newer
 * releases that build with React Native 0.85), so make zeego's JavaScript use the same copies.
 */
const PINNED_TO_APP = ["react-native-ios-context-menu", "react-native-ios-utilities"];
const appModules = path.join(__dirname, "node_modules");

const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const pinned = PINNED_TO_APP.find((name) => moduleName === name || moduleName.startsWith(`${name}/`));
  const resolve = upstreamResolve ?? context.resolveRequest;
  if (pinned) {
    // Resolve as if imported from inside this app, so the app's node_modules copy wins.
    return resolve(
      { ...context, originModulePath: path.join(appModules, ".metro-pinned.js") },
      moduleName,
      platform,
    );
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
