import { createFileRoute } from "@tanstack/react-router";
import { ActionLink, Panel, Reveal, Section, SectionHeading } from "@/components/site/primitives";
import { PageHero } from "@/components/site/primitives";
import { TeamSection } from "@/components/site/team-section";
import { company, location, positioning, principles } from "@/lib/omniel";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/about")({
  head: () =>
    pageHead({
      path: "/about",
      title: "About OMNIEL AI LIMITED — An AI company building from Nigeria",
      description:
        "OMNIEL AI LIMITED is a registered AI and technology company in Nigeria, building NOVA and an AI-centric ecosystem.",
      ogTitle: "About OMNIEL AI",
      ogDescription:
        "A registered AI and technology company in Nigeria, building NOVA and the wider ecosystem, founded by Samuel Asagwara.",
    }),
  component: About,
});

const stages = [
  {
    label: "Current",
    body: "A CAC-registered AI and technology company in Nigeria, led by founder Samuel Asagwara with a small, multidisciplinary core team.",
  },
  {
    label: "In progress",
    body: "NOVA has launched and is in beta. VYREN and ARVO are at earlier stages, and KIWI is an emerging project whose public specification is still being established.",
  },
  {
    label: "Planned",
    body: "General-availability downloads, a broader public presence, and an expanded team.",
  },
  {
    label: "Vision",
    body: "A global frontier AI and technology ecosystem whose products reach people regardless of wealth, geography or infrastructure.",
  },
];

function About() {
  return (
    <>
      <PageHero
        eyebrow={`About, ${location}`}
        title="An ecosystem in its first chapter."
        lede={positioning.lede}
      />

      <Section id="status">
        <SectionHeading
          eyebrow="Company status"
          title="Three separate facts."
          lede="Registration, funding and operational maturity are different things. They are stated separately so they cannot be confused."
        />
        <ul className="mt-12 grid gap-3 sm:grid-cols-3">
          <Panel className="p-6">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-accent">
              Legal status
            </p>
            <p className="mt-3 font-display text-lg leading-snug">Registered</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {company.legalName} is registered with the {company.registration.authority} in{" "}
              {company.registration.country}.
            </p>
          </Panel>
          <Panel className="p-6">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-accent">
              Funding
            </p>
            <p className="mt-3 font-display text-lg leading-snug">None disclosed</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {company.funding}. There is no public fundraising round.
            </p>
          </Panel>
          <Panel className="p-6">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-accent">
              Operational stage
            </p>
            <p className="mt-3 font-display text-lg leading-snug">{company.maturity}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The company is pre-launch. NOVA has launched and is in beta; the wider ecosystem is
              still in development.
            </p>
          </Panel>
        </ul>
      </Section>

      <Section id="belief" className="border-t border-hairline">
        <div className="grid gap-14 lg:grid-cols-[1fr_1fr]">
          <div>
            <blockquote className="text-balance-tight text-2xl leading-[1.25] sm:text-3xl">
              “{positioning.belief}”
            </blockquote>
            <p className="mt-7 text-base leading-relaxed text-muted-foreground">
              This isn't a statement against anyone. It's a simple position: Africa should not only
              supply the resources behind the global economy while the technology shaping the future
              is built and controlled elsewhere. Africa should help build it.
            </p>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground">
              OMNIEL AI LIMITED is based in {location}. It is registered, but no external funding
              has been disclosed, and it is not yet staffed or operating at scale. What exists is a
              registered company, a serious product direction, and the work being done on it right
              now.
            </p>
          </div>

          <ul className="grid gap-3">
            {stages.map((s, i) => (
              <Reveal as="li" key={s.label} delay={i * 0.05}>
                <Panel className="p-6">
                  <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-accent">
                    {s.label}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </Panel>
              </Reveal>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="vision" className="border-t border-hairline">
        <SectionHeading
          eyebrow="Vision"
          title="Access shouldn't be the deciding factor."
          lede="These are the working principles behind that, not slogans, just the constraints OMNIEL designs against."
        />
        <ul className="mt-14 grid gap-3 sm:grid-cols-2">
          {principles.map((p, i) => (
            <Reveal as="li" key={p.id} delay={i * 0.05}>
              <Panel className="h-full p-6">
                <h3 className="text-lg leading-snug">{p.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              </Panel>
            </Reveal>
          ))}
        </ul>
      </Section>

      <Section id="team" className="border-t border-hairline">
        <SectionHeading
          eyebrow="The people behind OMNIEL"
          title="Chosen for what they bring, not who they know."
          lede="A small, multidisciplinary team, actively building OMNIEL and its products. Tap a card for more."
        />
        <div className="mt-12">
          <TeamSection />
        </div>
        <div className="mt-10">
          <ActionLink to="/contact">Talk to us</ActionLink>
        </div>
      </Section>
    </>
  );
}
