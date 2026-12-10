import type { ReactNode } from "react";
import { ArrowRight, CalendarDays, Globe2, Hotel, Plane, Sparkles } from "lucide-react";
import { SEO } from "../SEO";
import { useLanguage } from "../LanguageContext";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { useContactModal } from "../ContactModal";
import { usePageContent } from '../storyblok';

const HERO_IMAGE = "https://ik.imagekit.io/r2yqrg6np/Wedding/Paarfotos/250830_LJ_152738_0428(LowRes).jpg?updatedAt=1773007053353";

const examples = [
  { place: "Ort & Ablauf", package: "Datum und Location", travel: "Wege gemeinsam planen", hotel: "Zeit für eure Menschen", fee: "Realistische Zeitfenster", total: "Individuell abgestimmt" },
  { place: "Foto & Film", package: "Die passende Begleitung", travel: "Umfang nach euren Wünschen", hotel: "Personelle Umsetzung vorab klären", fee: "Lieferung nach Vereinbarung", total: "Auf Anfrage" },
  { place: "Reise & Unterkunft", package: "Anreise nachvollziehbar kalkuliert", travel: "Reisetage nach Vereinbarung", hotel: "Unterkunft bei Bedarf", fee: "Alle Positionen im Angebot", total: "Transparent geplant" },
];

export function DestinationWeddingPage() {
  const { lang } = useLanguage();
  const { openContact } = useContactModal();
  const { getText, getAsset } = usePageContent('destination', lang);

  return (
    <>
      <SEO
        title="Destination Wedding Fotograf | Mario Schubert Photography"
        description="Destination Wedding Fotografie und Video in Europa und weltweit, transparent kalkuliert mit Paket, Reise, Unterkunft und Blocking-Fee."
        canonical="/destination-wedding"
        keywords="Destination Wedding Fotograf, Hochzeit Mallorca Fotograf, Hochzeit Toskana Fotograf, Wedding Photographer Europe"
        lang={lang}
        ogImage={HERO_IMAGE}
      />

      <section className="relative min-h-[68vh] overflow-hidden bg-black text-white">
        <ImageWithFallback src={getAsset('hero_image', HERO_IMAGE)} alt="Destination Wedding Fotografie" className="absolute inset-0 w-full h-full object-cover opacity-65" sizes="100vw" fetchPriority="high" />
        <div className="absolute inset-0 bg-black/35" />
        <div className="relative max-w-7xl mx-auto px-4 py-28 md:py-40">
          <p className="text-white/70 text-[0.75rem] tracking-[0.3em] uppercase mb-5">Destination Wedding</p>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(3rem, 8vw, 6.5rem)", fontWeight: 300, lineHeight: 0.95 }}>
            {getText('hero_line1', lang === 'de' ? 'Wo ihr heiratet.' : 'Where you marry.')}<br />{getText('hero_line2', lang === 'de' ? 'Gemeinsam geplant.' : 'Planned together.')}
          </h1>
          <p className="mt-7 max-w-2xl text-white/75 leading-relaxed">
            {getText('intro', '')}
          </p>
        </div>
      </section>

      <section className="px-4 py-20 md:py-28 bg-[#f8f7f5]">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-20">
          <div>
            <p className="text-[0.75rem] tracking-[0.3em] uppercase text-black/45 mb-4">So wird kalkuliert</p>
            <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: "clamp(2rem, 4vw, 3.5rem)", fontWeight: 700, lineHeight: 1.05 }}>
              {getText('planning_title', '')}
            </h2>
            <p className="mt-6 text-black/65 leading-relaxed">
              {getText('planning_text', '')}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Info icon={<Sparkles className="w-5 h-5" />} title={getText('info1_title', lang === 'de' ? 'Die passende Begleitung' : 'The right coverage')} text={getText('info1_text', lang === 'de' ? 'Fotografie, Film oder beides: Den Umfang stimmen wir auf euren Tag ab.' : 'Photography, film or both: we agree coverage to suit your day.')} />
            <Info icon={<Plane className="w-5 h-5" />} title={getText('info2_title', lang === 'de' ? 'Reise transparent' : 'Transparent travel')} text={getText('info2_text', lang === 'de' ? 'Anreise und Fahrtwege werden nachvollziehbar kalkuliert.' : 'Travel and routes are calculated clearly.')} />
            <Info icon={<Hotel className="w-5 h-5" />} title={getText('info3_title', lang === 'de' ? 'Unterkunft' : 'Accommodation')} text={getText('info3_text', lang === 'de' ? 'Eine nötige Übernachtung vereinbaren wir vorab.' : 'Any necessary overnight stay is agreed in advance.')} />
            <Info icon={<CalendarDays className="w-5 h-5" />} title={getText('info4_title', lang === 'de' ? 'Reisetage' : 'Travel days')} text={getText('info4_text', lang === 'de' ? 'Den Zeitaufwand für die Anreise berücksichtigen wir im Angebot.' : 'Travel time is accounted for in your offer.')} />
          </div>
        </div>
      </section>

      <section className="px-4 py-20 md:py-28 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-3xl mb-10">
            <p className="text-[0.75rem] tracking-[0.3em] uppercase text-black/45 mb-4">{getText('planning_pretitle', lang === 'de' ? 'Gemeinsam planen' : 'Planning together')}</p>
            <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: "clamp(2rem, 4vw, 3.5rem)", fontWeight: 700, lineHeight: 1.05 }}>
              {getText('planning_heading', lang === 'de' ? 'Euer Wunschort. Mein persönliches Angebot.' : 'Your meaningful place. Your personal offer.')}
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {examples.map((fallback, i) => {
              const example = Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, getText(`example${i + 1}_${key}`, value)])) as typeof fallback;
              return (
              <article key={example.place} className="border border-black/10 p-5 bg-[#faf8f5]">
                <Globe2 className="w-5 h-5 text-black/45 mb-5" />
                <h3 className="text-xl font-semibold">{example.place}</h3>
                <div className="mt-5 space-y-2 text-sm text-black/60">
                  <p>{example.package}</p>
                  <p>{example.travel}</p>
                  <p>{example.hotel}</p>
                  <p>{example.fee}</p>
                </div>
                <p className="mt-5 pt-5 border-t border-black/10 font-semibold">{example.total}</p>
              </article>
            ); })}
          </div>
        </div>
      </section>

      <section className="px-4 py-20 md:py-28 bg-[#11100f] text-white">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-white/45 text-[0.75rem] tracking-[0.3em] uppercase mb-4">Gut zu wissen</p>
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.5rem, 6vw, 5rem)", fontWeight: 300, lineHeight: 1 }}>
            {getText('process_title', '')}
          </h2>
          <p className="mt-6 text-white/65 leading-relaxed">
            {getText('process_text', '')}
          </p>
          <button onClick={() => openContact('wedding')} className="mt-8 inline-flex items-center gap-2 border border-white px-8 py-3 text-[0.8rem] tracking-[0.15em] uppercase hover:bg-white hover:text-black transition-colors">
            {getText('cta_button', 'Destination anfragen')} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </>
  );
}

function Info({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <article className="bg-white border border-black/10 p-5">
      <div className="text-black/45 mb-4">{icon}</div>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-black/60 leading-relaxed">{text}</p>
    </article>
  );
}
