module.exports = {
  ...require("./jest.speaking.config.cjs"),
  roots: ["<rootDir>/src/lib"],
  testMatch: ["**/question-image.test.tsx"],
};