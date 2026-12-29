import { toast } from "sonner";

export async function copyLink(path:string){
  const url = new URL(path, window.location.origin).href;
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied.");
  } catch {
    toast.error("Clipboard unavailable. Copy this link manually.",{description:url,duration:10000});
  }
}
