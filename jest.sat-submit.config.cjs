module.exports = {
  ...require("./jest.speaking.config.cjs"),
  roots: ["<rootDir>/src/lib"],
  testMatch: ["**/sat-submit-diagnostic.test.tsx"],
};