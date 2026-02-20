
import fetch from 'node-fetch';

async function checkPosts() {
  try {
    const response = await fetch('http://localhost:5000/api/blog/posts');
    if (!response.ok) {
      console.error(`Erro na API: ${response.status} ${response.statusText}`);
      const text = await response.text();
      console.error(text);
      return;
    }
    const posts = await response.json();
    console.log(`Total posts retornados: ${Array.isArray(posts) ? posts.length : 'Não é array'}`);
    if (Array.isArray(posts) && posts.length > 0) {
      console.log('Primeiro post:', JSON.stringify(posts[0], null, 2));
    } else {
      console.log('Nenhum post encontrado ou formato inválido:', posts);
    }
  } catch (error) {
    console.error('Erro ao conectar:', error);
  }
}

checkPosts();
