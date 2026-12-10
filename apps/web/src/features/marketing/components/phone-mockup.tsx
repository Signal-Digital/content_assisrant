import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send } from "lucide-react";
import { DEMO_EXAMPLE } from "../demo-example";

/**
 * Téléphone affichant la publication réellement produite avec Brio (vidéo + légende),
 * présentée comme dans un fil d'actualité. Maquette générique : aucun logo ni charte d'un réseau social.
 */
export function PhoneMockup() {
  return (
    <figure className="mx-auto w-full max-w-[320px]" data-testid="exemple-publication">
      <div className="relative overflow-hidden rounded-[2.75rem] border-[10px] border-[#0d0f14] bg-white text-[#111] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/10">
        <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[11px] font-semibold">
          <span>9:41</span>
          <span className="h-5 w-20 rounded-full bg-[#0d0f14]" aria-hidden />
          <span aria-hidden>●●●</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-8 rounded-full" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[13px] font-semibold">brio</p>
            <p className="text-[11px] text-[#666]">{DEMO_EXAMPLE.idea.format} · {DEMO_EXAMPLE.idea.platform}</p>
          </div>
          <MoreHorizontal className="size-4" aria-hidden />
        </div>
        <video
          className="aspect-[4/5] w-full bg-black object-cover"
          src="/demo/brio-demo.mp4"
          poster="/demo/brio-demo.jpg"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="Vidéo réalisée avec Brio"
        />
        <div className="flex items-center gap-4 px-3 pt-2.5" aria-hidden>
          <Heart className="size-6" />
          <MessageCircle className="size-6" />
          <Send className="size-6" />
          <Bookmark className="ml-auto size-6" />
        </div>
        <div className="space-y-1 px-3 pb-5 pt-2 text-[13px] leading-snug">
          <p>
            <span className="font-semibold">brio </span>
            {DEMO_EXAMPLE.hook}
          </p>
          <p className="line-clamp-2 text-[#333]">{DEMO_EXAMPLE.body.slice(0, 2).join(" ")}</p>
          <p className="text-[#00376b]">{DEMO_EXAMPLE.hashtags.slice(0, 4).map((h) => `#${h}`).join(" ")}</p>
          <p className="text-[#888]">… plus</p>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-sm text-white/70">
        Le résultat réel : vidéo montée et légende rédigée avec Brio, sans retouche.
      </figcaption>
    </figure>
  );
}
