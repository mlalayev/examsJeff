import {z} from "zod";
export const studentBioSchema=z.object({notes:z.string().max(20000),university:z.string().trim().max(300),parentIds:z.array(z.string().min(1)).max(10).transform(ids=>[...new Set(ids)]),lastParentMeeting:z.string().nullable().refine(v=>!v || (/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v),"Invalid meeting date")});
