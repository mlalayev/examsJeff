module.exports = {
  ...require("./jest.speaking.config.cjs"),
  testMatch: [
    "**/finance-report.test.ts",
    "**/boss-finance.test.ts",
    "**/boss-finance-page.test.tsx",
  ],
};
