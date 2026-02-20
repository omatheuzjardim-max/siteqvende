
// Native fetch script for Node 18+
const BASE_URL = 'http://localhost:5000';

async function run() {
  try {
    // 1. Login
    console.log("Logging in...");
    const loginRes = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'admin123' })
    });
    
    if (!loginRes.ok) {
        console.error("Login failed:", await loginRes.text());
        return;
    }
    
    // Extract cookie
    const cookie = loginRes.headers.get('set-cookie');
    console.log("Login successful, cookie:", cookie);

    const headers = {
        'Cookie': cookie
    };

    // 2. Seed
    console.log("Seeding posts...");
    const seedRes = await fetch(`${BASE_URL}/api/admin/blog/seed`, {
      method: 'POST',
      headers: headers
    });
    console.log("Seed result:", await seedRes.json());

    // 3. Get Posts (Admin)
    console.log("Fetching posts (Admin)...");
    const adminPostsRes = await fetch(`${BASE_URL}/api/admin/blog/posts`, {
        headers: headers
    });
    const adminPosts = await adminPostsRes.json();
    console.log(`Found ${adminPosts.length} posts (Admin).`);

    // 4. Get Posts (Public)
    console.log("Fetching posts (Public)...");
    const publicPostsRes = await fetch(`${BASE_URL}/api/blog/posts`);
    const publicPosts = await publicPostsRes.json();
    console.log(`Found ${publicPosts.length} posts (Public).`);

  } catch (e) {
    console.error("Error:", e);
  }
}

run();
