module.exports = {
  ...require("./jest.speaking.config.cjs"),
  testMatch: [
    "**/invalidated-results.test.ts",
    "**/parent-create.test.ts",
    "**/parent-portal.test.ts",
    "**/parent-portal-page.test.tsx",
    "**/parent-student-picker.test.tsx",
    "**/create-all-roles.test.ts",
  ],
};
