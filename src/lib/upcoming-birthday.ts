import {bakuDate} from "./register-dates";
export function daysUntilBirthday(birth:Date,now=new Date()){
 const today=new Date(bakuDate(now)+"T00:00:00Z");
 const next=(year:number)=>new Date(Date.UTC(year,birth.getUTCMonth(),Math.min(birth.getUTCDate(),new Date(Date.UTC(year,birth.getUTCMonth()+1,0)).getUTCDate())));
 let date=next(today.getUTCFullYear());if(date<today)date=next(today.getUTCFullYear()+1);
 return Math.round((date.getTime()-today.getTime())/86400000);
}
