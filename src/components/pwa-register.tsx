"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, RefreshCw, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

/** Register in production only: development assets should never persist in the offline cache. */
export function PwaRegister() {
  const [waiting, setWaiting] = useState<ServiceWorkerRegistration | null>(null);
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const reloadAfterUpdate = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let mounted = true;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;

    const offerUpdate = () => {
      if (mounted && registration?.waiting && navigator.serviceWorker.controller) {
        setWaiting(registration);
        setOpen(true);
      }
    };
    const onStateChange = () => {
      if (installing?.state === "installed") offerUpdate();
    };
    const onUpdateFound = () => {
      installing?.removeEventListener("statechange", onStateChange);
      installing = registration?.installing ?? null;
      installing?.addEventListener("statechange", onStateChange);
    };
    const onControllerChange = () => {
      if (reloadAfterUpdate.current) window.location.reload();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((result) => {
      if (!mounted) return;
      registration = result;
      offerUpdate();
      result.addEventListener("updatefound", onUpdateFound);
    }).catch(() => {
      // Unsupported/private browsing contexts still retain the full online study experience.
    });

    return () => {
      mounted = false;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      registration?.removeEventListener("updatefound", onUpdateFound);
      installing?.removeEventListener("statechange", onStateChange);
    };
  }, []);

  const update = () => {
    if (!waiting?.waiting) { setOpen(false); return; }
    reloadAfterUpdate.current = true;
    setUpdating(true);
    waiting.waiting.postMessage({ type: "SKIP_WAITING" });
  };

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent>
      <DialogHeader><DialogTitle>Loopi có phiên bản mới</DialogTitle><DialogDescription>Tiến độ đã lưu trên thiết bị vẫn được giữ. Cập nhật sẽ tải lại trang; bạn có thể tiếp tục buổi học sau đó.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" onClick={() => setOpen(false)} disabled={updating}>Để sau</Button><Button onClick={update} disabled={updating}><RefreshCw className={updating ? "animate-spin" : ""} />{updating ? "Đang cập nhật…" : "Cập nhật ngay"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

/** Only visible when browser installation is available, or Safari supports Add to Home Screen. */
export function InstallButton({ className }: { className?: string }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) return;
    const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
    setIos(appleMobile && safari);
    const available = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPromptEvent); };
    const installed = () => { setPrompt(null); setIos(false); };
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("beforeinstallprompt", available); window.removeEventListener("appinstalled", installed); };
  }, []);

  const install = async () => {
    if (!prompt) { if (ios) setInstructions(true); return; }
    setBusy(true);
    try { await prompt.prompt(); await prompt.userChoice; }
    catch { /* The browser may revoke installation availability before the click completes. */ }
    finally { setPrompt(null); setBusy(false); }
  };

  if (!prompt && !ios) return null;
  return <>
    <Button variant="outline" size="sm" className={className} onClick={install} disabled={busy}><ArrowDownToLine />Thêm vào màn hình</Button>
    <Dialog open={instructions} onOpenChange={setInstructions}>
      <DialogContent><DialogHeader><DialogTitle>Mở Loopi nhanh hơn</DialogTitle><DialogDescription>Trên Safari, thêm trang vào màn hình chính để mở như một ứng dụng.</DialogDescription></DialogHeader>
        <ol className="space-y-3 text-sm leading-relaxed"><li className="flex gap-3"><span className="font-bold text-primary">1.</span><span>Chạm biểu tượng <Share className="mx-1 inline size-4" aria-label="Chia sẻ" /> <strong>Chia sẻ</strong> trên thanh công cụ Safari.</span></li><li className="flex gap-3"><span className="font-bold text-primary">2.</span><span>Chọn <strong>Thêm vào Màn hình chính</strong> rồi chọn <strong>Thêm</strong>.</span></li><li className="flex gap-3"><span className="font-bold text-primary">3.</span><span>Mở Loopi từ biểu tượng mới. Tiến độ lưu trong trình duyệt; hãy sao lưu trước khi chuyển thiết bị hoặc đổi cách mở.</span></li></ol>
        <DialogFooter><Button onClick={() => setInstructions(false)}>Đã hiểu</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
