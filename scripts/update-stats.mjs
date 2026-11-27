import { writeFile } from "node:fs/promises";

const user = "edwinscb";
const repos = [];
const flags = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(process.env.GITHUB_TOKEN ? { Authorization: "Bearer " + process.env.GITHUB_TOKEN } : {})
};

for (let page = 1; ; page += 1) {
  const url = "https://api.github.com/users/" + user + "/repos?type=owner&per_page=100&page=" + page;
  const response = await fetch(url, { headers: flags, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("GitHub repositories returned HTTP " + response.status);
  const batch = await response.json();
  repos.push(...batch.filter((repo) => repo.private === false && repo.owner.login === user));
  if (batch.length < 100) break;
}

const active = repos.filter((repo) => !repo.archived && !repo.disabled && !repo.fork && repo.name !== user);
const counts = new Map();
for (const { language } of active) {
  if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
}

const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
const languages = ranked.length > 4
  ? [...ranked.slice(0, 3), ["Otros", ranked.slice(3).reduce((sum, [, count]) => sum + count, 0)]]
  : ranked;
const totalWithLanguage = ranked.reduce((sum, [, count]) => sum + count, 0);
const colors = ["#c2a4ff", "#81e1d7", "#f0be79", "#8db7ff"];
const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const descriptions = [
  [repos.length, "Repositorios públicos"],
  [active.length, "Proyectos activos"],
  [ranked.length, "Lenguajes principales"]
];

const metrics = descriptions.map(([count, label], index) => {
  const x = 30 + index * 289;
  return `<g transform="translate(${x} 51)">
    <rect width="262" height="69" rx="12" fill="#261c38" stroke="#503b6a"/>
    <text x="14" y="43" fill="#e5d4ff" font-size="33" font-weight="750">${count}</text>
    <text x="75" y="42" fill="#dfd3ed" font-size="17">${label}</text>
  </g>`;
}).join("\n");

let barStart = 30;
const bars = languages.map(([, count], index) => {
  const width = 840 * count / totalWithLanguage;
  const line = `<rect x="${barStart}" y="171" width="${width}" height="9" fill="${colors[index]}"/>`;
  barStart += width;
  return line;
}).join("\n");

const legend = languages.map(([name, count], index) => {
  const x = 31 + index * 215;
  const abbreviatedName = name.length > 19 ? name.slice(0, 18) + "…" : name;
  return `<circle cx="${x + 4}" cy="207" r="4" fill="${colors[index]}"/>
  <text x="${x + 15}" y="213" fill="#dfd3ed" font-size="15">${escape(abbreviatedName)} · ${count}</text>`;
}).join("\n");

const summary = descriptions.map(([count, label]) => label + ": " + count).join(". ");
const languageBreakdown = ranked.map(([name, count]) => name + ": " + count).join(", ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="235" viewBox="0 0 900 235" role="img" aria-labelledby="title description">
  <title id="title">Estadísticas públicas de GitHub</title>
  <desc id="description">${escape(summary + ". " + languageBreakdown)}</desc>
  <defs><clipPath id="bar"><rect x="30" y="171" width="840" height="9" rx="4.5"/></clipPath></defs>
  <rect x=".5" y=".5" width="899" height="234" rx="19" fill="#181220" stroke="#503b6a"/>
  <g font-family="system-ui,Segoe UI,Arial,sans-serif">
    <text x="30" y="34" fill="#fff" font-size="23" font-weight="700">Actividad pública</text>
    ${metrics}
    <text x="30" y="155" fill="#e9dafa" font-size="17" font-weight="650">Lenguaje principal por proyecto</text>
    <rect x="30" y="171" width="840" height="9" rx="4.5" fill="#3a2e48"/>
    <g clip-path="url(#bar)">${bars}</g>
    ${legend}
  </g>
</svg>
`;

await writeFile(new URL("../assets/github-stats.svg", import.meta.url), svg);
console.log(summary + ". " + languageBreakdown);
