// Metro, Expo's defaults plus the shared course package (SLJ-187): the phone
// imports @matko/course from ../packages/course (tsconfig `paths`), outside
// this folder, so Metro has to watch it. The package has no dependencies of
// its own, so nothing else is needed until the phone joins the npm workspace
// (step 5), when this config moves to the workspace's shape.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../packages/course")];

module.exports = config;
