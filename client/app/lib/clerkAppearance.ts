// Clerk theme matched to the slate + indigo palette in globals.css
export const clerkAppearance = {
  variables: {
    colorPrimary: "#4f46e5",
    colorPrimaryForeground: "#ffffff",
    colorForeground: "#0f172a",
    colorMutedForeground: "#64748b",
    colorBackground: "#ffffff",
    colorInput: "#f8fafc",
    colorInputForeground: "#0f172a",
    colorBorder: "#e2e8f0",
    colorRing: "#4f46e5",
    colorDanger: "#dc2626",
    colorSuccess: "#059669",
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    headerTitle: "font-display text-3xl font-normal tracking-tight",
    cardBox:"shadow-[0_24px_60px_-20px_rgba(15,23,42,0.25)] border border-line",
    formButtonPrimary:
      "bg-brand-gradient shadow-[0_8px_20px_rgba(79,70,229,0.3)] hover:brightness-110 transition-all normal-case",
    socialButtonsBlockButton: "border-line hover:bg-subtle",
    footerActionLink: "text-brand hover:text-brand-2",
    userButtonAvatarBox: "ring-2 ring-white shadow-sm",
  },
};
