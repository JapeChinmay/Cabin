import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Cat care guide",
  description: "A friendly, shelter-style guide to adopting and caring for a cat, with sources.",
};

// Every claim here should be general, well established, and linked to a source below.
// Contributors: please keep it that way (see CONTRIBUTING.md, "Cat science").
const SOURCES = {
  icc: { name: "International Cat Care", href: "https://icatcare.org/" },
  aspca: { name: "ASPCA Animal Poison Control", href: "https://www.aspca.org/pet-care/animal-poison-control" },
  aafp: { name: "American Association of Feline Practitioners", href: "https://catvets.com/" },
  blink: {
    name: "Humphrey et al. (2020), The role of cat eye narrowing movements in cat–human communication, Scientific Reports",
    href: "https://doi.org/10.1038/s41598-020-73426-0",
  },
};

const SECTIONS = [
  { id: "before", emoji: "🏡", title: "Before you adopt" },
  { id: "shopping", emoji: "🛒", title: "Shopping list" },
  { id: "first-weeks", emoji: "🌱", title: "The first weeks" },
  { id: "daily", emoji: "🍽️", title: "Everyday care" },
  { id: "health", emoji: "🩺", title: "Health basics" },
  { id: "body-language", emoji: "😺", title: "Reading your cat" },
  { id: "vet-now", emoji: "🚨", title: "Call a vet now if…" },
  { id: "meetups", emoji: "🐾", title: "Is my cat ready for meetups?" },
];

function Section({ id, emoji, title, children, tone = "card" }: { id: string; emoji: string; title: string; children: ReactNode; tone?: string }) {
  return (
    <section id={id} className={`${tone} animate-fade-up scroll-mt-24 space-y-3 p-6 sm:p-8`}>
      <h2 className="flex items-center gap-3 text-2xl font-bold sm:text-3xl">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-2xl" aria-hidden>
          {emoji}
        </span>
        {title}
      </h2>
      <div className="space-y-3 text-[16px] leading-relaxed">{children}</div>
    </section>
  );
}

function Checklist({ items }: { items: ReactNode[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 rounded-2xl bg-canvas p-3 text-sm">
          <span className="text-good" aria-hidden>✓</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const Source = ({ s }: { s: { name: string; href: string } }) => (
  <a href={s.href} target="_blank" rel="noreferrer" className="link text-xs">
    {s.name} ↗
  </a>
);

export default function GuidePage() {
  return (
    <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
      <aside className="hidden lg:block">
        <nav aria-label="Guide sections" className="sticky top-24 space-y-1">
          <p className="eyebrow mb-2">On this page</p>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="block rounded-xl px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-primary-soft hover:text-primary">
              {s.emoji} {s.title}
            </a>
          ))}
        </nav>
      </aside>

      <div className="space-y-6">
        <header className="animate-fade-up overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary-soft via-canvas to-lavender-soft p-8 sm:p-12">
          <p className="eyebrow">Cabin cat care guide</p>
          <h1 className="mt-2 max-w-2xl text-4xl font-extrabold sm:text-5xl">Everything a new cat parent wishes they&apos;d known</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted">
            The kind of friendly handout a good shelter sends home with you. Short, practical, and linked to trusted
            sources. It&apos;s a starting point, not a replacement for your vet.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 lg:hidden">
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="chip">
                {s.emoji} {s.title}
              </a>
            ))}
          </div>
        </header>

        <Section {...SECTIONS[0]}>
          <p>
            A cat is a long commitment: many indoor cats live well into their teens. Before you bring one home, check you
            can say yes to these.
          </p>
          <Checklist
            items={[
              "Everyone at home wants a cat (and nobody is allergic)",
              "Your landlord or building allows pets",
              "You can budget for food, litter, and yearly vet visits",
              "You have a plan for emergencies and holidays",
              "You've thought about other pets and how they'll meet",
              "You know a vet near you",
            ]}
          />
          <p className="rounded-2xl bg-good-soft p-4 text-sm">
            💚 <strong>Adopt, don&apos;t shop.</strong> Shelters and rescues know their cats&apos; personalities and can
            match you with one who fits your home.{" "}
            <a className="link" href="https://www.openstreetmap.org/search?query=animal%20shelter" target="_blank" rel="noreferrer">
              Find animal shelters near you on OpenStreetMap ↗
            </a>
          </p>
        </Section>

        <Section {...SECTIONS[1]}>
          <Checklist
            items={[
              "A sturdy carrier (top-opening ones make vet visits easier)",
              <>Litter boxes: a common rule of thumb is <strong>one per cat, plus one</strong></>,
              "Unscented litter, and a scoop",
              "Food and water bowls, with water kept away from food",
              "A tall, stable scratching post",
              "Hiding spots (a cardboard box is perfect) and high perches",
              "Toys for play: wand toys are a favourite",
              "A breakaway collar with ID, and a microchip from your vet",
            ]}
          />
          <Source s={SOURCES.icc} />
        </Section>

        <Section {...SECTIONS[2]}>
          <p>
            Moving home is a big deal for a cat. Start small: set up <strong>one quiet room</strong> with food, water,
            litter and a hiding spot, and let your cat explore the rest of the home when they seem relaxed.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Hiding at first is normal. Sit nearby, talk softly, and let them come to you.</li>
            <li>Keep a steady routine for meals and play.</li>
            <li>Introduce other pets slowly, starting with swapping blankets so they learn each other&apos;s scent.</li>
          </ul>
          <p className="rounded-2xl bg-lavender-soft/70 p-4 text-sm">
            Many shelters share the <strong>&ldquo;3-3-3&rdquo; rule of thumb</strong>: about 3 days to decompress, 3
            weeks to learn the routine, and 3 months to feel at home. Every cat is different, so be patient.
          </p>
          <Source s={SOURCES.icc} />
        </Section>

        <Section {...SECTIONS[3]}>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Cats are <strong>obligate carnivores</strong>: feed a complete, balanced cat food. Ask your vet how much.
            </li>
            <li>Fresh water every day. Many cats drink more from a wide bowl or a fountain.</li>
            <li>Scoop litter at least once a day, and wash the box regularly.</li>
            <li>Play every day in short bursts, ending with a &ldquo;catch&rdquo; and a treat.</li>
            <li>Brush long-haired cats often to prevent mats.</li>
          </ul>
          <div className="rounded-2xl bg-caution-soft p-4 text-sm">
            <p className="font-semibold">⚠️ Toxic to cats, keep these away:</p>
            <p className="mt-1">
              Lilies (even the pollen or vase water), onions, garlic, chocolate, grapes and raisins, alcohol, and human
              painkillers such as paracetamol (acetaminophen).
            </p>
            <div className="mt-2">
              <Source s={SOURCES.aspca} />
            </div>
          </div>
        </Section>

        <Section {...SECTIONS[4]}>
          <Checklist
            items={[
              "A vet check soon after adoption",
              "Vaccinations as your vet recommends",
              "Regular flea, tick and worm prevention",
              "Spaying or neutering",
              "A microchip, with your details kept up to date",
              "A check-up at least once a year (more often for senior cats)",
            ]}
          />
          <p className="text-sm text-muted">
            Cats are experts at hiding pain. Changes in appetite, litter habits, grooming or hiding more than usual are
            worth a call to your vet.
          </p>
          <Source s={SOURCES.aafp} />
        </Section>

        <Section {...SECTIONS[5]}>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["😊 Happy and friendly", "Tail held up, often with a little curl at the tip. Rubbing against you. Relaxed, slow blinks."],
              ["😌 Relaxed", "Loose body, soft eyes, lying stretched out. Try a slow blink back; cats often return it."],
              ["😟 Worried", "Crouched low, tail tucked, ears turned sideways, pupils wide. Give them space."],
              ["😾 Back off", "Ears flat, puffed tail, hissing or growling. Don't reach in. Let them calm down."],
            ].map(([title, text]) => (
              <div key={title} className="rounded-2xl bg-canvas p-4">
                <p className="font-display font-bold">{title}</p>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
          <p className="text-sm">
            A cat showing their belly is usually saying &ldquo;I trust you&rdquo;, not &ldquo;rub my tummy&rdquo;.
          </p>
          <div className="flex flex-wrap gap-4">
            <Source s={SOURCES.blink} />
            <Source s={SOURCES.icc} />
          </div>
        </Section>

        <Section {...SECTIONS[6]} tone="card border-2 border-primary/40 bg-primary-soft/40">
          <ul className="list-disc space-y-1 pl-5 font-medium">
            <li>Your cat (especially a male cat) is straining in the litter box and little or no urine comes out</li>
            <li>Breathing with an open mouth, or struggling to breathe</li>
            <li>They may have eaten or touched a lily, or any poison or medicine</li>
            <li>Collapse, seizures, or they can&apos;t stand</li>
            <li>Repeated vomiting, or they haven&apos;t eaten for a day</li>
            <li>Any injury, like a fall or being hit by a car, even if they seem fine</li>
          </ul>
          <p className="text-sm text-muted">When in doubt, call. Vets would much rather hear from you early.</p>
        </Section>

        <Section {...SECTIONS[7]}>
          <p>
            Cats are territorial, and plenty of happy cats would rather never meet another cat. That&apos;s fine! Meetups
            are best for confident, curious cats. Their{" "}
            <Link href="/cats/new" className="link">Cabin personality profile</Link> helps other owners know what to
            expect.
          </p>
          <Checklist
            items={[
              "Vaccinations and parasite treatment are up to date",
              "Comfortable travelling in a carrier",
              "Curious, not fearful, around new people",
              "You'll bring their carrier as a safe space to hide",
              "You'll leave early if they look worried (see above)",
              "Small groups only: Cabin meetups cap the number of cats",
            ]}
          />
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/meetups" className="btn">Find a meetup</Link>
            <Link href="/nearby" className="btn-ghost">Meet cat people nearby</Link>
          </div>
        </Section>

        <p className="px-2 text-xs text-muted">
          This guide is general information, not veterinary advice. Spotted something wrong or missing?{" "}
          <a className="link" href="https://github.com/JapeChinmay/Cabin/issues/new/choose" target="_blank" rel="noreferrer">
            Suggest a fix on GitHub
          </a>
          .
        </p>
      </div>
    </div>
  );
}
