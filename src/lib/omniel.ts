

export type ProductSlug = "nova" | "vyren" | "arvo" | "kiwi";

export type ProductStatus = "In development" | "Emerging project" | "In beta";

export type ProductPriority = "flagship" | "roadmap";

export type Product = {
  slug: ProductSlug;
  name: string;
  kind: string;
  role: string;
  statement: string;
  summary: string;
  /** Search-result and social description. Kept within ~155 characters. */
  seoDescription: string;
  status: ProductStatus;
  priority: ProductPriority;
  /** Real brand mark, not the shared NeuralField placeholder. Only set once an actual asset exists. */
  icon?: string;
  audience: string[];
  capabilities: { title: string; body: string }[];
  notes: string[];
};

// ORIN is deliberately absent.
//
// It is an internal OMNIEL system, not a public product. It previously had a
// full public page here — role, summary and four capabilities — which
// contradicted its private status. Everything public-facing derives from this
// array (pages, sitemap, nav, JSON-LD, and the Vapi product tools), so
// removing it here removes it everywhere. Do not re-add it without an
// explicit decision to make ORIN public.
export const products: Product[] = [
  {
    slug: "nova",
    name: "NOVA",
    kind: "Everyday intelligence",
    role: "Everyday AI companion",
    statement: "Do more, with less unnecessary manual work.",
    summary:
      "NOVA carries the planning, the follow-ups and the admin of everyday work, designed to work online and, where possible, offline.",
    seoDescription:
      "NOVA is OMNIEL AI's voice-first desktop AI assistant, now in beta on Windows. It plans, books and files everyday work, then tells you when it's done.",
    status: "In beta",
    priority: "flagship",
    icon: "/nova-mark.png",
    audience: [
      "Students",
      "General users",
      "People who want computer automation",
      "Anyone with repetitive daily tasks",
    ],
    capabilities: [
      {
        title: "Voice and text",
        body: "Speak or type. NOVA is designed to accept instructions the way a person would give them.",
      },
      {
        title: "Computer interaction",
        body: "Opening and interacting with applications, file control and browser control as part of everyday work.",
      },
      {
        title: "Vision and web",
        body: "Screen understanding and web search so instructions can point at things rather than describe them.",
      },
      {
        title: "Memory and planning",
        body: "Persistent context, planning and background tasks so long work does not restart from zero.",
      },
      {
        title: "Adaptive workflows",
        body: "Controlled workflow adaptation: routines adjust within defined bounds as tasks change, rather than open-ended self-modification.",
      },
      {
        title: "Offline intelligence",
        body: "A core direction for NOVA: staying useful when connectivity is poor, expensive or unavailable.",
      },
    ],
    notes: [
      "NOVA has launched and is in beta. Capabilities are at different stages of maturity and not all of them are production-ready yet.",
      "Designed to reduce the manual work in everyday computing. No performance figure is published: nothing has been independently measured yet, and an unvalidated number would be quoted long after its caveat was lost.",
      "Beta access is provided on request through the waitlist.",
    ],
  },
  {
    slug: "vyren",
    name: "VYREN",
    kind: "Specialist",
    role: "Specialist AI for complex technical work",
    statement: "Built for complexity.",
    summary:
      "VYREN is OMNIEL's specialist system for developers, engineers and technical users working on hard problems: coding, deep technical reasoning, complex research and voice-first technical conversation.",
    seoDescription:
      "VYREN is OMNIEL AI's specialist AI system for developers and engineers: coding, deep technical reasoning, complex research and voice-first technical work.",
    status: "In development",
    priority: "roadmap",
    audience: ["Developers", "Engineers", "Technical users", "People facing complex problems"],
    capabilities: [
      {
        title: "Coding and programming",
        body: "Focused assistance across writing, reading and reasoning about real codebases.",
      },
      {
        title: "Complex technical reasoning",
        body: "Designed for problems where the difficulty is the point, not for casual conversation.",
      },
      {
        title: "Web research and search",
        body: "Gathering, comparing and reconciling technical sources as part of a task.",
      },
      {
        title: "Voice for technical work",
        body: "Continuous, voice-first conversation built for technical back-and-forth, distinct from ARVO's general-purpose voice-first direction.",
      },
      {
        title: "Difficult workflows",
        body: "Long, multi-step technical work that does not fit into a single question and answer.",
      },
    ],
    notes: [
      "VYREN is in private development. Capabilities are still maturing.",
      "A downloadable desktop application is planned. It has not launched.",
      "The source repository is private.",
    ],
  },
  {
    slug: "arvo",
    name: "ARVO",
    kind: "General + Specialist",
    role: "Voice-first AI system",
    statement: "Intelligence you can talk to.",
    summary:
      "ARVO combines general-purpose and specialist capability with a strong voice-first direction, built around memory, vision and tool use.",
    seoDescription:
      "ARVO is OMNIEL AI's voice-first AI system, built around persistent memory, vision, file control and tool use. In development at OMNIEL AI.",
    status: "In development",
    priority: "roadmap",
    audience: ["General users", "Professionals", "Teams", "Hands-busy environments"],
    capabilities: [
      {
        title: "Voice-first",
        body: "Conversation is the primary surface rather than an accessory to a text box.",
      },
      {
        title: "Persistent memory",
        body: "Context that carries across sessions instead of resetting every time.",
      },
      {
        title: "Vision and text",
        body: "Reading what is on screen and in documents alongside written instruction.",
      },
      {
        title: "File control",
        body: "Working directly with the files a task actually involves.",
      },
      {
        title: "Proactive assistance",
        body: "Designed to surface the next useful step, not only to answer when asked.",
      },
      {
        title: "Tools and MCP",
        body: "Tool use, including MCP, so ARVO can reach the systems a task depends on.",
      },
    ],
    notes: [
      "ARVO is an evolving product. Not every capability listed here is production-ready today.",
    ],
  },
  {
    slug: "kiwi",
    name: "KIWI",
    kind: "Emerging",
    role: "An emerging OMNIEL project",
    statement: "Early, and deliberately quiet.",
    summary:
      "KIWI is a newer OMNIEL project. Its detailed public specification is still being established, and we would rather say nothing than say something inaccurate.",
    seoDescription:
      "KIWI is an emerging OMNIEL project. Its detailed public specification is still being established; details will be published when they are real.",
    status: "Emerging project",
    priority: "roadmap",
    audience: ["To be defined"],
    capabilities: [],
    notes: [
      "KIWI's public specification is still being established. Details will be published when they are real.",
    ],
  },
];

export const productBySlug = (slug: string) => products.find((p) => p.slug === slug);

/** Public path where a product actually lives. NOVA has a dedicated route. */
export const productPath = (product: Pick<Product, "slug">) =>
  product.slug === "nova" ? "/nova" : `/products/${product.slug}`;

export const navigation = [
  { label: "About", to: "/about" },
  { label: "Products", to: "/products" },
  { label: "Technology", to: "/technology" },
  { label: "Research", to: "/research" },
] as const;

export const positioning = {
  headline: "Do more with less.",
  lede: "OMNIEL AI LIMITED is an artificial intelligence and technology company building NOVA and a wider ecosystem of products from Nigeria.",
  belief:
    "OMNIEL was created around the belief that Africa shouldn't only participate in the technology of the future. It should help define it.",
};

/**
 * Legal and operational identity, kept separate on purpose: registration,
 * funding and maturity are three different facts and must not be blurred.
 */
export const company = {
  brandName: "OMNIEL AI",
  brandAlias: "OMNIEL",
  legalName: "OMNIEL AI LIMITED",
  registration: {
    registered: true,
    authority: "Corporate Affairs Commission (CAC)",
    country: "Nigeria",
  },
  funding: "No external funding disclosed",
  maturity: "Pre-launch",
  founder: "Samuel Asagwara",
  description:
    "OMNIEL AI LIMITED builds NOVA, an everyday intelligence that carries the planning, the follow-ups and the admin, alongside the wider VYREN, ARVO and KIWI ecosystem.",
} as const;

/** Canonical public profiles. Only genuine, verified accounts belong here. */
export const socialProfiles = {
  linkedin: "https://www.linkedin.com/company/omniel-ai-limited/",
  instagram: "https://www.instagram.com/_omnielai/",
  x: "https://x.com/OMNIELAIng",
} as const;

export const principles = [
  {
    id: "reach",
    title: "Technology should meet people where they are",
    body: "Wealth, network quality, geography, hardware, infrastructure and technical background should not decide who gets to use intelligent software.",
  },
  {
    id: "offline",
    title: "Useful without a connection",
    body: "Offline intelligence is a major direction across the OMNIEL ecosystem, although capabilities vary between products.",
  },
  {
    id: "privacy",
    title: "Privacy-conscious by design",
    body: "Working locally where possible is both a reach decision and a privacy decision.",
  },
  {
    id: "action",
    title: "Capable of taking action",
    body: "An assistant that can only talk is only half of the idea. OMNIEL systems are built to act, under permission.",
  },
];

export const technologyDirections = [
  {
    id: "online-offline",
    title: "Online and offline intelligence",
    stage: "In development",
    body: "Models and runtimes that stay useful when internet access is unreliable, expensive or unavailable. Capabilities vary between products.",
  },
  {
    id: "memory",
    title: "Memory",
    stage: "In development",
    body: "Persistent context so systems continue from where work stopped, rather than restarting each session.",
  },
  {
    id: "computer-interaction",
    title: "Computer interaction",
    stage: "In development",
    body: "Application control, file control and browser control, so software can be operated on a person's behalf.",
  },
  {
    id: "voice",
    title: "Voice",
    stage: "In development",
    body: "Voice as a primary interface, most visibly in ARVO's voice-first direction.",
  },
  {
    id: "vision",
    title: "Vision",
    stage: "In development",
    body: "Screen and document understanding, so instructions can reference what is actually in front of the user.",
  },
  {
    id: "tools",
    title: "Tools and agents",
    stage: "In development",
    body: "Typed tool use, including MCP, planning and background execution for work that outlasts a single prompt.",
  },
];

export const futureDirections = [
  {
    title: "Frontier AI",
    body: "Building toward frontier-level systems rather than thin wrappers.",
  },
  {
    title: "AI research",
    body: "Exploring a research practice that can eventually publish its own work.",
  },
  {
    title: "Robotics",
    body: "A long-term interest in intelligence with a body, likely through partnership.",
  },
  { title: "Games", body: "An area OMNIEL intends to explore as the ecosystem matures." },
  {
    title: "Enterprise technology",
    body: "Systems organisations can adopt, once the foundations are proven.",
  },
  { title: "Consumer technology", body: "Products for everyday people, not only technical users." },
  { title: "Intelligent agents", body: "Agents that carry out real work under clear permission." },
  {
    title: "AI infrastructure",
    body: "The substrate underneath all of the above, built deliberately.",
  },
];

export type TeamMember = {
  slug: string;
  name: string;
  role: string;
  tagline: string;
  bio: string;
  focus: string;
  areas: string[];
  relationship: string;
  /** Not collected yet. Component renders a placeholder until this is set. */
  photo?: string;
  /** Only genuine, verified public profiles. Never invented. */
  social?: { github?: string; linkedin?: string; x?: string; site?: string };
};

export const teamMembers: TeamMember[] = [
  {
    slug: "samuel-asagwara",
    name: "Samuel Asagwara",
    role: "Founder / AI Engineer",
    tagline: "Building NOVA and architecting the OMNIEL ecosystem.",
    bio: "Samuel founded OMNIEL and drives its technical and product direction. He thinks about the system as a whole rather than one feature at a time, at the intersection of AI, agents, interfaces and product.",
    focus: "NOVA's architecture and development, and the direction of the wider OMNIEL ecosystem.",
    areas: [
      "AI/ML engineering",
      "AI architecture",
      "Agentic engineering",
      "Product direction",
      "System architecture",
    ],
    relationship: "Founder",
  },
  {
    slug: "jerry-enyi",
    name: "Jerry Enyi",
    role: "Cybersecurity Engineer & Analyst",
    tagline: "Security, analysis and technical risk.",
    bio: "Jerry looks at what OMNIEL is building from the perspective of what could go wrong, where it could be attacked, and how to make it more resilient. His analysis materially shapes technical decisions, not just reviews them after the fact.",
    focus: "Security review and risk analysis across OMNIEL's systems.",
    areas: ["Cybersecurity", "Security analysis", "Risk assessment", "Technical review"],
    relationship: "Core team, collaborator",
  },
  {
    slug: "wisdom-ehirim",
    name: "Wisdom Ehirim",
    role: "Full-Stack Engineer",
    tagline: "Turning product ideas into functioning systems.",
    bio: "Wisdom works across the stack, turning product direction into functioning software with a focus on how the pieces fit together. His contribution is broader than any single layer of the product.",
    focus: "Full-stack implementation across OMNIEL's products.",
    areas: ["Full-stack development", "Frontend", "Backend", "Infrastructure"],
    relationship: "Core team",
  },
  {
    slug: "uzomba-chika",
    name: "Uzomba Chika",
    role: "Business Development & Marketing",
    tagline: "Taking OMNIEL beyond the code.",
    bio: "Chika handles the business-facing side of OMNIEL: communicating what's being built, connecting it with people and opportunities, and handling the parts of building a company that engineering alone doesn't cover.",
    focus: "Business development, partnerships and external communication.",
    areas: ["Business development", "Partnerships", "Marketing", "Strategy"],
    relationship: "Core team",
  },
];

export const partnershipAreas = [
  "Technology",
  "Research",
  "Robotics",
  "Business",
  "Infrastructure",
  "Other",
] as const;

export const contactEmail = "info@omniel.com.ng";
export const siteUrl = "https://omniel.com.ng";
export const location = "Nigeria";
