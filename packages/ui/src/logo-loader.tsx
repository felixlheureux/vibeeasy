export const loaderImage = {
  src: "/vibeeasy-icon.png",
  size: 48,
  intrinsicSize: 256,
};

export function LogoLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-label={label}>
      <img
        src={loaderImage.src}
        alt=""
        width={loaderImage.intrinsicSize}
        height={loaderImage.intrinsicSize}
        className="logo-loader size-12 object-contain"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
