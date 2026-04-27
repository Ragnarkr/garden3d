import { escapeHtml } from "../utils.js";

export function renderReview(container, emptyNode, text) {
  if (!container) return;
  if (emptyNode) emptyNode.hidden = true;
  container.hidden = false;
  container.innerHTML = structureReview(text);
}

function structureReview(text) {
  const lines = text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  let html = "";
  let currentSection = "";

  lines.forEach((line) => {
    if (line.match(/^[【\[]?(意境|用词|韵律|总体|建议|点评)/)) {
      if (currentSection) html += `</div>`;
      const title = line.replace(/^[【\[]?|】\]$/g, "").replace(/[:：].*$/, "");
      const content = line.replace(/^[^:：]*[:：]?/, "").trim();
      html += `<div class="review-section"><h4>${escapeHtml(title)}</h4><p>${escapeHtml(content)}</p>`;
      currentSection = title;
    } else {
      if (currentSection) {
        html = html.replace(/<\/p>$/, "") + escapeHtml(line) + "</p>";
      } else {
        html += `<p>${escapeHtml(line)}</p>`;
      }
    }
  });
  if (currentSection) html += `</div>`;

  return html || `<p>${escapeHtml(text)}</p>`;
}
