import { env } from "cloudflare:workers";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
export async function POST(_: Request, { params }: { params: Promise<{id:string}> }) { if (!env.DB) return jsonError("Database unavailable.",503); const user=await getSessionUser(); if(!user?.hospitalId)return jsonError("Hospital access required.",403); const {id}=await params; const result=await env.DB.prepare("UPDATE cases SET status = 'completed', closed_at = CURRENT_TIMESTAMP WHERE id = ? AND hospital_id = ? AND status = 'assigned'").bind(id,user.hospitalId).run(); if(!result.meta.changes)return jsonError("Assigned case not found.",404); return jsonOk({case:{id,status:"completed"}}); }
