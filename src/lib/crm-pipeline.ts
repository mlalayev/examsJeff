import {z} from "zod";
export const crmPipelineFields={monthlyBudget:z.number().finite().min(0).max(1000000).nullable().optional(),uninterestedReason:z.string().trim().max(2000).nullable().optional(),nextFollowUpAt:z.string().date().nullable().optional()};
export function validateInterest(status:string,reason:string|null|undefined){if(status==="UNINTERESTED"&&!reason?.trim())throw new z.ZodError([{code:"custom",path:["uninterestedReason"],message:"Please enter a reason for being uninterested"}]);}
