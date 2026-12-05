export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="GullyArc logo">
      <rect width="64" height="64" rx="16" fill="#b4532f" />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#f59e0b" strokeWidth="3" strokeDasharray="3 4" />
      <circle cx="26" cy="29" r="7.5" fill="#fbf6ee" />
      <circle cx="38.5" cy="27" r="6" fill="#2775ca" />
      <circle cx="34" cy="40" r="6.5" fill="#18794e" />
      <circle cx="23.5" cy="26.5" r="2" fill="#fff" opacity=".8" />
    </svg>
  );
}
