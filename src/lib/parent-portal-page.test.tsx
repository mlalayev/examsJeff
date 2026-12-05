/** @jest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import ParentDashboard from "@/app/dashboard/parent/page";
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...p }: any) => <a {...p}>{children}</a>,
}));
let host: HTMLDivElement, root: Root;
const children = [
  { id: "one", name: "First Student" },
  { id: "two", name: "Second Student" },
];
const data = {
  children,
  studentId: "one",
  attempts: [
    {
      id: "a",
      title: "Math exam",
      group: "SAT · MATH",
      status: "SUBMITTED",
      date: "2026-12-04",
      percent: 80,
      canView: true,
    },
    {
      id: "b",
      title: "Unfinished exam",
      group: "SAT · MATH",
      status: "IN_PROGRESS",
      date: "2026-12-04",
      percent: null,
      canView: false,
    },
  ],
  reports: [
    {
      id: "r",
      kind: "Weekly",
      date: "2026-12-01",
      subject: "Math",
      text: "Saved teacher feedback",
      updatedAt: "2026-12-04",
    },
  ],
};
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => data });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const click = async (text: string) => {
  const button = Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  )!;
  expect(button).toBeTruthy();
  await act(async () => button.click());
};
test("renders progress, saved reports and only completed result links", async () => {
  await act(async () => root.render(<ParentDashboard />));
  expect(host.querySelector('svg[role="img"]')).toBeTruthy();
  expect(host.textContent).toContain("Saved teacher feedback");
  await click("Reports");
  expect(host.querySelector("details")?.textContent).toContain(
    "Saved teacher feedback",
  );
  await click("Exam history");
  expect(host.querySelector('a[href="/attempts/a/results"]')).toBeTruthy();
  expect(host.querySelector('a[href="/attempts/b/results"]')).toBeNull();
});
test("changing assigned student loads that student and removes previous content", async () => {
  await act(async () => root.render(<ParentDashboard />));
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({
      children,
      studentId: "two",
      reports: [],
      attempts: [],
    }),
  });
  await act(async () => {
    const select = host.querySelector(
      '[aria-label="Student"]',
    ) as HTMLSelectElement;
    select.value = "two";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect((global.fetch as jest.Mock).mock.calls.at(-1)[0]).toContain(
    "studentId=two",
  );
  expect(host.textContent).not.toContain("Saved teacher feedback");
  expect(host.textContent).toContain("Progress appears after");
});
test("empty assignment and API errors have clear states", async () => {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({
      children: [],
      studentId: null,
      attempts: [],
      reports: [],
    }),
  });
  await act(async () => root.render(<ParentDashboard />));
  expect(host.textContent).toContain("No students assigned yet");
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Access denied" }),
  });
  await act(async () => {
    (
      host.querySelector(
        '[aria-label="Refresh student information"]',
      ) as HTMLButtonElement
    ).click();
  });
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    "Access denied",
  );
});
