export default function SuitIcon({ suit, className = 'w-4 h-4' }) {
  if (suit === 'hearts') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  if (suit === 'diamonds') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 2L20 12L12 22L4 12L12 2Z" />
      </svg>
    );
  }
  if (suit === 'clubs') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 3a4.2 4.2 0 0 0-4.2 4.2c0 1.3.59 2.46 1.52 3.23A4.2 4.2 0 0 0 4 14.3 4.2 4.2 0 0 0 8.2 18.5c1.18 0 2.25-.49 3.01-1.28-.14 1.48-.67 2.86-1.71 3.78h5c-1.04-.92-1.57-2.3-1.71-3.78.76.79 1.83 1.28 3.01 1.28A4.2 4.2 0 0 0 20 14.3a4.2 4.2 0 0 0-5.32-3.87A4.19 4.19 0 0 0 16.2 7.2 4.2 4.2 0 0 0 12 3z" />
      </svg>
    );
  }
  // spades
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C9 6.2 4 9.7 4 14.1 4 16.8 6.1 18.8 8.7 18.8c1.15 0 2.2-.48 2.95-1.26-.15 1.48-.68 2.66-1.65 3.46h4c-.97-.8-1.5-1.98-1.65-3.46.75.78 1.8 1.26 2.95 1.26 2.6 0 4.7-2 4.7-4.7C20 9.7 15 6.2 12 2z" />
    </svg>
  );
}
