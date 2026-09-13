import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server/session";
import { HospitalProfileLocation } from "./profile-location";
export const dynamic="force-dynamic";
export default async function HospitalProfilePage(){const user=await getSessionUser();if(!user)redirect("/login");if(user.role!=="hospital"||!user.hospitalId)redirect("/");const hospital=env.DB?await env.DB.prepare("SELECT name,address,google_place_id AS placeId,latitude,longitude,google_maps_url AS googleMapsUri,approval_status AS approvalStatus FROM hospitals WHERE id=? LIMIT 1").bind(user.hospitalId).first<{name:string;address:string;placeId:string;latitude:string;longitude:string;googleMapsUri:string;approvalStatus:string}>():null;if(!hospital)redirect("/account/pending");return <HospitalProfileLocation initial={{...hospital,latitude:Number(hospital.latitude),longitude:Number(hospital.longitude)}}/>;}
