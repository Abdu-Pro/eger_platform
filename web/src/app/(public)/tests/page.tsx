import { Hub } from "@/features/exams/guide";
import { guardPage } from "@/server/owner-access";
export default async function Page(){ await guardPage("/tests"); return <Hub />; }
