"use client";

import * as React from "react";
import { apiFetch } from "@/lib/api";

interface Slot { startTime:string;endTime:string }

export function useAvailability(businessId:string|undefined, serviceId:string|undefined, date:string, staffId?:string) {
  const [version,refresh]=React.useReducer((value:number)=>value+1,0);
  const params = businessId && serviceId && date ? new URLSearchParams({businessId,serviceId,date}) : undefined;
  if(staffId) params?.set("staffId",staffId);
  const path=params && "/api/appointments/availability?"+params.toString();
  const key=version+"/"+path;
  const [result,setResult]=React.useState<{key:string;slots:Slot[];selection:string;error?:string}>();
  React.useEffect(()=>{
    if(!path)return;
    const controller=new AbortController();
    apiFetch<Slot[]>(path,{signal:controller.signal}).then(slots=>{
      if(!controller.signal.aborted)setResult({key,slots,selection:slots[0]?.startTime ?? ""});
    }).catch(()=>{
      if(!controller.signal.aborted)setResult({key,slots:[],selection:"",error:"Could not load available times."});
    });
    return ()=>controller.abort();
  },[path,key]);
  const current=result?.key===key?result:undefined;
  return {
    loadingSlots:Boolean(path && !current),slots:current?.slots ?? [],
    selectedSlot:current?.selection ?? "",slotError:current?.error,refresh,
    setSelectedSlot:(selection:string)=>setResult(old=>old?.key===key?{...old,selection}:old),
  };
}
