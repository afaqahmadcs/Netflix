-- ============================================================================
-- CineVerse — Reference Taxonomy Seed (SAFE: NO fake customers or bookings)
-- Run optionally after migrations 001–004.
-- ============================================================================

INSERT INTO public.genres (name, slug, description) VALUES
  ('Action', 'action', 'High-stakes action and stunt-driven cinema'),
  ('Sci-Fi', 'sci-fi', 'Speculative science fiction and futuristic worlds'),
  ('Thriller', 'thriller', 'Suspenseful psychological and tactical thrillers'),
  ('Crime Mystery', 'crime-mystery', 'Investigations, noir, and mystery drama'),
  ('Drama', 'drama', 'Character-focused theatrical storytelling'),
  ('Survival', 'survival', 'Extreme-condition survival stories'),
  ('Historical Epic', 'historical-epic', 'Period epics and royal dramas'),
  ('Romance', 'romance', 'Romantic dramas and relationships'),
  ('Adventure', 'adventure', 'Expeditions and sweeping journeys'),
  ('Documentary', 'documentary', 'Non-fiction theatrical documentaries')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.ott_providers (name, slug, website_url, description) VALUES
  ('Netflix', 'netflix', 'https://www.netflix.com', 'Subscription streaming platform'),
  ('Amazon Prime Video', 'prime-video', 'https://www.primevideo.com', 'Prime membership & rental platform'),
  ('Disney+', 'disney-plus', 'https://www.disneyplus.com', 'Disney, Pixar, Marvel & Star Wars catalog'),
  ('Apple TV+', 'apple-tv-plus', 'https://tv.apple.com', 'Apple original series and films'),
  ('HBO Max', 'hbo-max', 'https://www.max.com', 'Warner Bros. & HBO library'),
  ('Hulu', 'hulu', 'https://www.hulu.com', 'Streaming originals & library (region-dependent)'),
  ('Paramount+', 'paramount-plus', 'https://www.paramountplus.com', 'Paramount films & series')
ON CONFLICT (slug) DO NOTHING;
