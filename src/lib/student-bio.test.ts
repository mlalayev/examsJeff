import {studentBioSchema} from "./student-bio";
const valid={notes:"Meeting notes",university:"Oxford",parentIds:["p"],lastParentMeeting:"2026-11-25"};
test("rejects impossible calendar dates",()=>{expect(studentBioSchema.safeParse({...valid,lastParentMeeting:"2026-02-30"}).success).toBe(false);});
test("supports clearing optional details and deduplicates parents",()=>{expect(studentBioSchema.parse({...valid,parentIds:["p","p"],lastParentMeeting:null}).parentIds).toEqual(["p"]);expect(studentBioSchema.safeParse({...valid,notes:"",university:"",parentIds:[]}).success).toBe(true);});
test("limits notes and parent selections",()=>{expect(studentBioSchema.safeParse({...valid,notes:"a".repeat(20001)}).success).toBe(false);expect(studentBioSchema.safeParse({...valid,parentIds:Array(11).fill("p")}).success).toBe(false);});
