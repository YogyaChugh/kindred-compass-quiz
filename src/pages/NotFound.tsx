import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-6 text-center">
      <div>
        <p className="font-display text-2xl text-crimson">Meant2Bae</p>
        <h1 className="mt-6 font-display text-5xl text-wine">This page isn't here.</h1>
        <Link to="/" className="mt-8 inline-block rounded-full bg-wine px-7 py-3 text-primary-foreground">
          Find your pattern
        </Link>
      </div>
    </main>
  );
};

export default NotFound;
