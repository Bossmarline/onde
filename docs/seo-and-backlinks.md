# Crowd Solve — SEO, Google Search Console & Backlinks Guide

## 1. On-Site SEO Completed
- **`public/robots.txt`** — Allows Googlebot and other search engines to crawl public pages (`/`, `/explore`, `/stream`, `/categories`, `/problems`, `/about`, `/help`, `/faq`, `/guidelines`, `/privacy`, `/terms`) while **blocking sensitive/private routes** (`/admin`, `/messages`, `/settings`, `/notifications`, `/account`, `/profile/*/account`, `/drafts`, `/saved`, `/reports`, `/my-reports`, `/api/`, `/reset-password`, `/forgot-password`).
- **`public/sitemap.xml`** — Valid XML sitemap listing all public URLs with `lastmod`, `changefreq`, and `priority`.
- **`index.html`** — Complete meta description, keywords, canonical URL, `hreflang` (`en`, `hi-IN`, `x-default`), Open Graph tags, Twitter Card, JSON-LD (`Organization`, `WebSite` with `SearchAction`, `WebApplication`), and mobile-first viewport/PWA tags.

## 2. Submit to Google Search Console (Do Once)
1. Open [Google Search Console](https://search.google.com/search-console).
2. Add Property → URL prefix: `https://crowdsolve-alpha.vercel.app/`.
3. Verify ownership using the HTML tag option (paste the `<meta name="google-site-verification" ...>` tag into `index.html` if requested).
4. Go to **Sitemaps** → submit `https://crowdsolve-alpha.vercel.app/sitemap.xml`.
5. Use **URL Inspection** on `https://crowdsolve-alpha.vercel.app/` → click **Request Indexing**.

## 3. High-Authority Free Backlinks Checklist
External backlinks cannot be created from inside the website code alone; submit your live URL to these free high-authority sites:
1. **GitHub Repository** (`https://github.com/Bossmarline/onde`) — Add `https://crowdsolve-alpha.vercel.app` as the repo **Website** field and include it at the top of `README.md`.
2. **Product Hunt** — Launch Crowd Solve as a free community problem-solving platform.
3. **AlternativeTo** — List Crowd Solve as a free alternative to Q&A/community platforms.
4. **Indie Hackers** — Create a product page linking back to `https://crowdsolve-alpha.vercel.app`.
5. **Dev.to / Hashnode / Medium** — Publish a launch article explaining how Crowd Solve works (with links to `/explore` and `/categories`).
6. **LinkedIn, X (Twitter), YouTube, Instagram Bio** — Add `https://crowdsolve-alpha.vercel.app` to official social profile bios.
7. **Reddit** (`r/india`, `r/developersIndia`, `r/webdev`, `r/SideProject`) — Share genuinely helpful posts following each subreddit's rules.

## 4. Recommended Copy for Backlinks
> **Crowd Solve** — *Don't Just Scroll. Solve Something.*
> A free, community-powered platform to ask questions, post real-world problems, share research articles, vote in polls, and collaborate on practical solutions.
> Try it live: https://crowdsolve-alpha.vercel.app
