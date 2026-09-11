import { redirect } from "next/navigation";import{isAdmin}from"@/lib/server/admin";import{AdminControlCentre}from"./admin-control-centre";
export const dynamic="force-dynamic";export default async function AdminControlPage(){if (!(await isAdmin())) redirect("/login");return <AdminControlCentre/>}
