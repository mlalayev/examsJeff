import {bakuMonth,monthEndExclusive} from "./student-directory-month";
test("Baku month changes at UTC 20:00",()=>{expect(bakuMonth(new Date("2026-11-30T19:59:59Z"))).toBe("2026-11");expect(bakuMonth(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12");});
test("month boundary supports year rollover and leap years",()=>{expect(monthEndExclusive("2026-12").toISOString()).toBe("2026-12-31T20:00:00.000Z");expect(monthEndExclusive("2028-02").toISOString()).toBe("2028-02-29T20:00:00.000Z");expect(()=>monthEndExclusive("2026-13")).toThrow();});
