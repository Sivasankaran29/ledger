export const EMPLOYMENT_TYPES = [
  { id: "salaried_govt", label: "Salaried: Government / PSU", baseMonths: 3 },
  { id: "salaried_private", label: "Salaried: Private company", baseMonths: 5 },
  { id: "self_employed", label: "Self-employed professional", baseMonths: 8 },
  { id: "business", label: "Business owner", baseMonths: 9 },
  { id: "freelancer", label: "Freelancer / Gig worker", baseMonths: 9 },
  { id: "student", label: "Student", baseMonths: 3 },
  { id: "retired", label: "Retired / Pensioner", baseMonths: 6 },
  { id: "homemaker", label: "Homemaker", baseMonths: 3 },
] as const;

/** adj = extra months of emergency cover for sector layoff/volatility risk */
export const SECTORS = [
  { id: "government", label: "Government / Public sector", adj: -1, risk: "Low" },
  { id: "banking_finance", label: "Banking / Finance / Insurance", adj: 0, risk: "Medium" },
  { id: "healthcare", label: "Healthcare / Pharma", adj: 0, risk: "Low" },
  { id: "education", label: "Education / Training", adj: 0, risk: "Low" },
  { id: "it_software", label: "IT / Software / Tech", adj: 1, risk: "Medium-High" },
  { id: "startup", label: "Startup", adj: 2, risk: "High" },
  { id: "manufacturing", label: "Manufacturing / Engineering", adj: 1, risk: "Medium" },
  { id: "retail_fmcg", label: "Retail / FMCG / E-commerce", adj: 1, risk: "Medium" },
  { id: "media_entertainment", label: "Media / Entertainment / Creative", adj: 2, risk: "High" },
  { id: "real_estate", label: "Real estate / Construction", adj: 2, risk: "High" },
  { id: "agriculture", label: "Agriculture / Allied", adj: 2, risk: "High" },
  { id: "transport_logistics", label: "Transport / Logistics", adj: 1, risk: "Medium" },
  { id: "hospitality_travel", label: "Hospitality / Travel", adj: 2, risk: "High" },
  { id: "other", label: "Other", adj: 1, risk: "Medium" },
] as const;

export const CATEGORIES = [
  "Food & Dining", "Groceries", "Rent & Housing", "Utilities & Bills", "Transport",
  "Shopping", "Entertainment", "Subscriptions", "Health", "Education", "Travel",
  "EMI & Loans", "Insurance", "Investments", "Transfers", "Salary", "Other Income", "Other",
] as const;

export const NEEDS = new Set(["Groceries", "Rent & Housing", "Utilities & Bills", "Transport", "Health", "Education", "EMI & Loans", "Insurance"]);
export const SAVINGS_CATS = new Set(["Investments"]);
export const SKIP_CATS = new Set(["Transfers", "Salary", "Other Income"]);

export const GOAL_OPTIONS = [
  "Build emergency fund", "Buy a house", "Buy a car", "Child education", "Marriage",
  "Travel", "Early retirement", "Clear debts", "Start a business", "Grow wealth",
];
