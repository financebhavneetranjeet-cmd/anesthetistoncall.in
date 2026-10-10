"use client";
import { loadGoogleMaps } from "@/lib/google-maps-loader";
import { useEffect, useRef, useState } from "react";

type Point={id:string;name:string;latitude:number;longitude:number};
type Hospital={name:string;latitude:number;longitude:number};
type Maps={Map:new(element:HTMLElement,options:object)=>{fitBounds(bounds:unknown):void;panTo(point:{lat:number;lng:number}):void;setZoom(zoom:number):void};Marker:new(options:object)=>unknown;LatLngBounds:new()=>{extend(point:{lat:number;lng:number}):void}};

export function CaseResponderMap({hospital,responders,selectedId}:{hospital:Hospital;responders:Point[];selectedId:string|null}){
  const element=useRef<HTMLDivElement|null>(null),mapRef=useRef<InstanceType<Maps["Map"]>|null>(null),[error,setError]=useState("");
  useEffect(()=>{let active=true;(async()=>{try{const response=await fetch("/api/places/config"),payload=await response.json() as{apiKey?:string;error?:{message?:string}};if(!response.ok||!payload.apiKey)throw new Error(payload.error?.message??"Map is unavailable.");const maps=await loadGoogleMaps<Maps>(payload.apiKey);if(!active||!element.current)return;setError("");const bounds=new maps.LatLngBounds(),hospitalPoint={lat:hospital.latitude,lng:hospital.longitude};const map=new maps.Map(element.current,{center:hospitalPoint,zoom:13,mapTypeControl:false,streetViewControl:false,fullscreenControl:false});mapRef.current=map;new maps.Marker({map,position:hospitalPoint,title:hospital.name,label:"H"});bounds.extend(hospitalPoint);for(const responder of responders){const point={lat:responder.latitude,lng:responder.longitude};new maps.Marker({map,position:point,title:responder.name,label:"A"});bounds.extend(point)}map.fitBounds(bounds)}catch(c){if(active)setError((c as Error).message)}})();return()=>{active=false}},[hospital,responders]);
  useEffect(()=>{const selected=responders.find(item=>item.id===selectedId);if(selected&&mapRef.current){mapRef.current.panTo({lat:selected.latitude,lng:selected.longitude});mapRef.current.setZoom(15)}},[responders,selectedId]);
  return <div className="overflow-hidden rounded-2xl border bg-slate-100"><div ref={element} className="h-64 w-full sm:h-80" aria-label="Hospital and responding anaesthetists map"/>{error&&<p role="alert" className="border-t bg-red-50 p-3 text-sm text-red-700">{error}</p>}<p className="border-t bg-white px-4 py-3 text-xs text-slate-500">H = Hospital · A = Anaesthetist. Locations are visible only to the hospital that posted this case.</p></div>;
}
