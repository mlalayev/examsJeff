import {daysUntilBirthday} from "./upcoming-birthday";
test("birthdays roll over the year in Baku",()=>{expect(daysUntilBirthday(new Date("2000-01-01"),new Date("2026-12-30T21:00Z"))).toBe(1);});
test("today and leap birthday",()=>{expect(daysUntilBirthday(new Date("2000-11-27"),new Date("2026-11-26T21:00Z"))).toBe(0);expect(daysUntilBirthday(new Date("2000-02-29"),new Date("2027-02-27T10:00Z"))).toBe(1);});
