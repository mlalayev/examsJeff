module.exports = {
  ...require("./jest.speaking.config.cjs"),
  roots: ["<rootDir>/src/lib"],
  testMatch: [
    "**/general-text-import.test.ts",
    "**/general-import-ui.test.tsx",
  ],
};