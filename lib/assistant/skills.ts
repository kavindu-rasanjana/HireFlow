/**
 * Skill dictionary for the free (non-AI) JD parser and CV match.
 * Each entry: canonical name -> spellings to look for (lowercase).
 */
const SKILLS: Record<string, string[]> = {
  // Languages
  JavaScript: ["javascript", "js", "es6"],
  TypeScript: ["typescript", "ts"],
  Python: ["python"],
  Java: ["java"],
  Kotlin: ["kotlin"],
  Swift: ["swift"],
  Dart: ["dart"],
  "C#": ["c#", "csharp"],
  "C++": ["c++", "cpp"],
  C: ["c programming", "ansi c"],
  Go: ["golang", "go lang"],
  PHP: ["php"],
  Ruby: ["ruby"],
  Rust: ["rust"],
  R: ["r programming", "rstudio"],
  SQL: ["sql"],
  Bash: ["bash", "shell scripting"],
  // Web front end
  HTML: ["html", "html5"],
  CSS: ["css", "css3"],
  React: ["react", "react.js", "reactjs"],
  "Next.js": ["next.js", "nextjs"],
  Angular: ["angular", "angularjs"],
  "Vue.js": ["vue", "vue.js", "vuejs"],
  Svelte: ["svelte"],
  Redux: ["redux"],
  "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
  Bootstrap: ["bootstrap"],
  jQuery: ["jquery"],
  // Back end
  "Node.js": ["node", "node.js", "nodejs"],
  Express: ["express", "express.js", "expressjs"],
  NestJS: ["nestjs", "nest.js"],
  "Spring Boot": ["spring boot", "springboot", "spring"],
  Django: ["django"],
  Flask: ["flask"],
  FastAPI: ["fastapi"],
  Laravel: ["laravel"],
  ".NET": [".net", "dotnet", "asp.net", ".net core"],
  "REST APIs": ["rest", "restful", "rest api", "rest apis", "restful api", "restful apis"],
  GraphQL: ["graphql"],
  Microservices: ["microservices", "micro services"],
  // Mobile
  Flutter: ["flutter"],
  "React Native": ["react native"],
  Android: ["android"],
  iOS: ["ios"],
  Firebase: ["firebase", "firestore"],
  // Data
  MySQL: ["mysql"],
  PostgreSQL: ["postgresql", "postgres"],
  MongoDB: ["mongodb", "mongo"],
  "SQL Server": ["sql server", "mssql"],
  Oracle: ["oracle"],
  Redis: ["redis"],
  Supabase: ["supabase"],
  Elasticsearch: ["elasticsearch"],
  // Cloud / DevOps
  AWS: ["aws", "amazon web services"],
  Azure: ["azure"],
  GCP: ["gcp", "google cloud"],
  Docker: ["docker"],
  Kubernetes: ["kubernetes", "k8s"],
  "CI/CD": ["ci/cd", "ci cd", "continuous integration", "github actions", "jenkins"],
  Linux: ["linux", "ubuntu"],
  Git: ["git", "github", "gitlab", "bitbucket"],
  Terraform: ["terraform"],
  Nginx: ["nginx"],
  // Testing / QA
  "Unit testing": ["unit testing", "unit tests"],
  Jest: ["jest"],
  Selenium: ["selenium"],
  Cypress: ["cypress"],
  Playwright: ["playwright"],
  JUnit: ["junit"],
  "Manual testing": ["manual testing"],
  "Automation testing": ["automation testing", "test automation"],
  Postman: ["postman"],
  // Data / AI
  "Machine Learning": ["machine learning", "ml"],
  "Deep Learning": ["deep learning"],
  TensorFlow: ["tensorflow"],
  PyTorch: ["pytorch"],
  Pandas: ["pandas"],
  NumPy: ["numpy"],
  "Power BI": ["power bi", "powerbi"],
  Tableau: ["tableau"],
  Excel: ["excel", "ms excel"],
  "Data analysis": ["data analysis", "data analytics"],
  NLP: ["nlp", "natural language processing"],
  LLMs: ["llm", "llms", "generative ai", "genai"],
  // Design
  Figma: ["figma"],
  "UI/UX": ["ui/ux", "ui ux", "ux", "user experience", "user interface design"],
  "Adobe XD": ["adobe xd"],
  Photoshop: ["photoshop"],
  // Practices / tools
  "OOP": ["oop", "object oriented", "object-oriented"],
  "Data structures & algorithms": ["data structures", "algorithms", "dsa"],
  Agile: ["agile"],
  Scrum: ["scrum"],
  Jira: ["jira"],
  "System design": ["system design"],
  Security: ["cybersecurity", "cyber security", "owasp"],
  WordPress: ["wordpress"],
  SAP: ["sap"],
  Salesforce: ["salesforce"],
  // Soft skills
  Communication: ["communication", "communication skills"],
  Teamwork: ["teamwork", "team player", "team work"],
  "Problem solving": ["problem solving", "problem-solving"],
  Leadership: ["leadership"],
  English: ["english"],
};

const SOFT_SKILLS = new Set(["Communication", "Teamwork", "Problem solving", "Leadership", "English"]);

// Short spellings that are also common words need a stricter match.
const CASE_SENSITIVE = new Map<string, RegExp>([
  ["go", /\bGo\b(?!\s+(?:to|through|beyond|live|ahead)\b)/],
  ["r programming", /\bR\b(?=[\s,/]*(?:programming|language|studio|,))/],
  ["ts", /\bTS\b/],
  ["js", /\bJS\b/],
  ["ml", /\bML\b/],
  ["rest", /\bREST\b/],
  ["spring", /\bSpring\b/],
  ["express", /\bExpress(?:\.js|JS)?\b/],
  ["swift", /\bSwift\b/],
  ["oracle", /\bOracle\b/],
  ["sap", /\bSAP\b/],
  ["ios", /\biOS\b/],
  ["node", /\bNode(?:\.js|JS)?\b/],
  ["react", /\bReact(?:\.js|JS)?\b/],
  ["ux", /\bUX\b/],
  ["rust", /\bRust\b/],
  ["ruby", /\bRuby\b/],
  ["java", /\bJava\b(?!\s*Script)/],
]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MATCHERS: { name: string; patterns: RegExp[] }[] = Object.entries(SKILLS).map(
  ([name, aliases]) => ({
    name,
    patterns: aliases.map(
      (alias) =>
        CASE_SENSITIVE.get(alias) ??
        new RegExp(`(?<![a-z0-9])${escapeRegExp(alias)}(?![a-z0-9])`, "i"),
    ),
  }),
);

/** Canonical skill names mentioned in a text, in dictionary order. */
export function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const matcher of MATCHERS) {
    if (matcher.patterns.some((pattern) => pattern.test(text))) {
      found.push(matcher.name);
    }
  }
  // "React Native" also matches "React"; keep both only if React appears alone.
  return found;
}

export function isSoftSkill(skill: string): boolean {
  return SOFT_SKILLS.has(skill);
}
