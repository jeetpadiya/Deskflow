"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";
import { visitTime } from "@/lib/business-time";
import type { AppointmentItem } from "@/lib/types";

type Receipt = Pick<AppointmentItem,"_id"|"startTime"|"status"|"paymentStatus">;
export type BookingResult = (Receipt & {manageToken:string; paymentRequired?:false}) | Hold;
export interface Hold {
  manageToken:string;
  paymentRequired:true;
  appointment:Receipt;
  holdExpiresAt:string;
  razorpay:{
    keyId:string; orderId:string; amount:number; currency:string;
    businessName:string; serviceName:string;
  };
}

interface Payment {
  razorpay_order_id:string;
  razorpay_payment_id:string;
  razorpay_signature:string;
}

declare global {
  interface Window {
    Razorpay?: new (options:Record<string,unknown>)=>{open:()=>void};
  }
}

function loadCheckout(){
  if(window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise<NonNullable<Window["Razorpay"]>>((resolve,reject)=>{
    const script=document.createElement("script");
    function failed(){
      window.clearTimeout(timer);
      script.remove();
      reject(new Error("Checkout could not load. Check your connection and try again."));
    }
    const timer=window.setTimeout(failed,10000);
    script.src="https://checkout.razorpay.com/v1/checkout.js";
    script.async=true;
    script.onload=()=>{
      window.clearTimeout(timer);
      if (window.Razorpay) resolve(window.Razorpay);
      else failed();
    };
    script.onerror=failed;
    document.body.appendChild(script);
  });
}

export function DepositCheckout({hold,timezone,prefill,onConfirmed,onReleased}:{
  hold:Hold; timezone:string; prefill:{name:string;email:string;contact:string};
  onConfirmed:(token:string,start:string)=>void; onReleased:()=>void;
}){
  const [phase,setPhase]=React.useState<"ready"|"opening"|"checking"|"released">("ready");
  const [message,setMessage]=React.useState("");
  const [now,setNow]=React.useState(Date.now);
  const [checking,setChecking]=React.useState(false);
  const {appointment,manageToken,razorpay,holdExpiresAt}=hold;
  const expires=Date.parse(holdExpiresAt);
  const expired=now>=expires;
  const path="/api/appointments/manage/"+encodeURIComponent(manageToken);
  const locked=React.useRef(false);

  const accept=React.useCallback((visit:Receipt)=>{
    if(visit._id!==appointment._id) throw new Error("Unexpected booking");
    if(visit.status==="confirmed" && visit.paymentStatus==="paid"){
      onConfirmed(manageToken,visit.startTime);
      return true;
    }
    if(visit.status==="cancelled"){
      setPhase("released");
      setMessage(visit.paymentStatus==="expired" ? "This slot has been released." : "This booking was cancelled. Open the booking for refund details.");
      return true;
    }
    return false;
  },[appointment._id,manageToken,onConfirmed]);

  const check=React.useCallback(async ()=>{
    if(locked.current)return;
    locked.current=true;
    setChecking(true);
    try{
      const visit=await apiFetch<Receipt>(path);
      if(!accept(visit)) setMessage("Confirmation is still pending. If you paid, wait for the status to update.");
    }catch{
      setMessage("Could not check the payment. Check your connection and try again.");
    }finally{
      setChecking(false);
      locked.current=false;
    }
  },[path,accept]);

  React.useEffect(()=>{
    if(phase==="released")return;
    const clock=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(clock);
  },[phase]);

  React.useEffect(()=>{
    if(phase!=="checking" && !(expired && phase==="ready"))return;
    // Stop background requests after the normal reconciliation window.
    const timer=window.setInterval(()=>{
      if(Date.now()>expires+120000) window.clearInterval(timer);
      else if(!document.hidden) void check();
    },6000);
    return ()=>window.clearInterval(timer);
  },[phase,expired,expires,check]);

  async function verify(payment:Payment){
    setPhase("checking");
    setMessage("Checking your payment. Please keep this page open.");
    try{
      const visit=await apiFetch<Receipt>("/api/appointments/verify-payment",{
        method:"POST",body:JSON.stringify({
          appointmentId:appointment._id, razorpayOrderId:payment.razorpay_order_id,
          razorpayPaymentId:payment.razorpay_payment_id, razorpaySignature:payment.razorpay_signature,
        })
      });
      if(!accept(visit))setMessage("Waiting for payment confirmation. Please do not pay again.");
    }catch{
      setMessage("Payment confirmation is delayed. Please do not pay again. Check your booking status below.");
    }
  }

  async function pay(){
    if(locked.current || phase!=="ready" || Date.now()>=expires)return;
    locked.current=true;
    setPhase("opening");
    setMessage("");
    let submitted=false;
    try{
      const visit=await apiFetch<Receipt>(path);
      if(accept(visit))return;
      if(visit.status!=="pending"||visit.paymentStatus!=="pending")throw new Error("Check the booking status before paying.");
      const Razorpay=await loadCheckout();
      const seconds=Math.floor((expires-Date.now())/1000);
      if(seconds<=0){ setPhase("ready");return; }
      const checkout=new Razorpay({
        key:razorpay.keyId, order_id:razorpay.orderId, amount:razorpay.amount,
        currency:razorpay.currency, name:razorpay.businessName,
        description:"Deposit for "+razorpay.serviceName,prefill,timeout:seconds,
        theme:{color:"#181818"},
        handler:(payment:Payment)=>{
          if(submitted)return;
          submitted=true;
          void verify(payment);
        },
        modal:{ondismiss:()=>{
          if(submitted)return;
          setMessage("Checkout closed. Resume this payment while your slot is held.");
          setPhase("ready");
        }},
      });
      checkout.open();
    }catch(err){
      setPhase("ready");
      setMessage(err instanceof Error ? err.message : "Checkout could not open. Try again.");
    }finally{
      locked.current=false;
    }
  }

  const remaining=Math.max(0,Math.ceil((expires-now)/1000));
  const amount=new Intl.NumberFormat("en-IN",{style:"currency",currency:razorpay.currency}).format(razorpay.amount/100);
  return <Card className="mx-auto flex w-full max-w-lg flex-col gap-4 p-6">
    <h2 className="heading-4">{phase==="released" ? "Booking cancelled" : phase==="checking" ? "Checking payment" : expired ? "Hold time ended" : "Complete your booking"}</h2>
    <div className="flex flex-col gap-2 rounded-lg bg-[#1F1F1F] p-4">
      <span className="title-3">{razorpay.serviceName}</span>
      <span className="body-6">{visitTime(appointment.startTime,timezone)}</span>
      <span className="title-4">Deposit {amount}</span>
    </div>
    {!expired && phase!=="released" && <p className="body-6 text-[#9B9B9B]">Time left to pay <span role="timer" className="font-mono text-white">{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</span></p>}
    {message && <p className="body-6" role="status">{message}</p>}
    {phase==="ready" && !expired && <Button disabled={checking} onClick={pay}>Pay {amount}</Button>}
    {phase==="opening" && <Button disabled>Opening checkout…</Button>}
    {phase==="released" ? <Button onClick={onReleased}>Choose another time</Button> :
      phase!=="opening" && <Button variant="secondary" disabled={checking} onClick={check}>{checking?"Checking…":"Check booking status"}</Button>}
    <Button asChild variant="ghost"><Link prefetch={false} href={"/manage/"+manageToken}>Manage booking</Link></Button>
  </Card>;
}
