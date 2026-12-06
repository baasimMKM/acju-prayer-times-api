-- Ensure FK index exists on prayer_times.source_id
CREATE INDEX IF NOT EXISTS idx_prayer_times_source_id
ON public.prayer_times(source_id);

-- Enable Row Level Security on all public API tables
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prayer_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dataset_versions ENABLE ROW LEVEL SECURITY;

-- Grant read-only SELECT privileges for API roles
GRANT SELECT ON public.locations TO anon, authenticated;
GRANT SELECT ON public.monthly_sources TO anon, authenticated;
GRANT SELECT ON public.prayer_times TO anon, authenticated;
GRANT SELECT ON public.dataset_versions TO anon, authenticated;

-- Allow public read access for all tables
DROP POLICY IF EXISTS "Allow public read access on locations" ON public.locations;
CREATE POLICY "Allow public read access on locations"
  ON public.locations
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on monthly_sources" ON public.monthly_sources;
CREATE POLICY "Allow public read access on monthly_sources"
  ON public.monthly_sources
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on prayer_times" ON public.prayer_times;
CREATE POLICY "Allow public read access on prayer_times"
  ON public.prayer_times
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on dataset_versions" ON public.dataset_versions;
CREATE POLICY "Allow public read access on dataset_versions"
  ON public.dataset_versions
  FOR SELECT
  TO anon, authenticated
  USING (true);
