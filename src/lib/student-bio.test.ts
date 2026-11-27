import {studentBioSchema} from "./student-bio";
const valid={notes:"Meeting notes",university:"Oxford",parentIds:["p"],lastParentMeeting:"2026-11-25"};
test("rejects impossible calendar dates",()=>{expect(studentBioSchema.safeParse({...valid,lastParentMeeting:"2026-02-30"}).success).toBe(false);});
test("supports clearing optional details and deduplicates parents",()=>{expect(studentBioSchema.parse({...valid,parentIds:["p","p"],lastParentMeeting:null}).parentIds).toEqual(["p"]);expect(studentBioSchema.safeParse({...valid,notes:"",university:"",parentIds:[]}).success).toBe(true);});
test("limits notes and parent selections",()=>{expect(studentBioSchema.safeParse({...valid,notes:"a".repeat(20001)}).success).toBe(false);expect(studentBioSchema.safeParse({...valid,parentIds:Array(11).fill("p")}).success).toBe(false);});

test("multiple meetings keep independent topics and notes",()=>{const meetings=[{id:"1",date:"2026-11-27",time:"14:00",topics:["Attendance"],notes:"First meeting"},{id:"2",date:"2026-12-02",time:"",topics:["University plans"],notes:"Follow up"}];expect(studentBioSchema.parse({...valid,meetings}).meetings).toEqual(meetings);expect(studentBioSchema.safeParse({...valid,meetings:[{...meetings[0],time:"25:70"}]}).success).toBe(false);});
