import { Link } from 'react-router-dom';

const Wordmark = ({ className = '' }: { className?: string }) => (
  <Link to="/" aria-label="Kindred Compass by Meant2Bae, start" className={`font-display text-2xl text-crimson no-underline tracking-tight ${className}`}>
    Meant2Bae
  </Link>
);

export default Wordmark;
