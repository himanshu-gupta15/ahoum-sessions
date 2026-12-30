const VARIANTS = {
  primary: "bg-peacock-700 text-white hover:bg-peacock-800",
  accent: "bg-marigold text-ink hover:bg-marigold-dark",
  outline: "border border-line bg-white hover:border-peacock-600 hover:text-peacock-700",
  ghost: "text-muted hover:bg-peacock-50 hover:text-ink",
  danger: "bg-danger text-white hover:bg-[#931d17]",
};

export type ButtonVariant = keyof typeof VARIANTS;

/** Shared by <Button> and links that look like buttons. */
export const buttonClass = (variant: ButtonVariant = "primary", small = false) =>
  `inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-55 ${
    small ? "min-h-9 px-3 text-sm" : "min-h-11 px-5"
  } ${VARIANTS[variant]}`;
