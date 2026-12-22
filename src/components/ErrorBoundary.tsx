import { Component, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

/** If any screen crashes, show a way back instead of a blank page. */
class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Screen crashed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-screen bg-background flex items-center justify-center px-6 text-center" role="alert">
        <div>
          <p className="font-display text-2xl text-crimson">Meant2Bae</p>
          <h1 className="mt-6 font-display text-4xl text-wine">Something went wrong on this page.</h1>
          <p className="mt-4 text-muted-foreground">Nothing you entered was lost on our side. Starting again takes about a minute.</p>
          <a href="./" className="mt-8 inline-block rounded-full bg-wine px-7 py-3 text-primary-foreground">Start again</a>
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
