module.exports = {
  ...require("./jest.speaking.config.cjs"),
  roots: ["<rootDir>/src/lib"],
  testMatch: [
    "**/schedule-workspace.test.tsx",
    "**/quick-lesson-feedback.test.tsx",
  ],
};