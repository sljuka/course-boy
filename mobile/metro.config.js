// Metro, Expo's defaults plus the shared packages (SLJ-187). The phone uses
// them by path, not as npm workspace members (decided 2026-12-16): mobile/
// keeps its own install, and tsconfig `paths` map @matko/course,
// @matko/locales and @matko/p2p to ../packages/*/src. Metro only sees files
// in folders it watches, so it watches those. The packages it imports have no
// dependencies of their own (and lint keeps their imports extension-free), so
// nothing else is needed.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = ["course", "locales", "p2p"].map((name) => path.resolve(__dirname, "../packages", name, "src"));

module.exports = config;
