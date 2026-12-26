-- ============================================================================
-- CineVerse — Migration 004: Supabase Storage Buckets & Policies
-- Restricts uploads to JPEG/PNG/WebP (no SVG uploads to mitigate XSS risk).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('movie-artwork', 'movie-artwork', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('cast-images',   'cast-images',   true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('cinema-images', 'cinema-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars',       'avatars',       true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access for all CineVerse media buckets
DROP POLICY IF EXISTS "cineverse_media_public_read" ON storage.objects;
CREATE POLICY "cineverse_media_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('movie-artwork', 'cast-images', 'cinema-images', 'avatars'));

-- Admin-only write/update/delete for catalog, cast, and cinema imagery
DROP POLICY IF EXISTS "cineverse_catalog_admin_insert" ON storage.objects;
CREATE POLICY "cineverse_catalog_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('movie-artwork', 'cast-images', 'cinema-images')
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "cineverse_catalog_admin_update" ON storage.objects;
CREATE POLICY "cineverse_catalog_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('movie-artwork', 'cast-images', 'cinema-images')
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id IN ('movie-artwork', 'cast-images', 'cinema-images')
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "cineverse_catalog_admin_delete" ON storage.objects;
CREATE POLICY "cineverse_catalog_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('movie-artwork', 'cast-images', 'cinema-images')
    AND public.is_admin()
  );

-- Avatars: users can manage ONLY their own folder `<auth.uid()>/<filename>`
DROP POLICY IF EXISTS "cineverse_avatars_owner_insert" ON storage.objects;
CREATE POLICY "cineverse_avatars_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "cineverse_avatars_owner_update" ON storage.objects;
CREATE POLICY "cineverse_avatars_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "cineverse_avatars_owner_delete" ON storage.objects;
CREATE POLICY "cineverse_avatars_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );
