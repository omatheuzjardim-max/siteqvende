import { storage } from "../storage";
import { DEFAULT_TIMEZONE } from "@shared/constants";

async function main() {
  const posts = await storage.getBlogPosts();

  const now = new Date();
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const targetDay = formatter
    .format(now)
    .split(" ")[0];

  const todayPosts = posts.filter((p: any) => {
    const date = p.publishedAt || p.updatedAt;
    if (!date) return false;
    const dayStr = formatter
      .format(new Date(date))
      .split(" ")[0];
    return dayStr === targetDay;
  });

  console.log(`Postagens de hoje (${targetDay}) no fuso ${DEFAULT_TIMEZONE}:`);
  if (todayPosts.length === 0) {
    console.log("Nenhuma postagem encontrada para hoje.");
    return;
  }

  for (const post of todayPosts) {
    const baseDate = post.publishedAt || post.updatedAt;
    if (!baseDate) continue;
    const ts = formatter.format(new Date(baseDate));
    console.log(
      `- [${ts}] (id=${post.id}) status=${post.status} autor=${post.author} | ${post.title}`,
    );
  }

  console.log(`\nTotal de postagens hoje: ${todayPosts.length}`);
}

main().catch((err) => {
  console.error("Erro ao listar postagens de hoje:", err);
  process.exit(1);
});
