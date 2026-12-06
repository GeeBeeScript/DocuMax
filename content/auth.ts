export const authContent = {
  login: {
    title: "Welcome back",
    description: "Log in to review documents and send statements.",
    submit: "Log in",
    pending: "Logging in…",
    alt: { prompt: "New to DocuMax?", link: { label: "Sign up free", href: "/signup" } },
  },
  signup: {
    title: "Create your free account",
    description: "25 documents a month free. No credit card required.",
    submit: "Sign up free",
    pending: "Creating your account…",
    alt: { prompt: "Already have an account?", link: { label: "Log in", href: "/login" } },
    legal: "By signing up you agree to the Terms and Privacy Policy.",
  },
  aside: {
    title: "Paperwork in. Polished statements out.",
    points: [
      "Invoices and receipts read automatically",
      "Every number checked before it reaches a report",
      "Branded statements per property or job",
    ],
  },
  magicLink: {
    toggle: "Email me a sign-in link instead",
    togglePassword: "Use my password instead",
    submit: "Send sign-in link",
    pending: "Sending link…",
    sent: "If an account exists for that address, a sign-in link is on its way.",
  },
  checkEmail: {
    title: "Check your email",
    sentTo: (email: string) =>
      `We sent a confirmation link to ${email}. Click it to finish creating your account.`,
    tips: [
      "It can take a minute to arrive. Check your spam or promotions folder too.",
      "The link works once and expires in 1 hour.",
      "Already have an account with this address? Log in instead.",
    ],
    resend: "Resend email",
    resendIn: (seconds: number) => `Resend available in ${seconds}s`,
    resent: "Sent again. Check your inbox.",
    useDifferent: "Use a different email",
  },
  linkError: "That sign-in link is invalid or has expired. Request a new one.",
  errors: {
    invalidCredentials: "Incorrect email or password.",
    emailNotConfirmed:
      "Please confirm your email first. Use the link we emailed you when you signed up, or sign up again to get a new one.",
    tooSoon: "Please wait a minute before asking for another email.",
    emailTaken: "An account with this email already exists. Log in instead.",
    generic: "Something went wrong. Please try again.",
  },
};
