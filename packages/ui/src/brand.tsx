export function Brand() {
  return (
    <span className="inline-flex items-end gap-2">
      <img
        src="/vibeeasy-logo.webp"
        alt=""
        width={192}
        height={142}
        className="h-auto w-8"
      />
      <img
        src="/vibe-easy-logo-text.webp"
        alt="VibeEasy"
        width={480}
        height={158}
        className="h-auto w-16 translate-y-[3px] -translate-x-1 dark:hidden"
      />
      <img
        src="/vibe-easy-logo-text-dark.webp"
        alt="VibeEasy"
        width={480}
        height={158}
        className="hidden h-auto w-16 translate-y-[3px] -translate-x-1 dark:block"
      />
    </span>
  );
}
