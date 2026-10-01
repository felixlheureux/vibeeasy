export function LogoLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-label={label}>
      <img
        src="/vibeeasy-logo.webp"
        alt=""
        width={192}
        height={142}
        className="logo-loader h-auto w-12"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
