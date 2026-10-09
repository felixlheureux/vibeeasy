export function LogoLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-label={label}>
      <img
        src="/vibeeasy-icon.png"
        alt=""
        width={256}
        height={256}
        className="logo-loader size-12 object-contain"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
