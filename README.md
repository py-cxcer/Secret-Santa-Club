<div align="center">

# 🎁 The Secret Santa Club

**Secret Santa, wrapped with care.**<br>
Share one link. Everyone joins with just a name. Names are drawn in secret, and the present opens with a little gift-cat surprise.

[**Try it live**](https://secret-santa-club-seven.vercel.app) · [How it works](#-how-it-works) · [Run it yourself](#-run-it-yourself) · [Privacy](#-privacy-by-design)

<br>

<img src="docs/screenshots/hero.webp" alt="The Secret Santa Club home page: a pixel-art gift box with a bow, the words 'Secret Santa, wrapped with care' and a Create an event button" width="820">

</div>

<br>

## ✨ Why you'll like it

- **No accounts, no emails.** Friends open the invitation link, type a name and they're in. Phones and laptops both work.
- **A draw nobody can peek at.** Names are drawn on the server. Not even the organizer can see who drew whom.
- **A reveal worth waiting for.** Tap the present, watch it shake, and a gift cat pops out holding your person's name.
- **Wishlists with personality.** Give your Santa hints on a shopping list, a till receipt, a gift tag or an airmail letter, in five colours.
- **Ask without giving yourself away.** Send your recipient an anonymous question and they can answer it without ever knowing who asked.
- **Alerts on your phone.** A bell inside the app, plus real phone notifications when a question arrives or names are drawn.

<br>

## 🧭 How it works

<table>
  <tr>
    <td width="33%" valign="top"><b>1. Invite</b><br>The organizer sets a name, two dates and optional limits, then shares one link.</td>
    <td width="33%" valign="top"><b>2. Draw</b><br>When registration closes, one tap draws the names. Exclusions, like partners, are respected.</td>
    <td width="33%" valign="top"><b>3. Surprise</b><br>Everyone opens their present, reads their person's wishlist and wraps something lovely.</td>
  </tr>
</table>

<br>

## 📸 A tour

### Join with a name and pick an avatar

Guests arrive on a warm invitation page. They choose one of 16 built-in avatars or upload a photo of their own.

<div align="center">
<img src="docs/screenshots/invitation.webp" alt="The invitation page for the Cozy Office Secret Santa with a join form and a grid of sixteen avatars" width="640">
</div>

<br>

### Open your present

The reveal is the heart of the app. A sealed gift shakes, opens, and shows who you're the Secret Santa for.

<div align="center">
<img src="docs/screenshots/reveal.webp" alt="The reveal: a gift cat bursts out of a present above the words You're the Secret Santa for Ada" width="820">
</div>

<br>

### Wishlists that look like something

Everyone can see a live preview of how their Santa will see their list while they write it.

<div align="center">
<img src="docs/screenshots/wishlist.webp" alt="The wishlist editor with gift ideas on the left and a live shopping-list preview on the right" width="820">
</div>

<br>

### Anonymous questions

Stuck on a gift? Ask a question. Your recipient sees it and answers, and never learns it was you.

<div align="center">
<img src="docs/screenshots/questions.webp" alt="The questions page showing a question answered anonymously" width="820">
</div>

<br>

### Everything at a glance

A countdown to the exchange, your wishlist, incoming questions, a private gift tracker (not started, shopping, purchased, wrapped, delivered) and everyone who joined.

<div align="center">
<img src="docs/screenshots/home.webp" alt="The event home page with a countdown, wishlist, questions, gift progress and participants" width="820">
</div>

<br>

### Made for phones

Most people will join from their phone, so every screen is built for small screens first, with large tap targets and no sideways scrolling.

<div align="center">
<img src="docs/screenshots/phones.webp" alt="Four phone screens: the invitation, the event home page, the reveal and the wishlist" width="820">
</div>

<br>

### For the organizer

A calm control room for the person who sets it all up.

<div align="center">
<img src="docs/screenshots/draw.webp" alt="Draw management showing that names are drawn and sealed" width="820">
</div>

- Share the invitation link, see who has joined, and remove someone while registration is open.
- Add restrictions ("these two shouldn't draw each other"), close registration, then draw.
- Reopen registration until the names are drawn, or delete the event by typing its name.

<br>

## 🔒 Privacy by design

- Browsers can't read or write any table directly. Everything goes through a small set of database functions that check who is asking. The only thing a browser reads on its own is its own notifications, which never carry a sender.
- The draw runs in the [draw](supabase/functions/draw/index.ts) Edge Function, using a cryptographically secure random source. No request ever returns the full list of who drew whom, not even to the organizer.
- Questions and phone alerts are worded so they never reveal who asked or answered.
- A one-time **recovery code** brings your events back if you clear your browser or change phones.
- Strict security headers (CSP, no framing, no sniffing) and per-user rate limits are on by default.
- Anyone with access to your Supabase dashboard can read the database, including the assignments. The "even the organizer can't see" promise applies to the app.

<br>

## 🧰 Built with

| | |
|---|---|
| **App** | React 19, Vite, TypeScript, Tailwind CSS, Motion, Lucide |
| **Backend** | Supabase: Postgres with row level security, anonymous sign-in, Edge Functions, Realtime, Storage |
| **Alerts** | Web Push (VAPID) with a service worker |
| **Hosting** | Vercel |
| **Tests** | Vitest, with the real migrations running in an in-process Postgres |

<br>

## 🚀 Run it yourself

You need Node.js (LTS) and a free [Supabase](https://supabase.com) project.

1. Create the Supabase project.
2. In **Authentication**, enable **Anonymous sign-ins**.
3. Link the project, apply the database and deploy the functions:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote
   npx supabase functions deploy draw
   npx supabase functions deploy push
   ```

4. Copy `.env.example` to `.env` and fill in the project URL and the anon key.
5. `npm install`, then `npm run dev`.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to Edge Functions automatically. Never put the service role key in `.env` or in Vercel.

### Phone alerts (optional)

The in-app bell works without any setup. Alerts that reach a phone with the app closed need a key pair:

1. Make the keys: `npx web-push generate-vapid-keys`.
2. Give the **private** key to the Edge Functions, never to the website:
   `npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://your-site`
3. Put the **public** key in `.env` and in Vercel as `VITE_VAPID_PUBLIC_KEY`.
4. Deploy `push` and `draw` again.

On iPhone, alerts work only after the person adds the site to their Home Screen (Share, then **Add to Home Screen**) and opens it from there.

### Deploy to Vercel

Import the GitHub repository, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY`, and deploy. [vercel.json](vercel.json) handles the invitation-link fallback and the security headers.

Before sharing widely, review Supabase's rate limits for anonymous sign-ins and consider enabling CAPTCHA protection. Per-user limits in the database can't stop someone who keeps creating new anonymous identities.

<br>

## ✅ Checks

```sh
npm test       # matching algorithm, plus the real migrations in an in-process Postgres
npm run build  # type-check and production build
```

The tests do not cover the Supabase platform itself: avatar uploads, Realtime delivery and the deployed Edge Functions need checking against your own project.

<br>

## 🧩 Choices made along the way

- A draw needs at least 3 people (with 2, both would know the answer).
- The organizer can reopen registration until names are drawn.
- A recovery code works once and restores every event of that identity.
- Uploaded profile pictures are stored in a public bucket under unguessable names.

<br>

## 🎨 Artwork

The home page and the gift reveal use the Holiday Gift Cat Reveal animation from [public/assets/gifts](public/assets/gifts/), with the background made transparent. The Santa cat mascot is in [public/assets/characters](public/assets/characters/), and the hand-made decorations are in [public/assets/decorations](public/assets/decorations/).

Please check the rights before sharing the app widely:

- The stickers in [public/assets/stickers](public/assets/stickers/) are cut from a sticker sheet that carries a `FB: Lyn` watermark. Confirm you may use that artwork, and credit the artist.
- The built-in avatars in [public/assets/avatars](public/assets/avatars/) show Snoopy and Woodstock from *Peanuts*, which are trademarks and artwork of their owners. They are included here for a private project. Replace them with art you have permission to use before making the app public.

<br>

<div align="center">

Made with 🎄 for people who love giving gifts.

</div>
