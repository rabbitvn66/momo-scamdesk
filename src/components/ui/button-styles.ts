export const colorTransition = "transition-colors duration-150 motion-reduce:transition-none";
export const controlFocus =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100";

const buttonBase = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-4 py-2 text-center text-sm font-semibold ${colorTransition} ${controlFocus}`;

export const primaryButton = `${buttonBase} border border-transparent bg-primary text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600 disabled:hover:bg-line`;
export const secondaryButton = `${buttonBase} border border-primary bg-surface text-primary hover:bg-primary-50 hover:text-primary-700`;
