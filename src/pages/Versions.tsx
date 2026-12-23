import { Link } from 'react-router-dom';

const VERSIONS = [
  { path: '/v1', name: 'Editorial', line: 'Paper and big type. One line per screen, answers as a plain list.' },
  { path: '/v2', name: 'Conversation', line: 'A short text thread. Tap replies, the result arrives as a message.' },
  { path: '/v3', name: 'Card', line: 'Same-size answer tiles, and your pattern shown as a card. Also the home page.' },
];

/** Lists the designs side by side so they can be compared. */
const Versions = () => (
  <main className="min-h-screen bg-background">
    <div className="mx-auto max-w-2xl px-6 py-12 sm:py-20">
      <p className="font-display text-xl text-crimson">Meant2Bae</p>
      <h1 className="mt-6 font-display text-4xl sm:text-5xl text-wine leading-tight">Pattern quiz, three versions</h1>
      <p className="mt-3 text-muted-foreground">Same questions and results, different designs.</p>
      <ul className="mt-10 border-t border-border">
        {VERSIONS.map(v => (
          <li key={v.path} className="border-b border-border">
            <Link to={v.path} className="group flex items-baseline gap-5 py-6">
              <span className="text-sm tabular-nums text-muted-foreground w-6">{v.path.slice(1)}</span>
              <span>
                <span className="block font-display text-2xl text-foreground group-hover:text-wine">{v.name}</span>
                <span className="block mt-1 text-muted-foreground">{v.line}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </main>
);

export default Versions;
