/** @jest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import BossFinance from "@/app/dashboard/boss/finance/page";
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: any) => <a {...props}>{children}</a>,
}));
let host: HTMLDivElement, root: Root;
const data = {
  salaryLedger: [],
  ledger: [],
  payments: [
    {
      id: "p",
      classId: "sat",
      teacherId: "teacher",
      studentId: "student",
      year: 2026,
      month: 12,
      expected: 300,
      paid: 200,
    },
  ],
  classes: [
    { id: "sat", name: "SAT Math", teacherId: "teacher", branchId: null },
  ],
  teachers: [{ id: "teacher", name: "Teacher One", branchId: null }],
  branches: [],
};
const click = async (text: string) => {
  const button = Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  );
  expect(button).toBeTruthy();
  await act(async () => button!.click());
};
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => data });
  Object.defineProperty(global.crypto, "randomUUID", {
    configurable: true,
    value: () => "367d02a0-d2db-46f7-839c-4da31254a93d",
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});
test("subject tab and teacher salary form use loaded records and a manually entered amount", async () => {
  await act(async () => root.render(<BossFinance />));
  await act(async () => {
    const month = host.querySelector(
      '[aria-label="Month"]',
    ) as HTMLSelectElement;
    month.value = "12";
    month.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await click("Subjects");
  expect(host.textContent).toContain("SAT Math");
  expect(host.textContent).toContain("200.00 AZN");
  await click("Teachers & salaries");
  await click("Record salary");
  const dialog = host.querySelector('[role="dialog"]')!;
  expect(dialog).toBeTruthy();
  expect(
    (dialog.querySelector('input[type="number"]') as HTMLInputElement).value,
  ).toBe("");
  expect(
    (
      dialog.querySelector('input[type="month"]') as HTMLInputElement
    ).value.endsWith("-12"),
  ).toBe(true);
  expect(dialog.textContent).toContain("Teacher One");
  await act(async () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  expect(host.querySelector('[role="dialog"]')).toBeNull();
});
test("server failure is visible and cannot be mistaken for zero revenue", async () => {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Finance unavailable" }),
  });
  await act(async () => root.render(<BossFinance />));
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(
    "Finance unavailable",
  );
  expect(host.textContent).not.toContain("Ledger net");
  expect(
    (
      Array.from(host.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Add income"),
      ) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
