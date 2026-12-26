/** Jest config for component render tests (jest-expo, pnpm layout). */
// babel-preset-expo is a dependency of expo (not top level under pnpm), so
// resolve it from there. Kept inline so the app's Metro build is untouched.
const babelPresetExpo = require.resolve("babel-preset-expo", {
  paths: [require.resolve("expo/package.json")],
});

module.exports = {
  preset: "jest-expo/android",
  transform: {
    "\\.[jt]sx?$": [
      "babel-jest",
      { configFile: false, babelrc: false, presets: [babelPresetExpo] },
    ],
  },
  testMatch: ["<rootDir>/__tests__/**/*.test.tsx"],
  setupFiles: ["<rootDir>/__tests__/setup.ts"],
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|phosphor-react-native|react-native-svg|socket\\.io-client|engine\\.io-client|moment))",
  ],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
};
