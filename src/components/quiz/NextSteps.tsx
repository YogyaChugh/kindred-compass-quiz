/** Hands off to Meant2Bae's two services, mirroring "Where are you at?" on meant2bae.com. */
const STEPS = [
  {
    kicker: 'Coaching',
    title: 'I want to date better.',
    body: 'A one-hour call to work on a problem you pick. Open to everyone.',
    cta: 'Date better',
    href: 'https://www.meant2bae.com/coaching',
  },
  {
    kicker: 'Matchmaking',
    title: "I know what I'm looking for.",
    body: 'We get to know you well, then handpick people for you. 27 and over. Bangalore, Mumbai, Delhi NCR.',
    cta: 'Find my person',
    href: 'https://www.meant2bae.com/matchmaking',
  },
];

const NextSteps = () => (
  <section>
    <h2 className="font-display text-4xl sm:text-5xl text-wine">Where to from here?</h2>
    <p className="mt-3 text-lg text-foreground/80">Most people come to Meant2Bae to meet someone. Some want to sort out how they date first.</p>
    <div className="mt-8 grid gap-5 md:grid-cols-2">
      {STEPS.map(s => (
        <article key={s.kicker} className="rounded-[24px] bg-white p-7 shadow-card flex flex-col">
          <p className="text-sm text-muted-foreground">{s.kicker}</p>
          <h3 className="mt-2 font-display text-3xl text-foreground">{s.title}</h3>
          <p className="mt-3 text-foreground/80 leading-relaxed">{s.body}</p>
          <a
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 self-start rounded-full bg-wine text-primary-foreground px-6 py-3 font-medium hover:bg-wine-deep"
          >
            {s.cta}
          </a>
        </article>
      ))}
    </div>
  </section>
);

export default NextSteps;
