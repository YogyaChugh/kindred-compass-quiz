import { useState } from 'react';
import { Link } from 'react-router-dom';
import ChatInterface from '@/components/ChatInterface';
import Wordmark from '@/components/quiz/Wordmark';

// Preview builds use a placeholder backend address ending in .invalid.
const chatAvailable = !/\.invalid(\/|$)/.test(import.meta.env.VITE_SUPABASE_URL ?? 'https://none.invalid');

/** The AI chat, kept as the "talk it through" option. The pattern chat is the landing page. */
const Index = () => {
  const [sessionId] = useState(() => crypto.randomUUID());

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto max-w-3xl px-4 pt-5 flex items-center justify-between">
        <Wordmark className="text-xl" />
        <Link to="/v3" className="text-sm text-muted-foreground hover:text-foreground">Take the quiz instead</Link>
      </header>
      {chatAvailable ? (
        <ChatInterface sessionId={sessionId} />
      ) : (
        <main className="mx-auto max-w-xl px-6 py-24 text-center">
          <h1 className="font-display text-4xl text-wine">The chat isn't switched on in this preview.</h1>
          <p className="mt-4 text-muted-foreground">
            It needs its AI backend, which this preview doesn't connect to. The quiz works fully here.
          </p>
          <Link to="/v3" className="mt-8 inline-block rounded-full bg-wine px-7 py-3 text-primary-foreground">
            Take the quiz
          </Link>
        </main>
      )}
    </div>
  );
};

export default Index;
