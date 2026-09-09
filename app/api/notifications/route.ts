import { env } from "cloudflare:workers";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
export async function GET(){if(!env.DB)return jsonError("Database unavailable.",503);const user=await getSessionUser();if(!user)return jsonError("Login required.",401);const result=await env.DB.prepare("SELECT id, case_id AS caseId, kind, title, body, read_at AS readAt, created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id).all();return jsonOk({notifications:result.results});}
