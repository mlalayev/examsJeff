/** @jest-environment jsdom */
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import ParentStudentPicker from "@/components/forms/ParentStudentPicker";
let host: HTMLDivElement, root: Root;
function Fixture() {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <>
      <ParentStudentPicker value={ids} onChange={setIds} />
      <output>{ids.join(",")}</output>
    </>
  );
}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  global.fetch = jest
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({ students: [{ id: "one", label: "First Student" }] }),
    });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const wait = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 250));
  });
test("selected students remain assigned after a new directory search", async () => {
  await act(async () => root.render(<Fixture />));
  await wait();
  await act(async () => {
    (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
  });
  expect(host.querySelector("output")?.textContent).toBe("one");
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: async () => ({ students: [{ id: "two", label: "Second Student" }] }),
  });
  await act(async () => {
    const input = host.querySelector("input[aria-label]") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, "Second");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait();
  await act(async () => {
    (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
  });
  expect(host.querySelector("output")?.textContent).toBe("one,two");
  expect(host.textContent).toContain("First Student");
  await act(async () => {
    (
      host.querySelector(
        '[aria-label="Remove First Student"]',
      ) as HTMLButtonElement
    ).click();
  });
  expect(host.querySelector("output")?.textContent).toBe("two");
});
test("search failures show retry rather than a misleading empty directory", async () => {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Unavailable" }),
  });
  await act(async () => root.render(<Fixture />));
  await wait();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    "Unavailable",
  );
  expect(host.textContent).not.toContain("No students found");
});
