"use client";

import * as React from "react";
import { Button } from "./button";
import { Dialog,DialogClose,DialogContent,DialogDescription,DialogTitle,DialogTrigger } from "./dialog";

export function ConfirmAction({children,title,description,confirm,onConfirm}:{
  children:React.ReactElement;
  title:string;
  description:string;
  confirm:string;
  onConfirm:()=>Promise<void>;
}){
  const [open,setOpen]=React.useState(false);
  const [pending,setPending]=React.useState(false);
  async function submit(){
    if(pending)return;
    setPending(true);
    try { await onConfirm(); }
    finally {setPending(false);setOpen(false);}
  }
  return <Dialog open={open} onOpenChange={next=>{if(!pending)setOpen(next);}}>
    <DialogTrigger asChild>{children}</DialogTrigger>
    <DialogContent className="flex flex-col gap-4">
      <DialogTitle className="break-words pr-8">{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      <div className="flex flex-wrap justify-end gap-2">
        <DialogClose asChild><Button type="button" disabled={pending} variant="secondary">Go back</Button></DialogClose>
        <Button type="button" disabled={pending} onClick={submit}>{pending?"Saving…":confirm}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
