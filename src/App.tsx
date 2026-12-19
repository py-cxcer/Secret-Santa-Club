import { motion } from 'motion/react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Snow } from './components/art';
import { Card } from './components/ui';
import { configured } from './lib/supabase';
import Create from './pages/Create';
import Details from './pages/Details';
import EventLayout from './pages/EventLayout';
import Home from './pages/Home';
import Join from './pages/Join';
import Landing from './pages/Landing';
import { DrawManagement, Exclusions, OrganizerLayout, Overview, Participants, Settings } from './pages/Organizer';
import Questions from './pages/Questions';
import Recover from './pages/Recover';
import Reveal from './pages/Reveal';
import { MyWishlist, RecipientWishlist } from './pages/Wishlist';

/** The bouncing mascot that sits either side of the site name; still for people who prefer less motion. */
const HeaderCat = ({ mirrored = false }: { mirrored?: boolean }) => (
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcSet="/assets/characters/santa-cat-still.png" />
    <img src="/assets/characters/santa-cat-happy.webp" alt="" width={437} height={385} className={`h-auto w-9 min-[360px]:w-11 ${mirrored ? '-scale-x-100' : ''}`} />
  </picture>
);

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      <Snow />
      <div className="relative z-10 mx-auto max-w-3xl px-4 pb-16">
        <header className="flex justify-center py-2">
          <Link to="/" className="flex min-h-11 items-center gap-1.5 whitespace-nowrap font-display text-lg font-bold text-forest min-[360px]:gap-2 min-[360px]:text-xl">
            <HeaderCat />
            The Secret Santa Club
            <HeaderCat mirrored />
          </Link>
        </header>
        <span aria-hidden className="divider" />
        <motion.main key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pt-6">
          {!configured ? (
            <Card title="Almost ready">
              <p>Copy <code>.env.example</code> to <code>.env</code>, add your Supabase URL and anon key, then restart the dev server. See the README.</p>
            </Card>
          ) : (
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/create" element={<Create />} />
              <Route path="/join/:code" element={<Join />} />
              <Route path="/recover" element={<Recover />} />
              <Route path="/events/:eventId" element={<EventLayout />}>
                <Route index element={<Home />} />
                <Route path="reveal" element={<Reveal />} />
                <Route path="wishlist" element={<MyWishlist />} />
                <Route path="recipient" element={<RecipientWishlist />} />
                <Route path="questions" element={<Questions />} />
                <Route path="details" element={<Details />} />
                <Route path="organize" element={<OrganizerLayout />}>
                  <Route index element={<Overview />} />
                  <Route path="participants" element={<Participants />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="exclusions" element={<Exclusions />} />
                  <Route path="draw" element={<DrawManagement />} />
                </Route>
              </Route>
              <Route path="*" element={<Card title="Lost in the snow"><p>That page does not exist. <Link className="underline" to="/">Go home</Link></p></Card>} />
            </Routes>
          )}
        </motion.main>
      </div>
    </>
  );
}
