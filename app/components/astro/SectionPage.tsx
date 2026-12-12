"use client";

import { DashboardShell, EYEBROW } from "../prescription/DashboardShell";
import { Card } from "./shared";
import { ChartPageView } from "./ChartPageView";
import { YogView } from "./YogView";
import { AshtakvargView } from "./AshtakvargView";
import { DashaView } from "./DashaView";
import { DoshaView } from "./DoshaView";
import { KpView } from "./KpView";

export const SECTIONS: Record<string, { label: string; title: string; sub: string; soon?: string }> = {
  chart: { label: "Chart", title: "Chart", sub: "Lagna, Chandra, Navamsa and Chalit kundli with full planet details." },
  yog: { label: "Yog", title: "Yog", sub: "Raja, Dhana, Mahapurusha, Chandra, Surya and other yogs found in the chart." },
  ashtakvarg: { label: "Ashtakvarg", title: "Ashtakvarg", sub: "Sarvashtakvarga, Bhinnashtakvarga, Prastara, Shodhana, Pindas and transit." },
  dasha: { label: "Dasha", title: "Dasha", sub: "Vimshottari Mahadasha, Antardasha and Pratyantar with dates." },
  dosha: { label: "Dosha", title: "Dosha", sub: "Manglik, Kaal Sarp, Pitra, Guru Chandal, Grahan, Gand Mool, Sade Sati and more." },
  kp: { label: "KP", title: "KP Astrology", sub: "Krishnamurti ayanamsa, Placidus cusps, sub-lords, significators, ruling planets and events." },
  muhurat: { label: "Muhurat Finder", title: "Muhurat Finder", sub: "Find the right date and time for an event.", soon: "Muhurat Finder is being built. It will suggest auspicious dates for marriage, griha pravesh, vehicle purchase and more." },
  jaimini: { label: "Jaimini", title: "Jaimini Astrology", sub: "Chara Karakas, Karakamsha and Chara Dasha.", soon: "Jaimini module is being built. It will cover Chara Karakas, Karakamsha, Arudha padas and Chara Dasha." },
};

export function SectionPage({ section }: { section: string }) {
  const s = SECTIONS[section];
  return (
    <DashboardShell active={s.label}>
      <div className="mx-auto max-w-[1120px] space-y-5">
        <div>
          <p className={`${EYEBROW} text-[#8b2222]`}>Astro Tools</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#3a1210]">{s.title}</h1>
          <p className="mt-1 text-sm text-[#3b1d12]/70">{s.sub}</p>
        </div>
        {s.soon ? (
          <Card><div className="py-10 text-center"><p className="text-4xl">🛠️</p><p className="mt-3 font-serif text-2xl font-bold text-[#3a1210]">Coming Soon</p><p className="mx-auto mt-2 max-w-md text-sm text-ink/70">{s.soon}</p></div></Card>
        ) : section === "chart" ? <ChartPageView />
          : section === "yog" ? <YogView />
          : section === "ashtakvarg" ? <AshtakvargView />
          : section === "dasha" ? <DashaView />
          : section === "dosha" ? <DoshaView />
          : <KpView />}
      </div>
    </DashboardShell>
  );
}
