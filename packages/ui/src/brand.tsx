export function Brand({ showMark = true }: { showMark?: boolean }) {
  return (
    <span
      className={
        showMark ? "inline-flex items-end gap-2" : "inline-flex items-center"
      }
    >
      {showMark && (
        <img
          src="/vibeeasy-logo.webp"
          alt=""
          width={192}
          height={142}
          className="h-auto w-8"
        />
      )}
      <img
        src="/vibe-easy-logo-text.webp"
        alt="VibeEasy"
        width={480}
        height={158}
        className={
          showMark
            ? "h-auto w-16 translate-y-[3px] -translate-x-1 dark:hidden"
            : "block h-auto w-24 dark:hidden"
        }
      />
      <img
        src="/vibe-easy-logo-text-dark.webp"
        alt="VibeEasy"
        width={480}
        height={158}
        className={
          showMark
            ? "hidden h-auto w-16 translate-y-[3px] -translate-x-1 dark:block"
            : "hidden h-auto w-24 dark:block"
        }
      />
    </span>
  );
}
