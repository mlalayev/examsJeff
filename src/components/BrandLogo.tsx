import Image from "next/image";

/** Original artwork has generous transparent margins; crop only its display viewport. */
export default function BrandLogo() {
  return <span className="relative block h-12 w-40 shrink-0 overflow-hidden">
    <Image src="/JEFFExamsAcademicLogo.png" alt="JEFF Exams" width={1456} height={1088} priority className="absolute max-w-none" style={{width: "114.2%", height: "auto", left: "-7.1%", top: "-105%"}} />
  </span>;
}
