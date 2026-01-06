-- Enable RLS and policies for reventa_arqueos

ALTER TABLE public.reventa_arqueos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_arqueos' AND policyname = 'Allow anon select reventa_arqueos'
  ) THEN
    CREATE POLICY "Allow anon select reventa_arqueos" ON public.reventa_arqueos FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_arqueos' AND policyname = 'Allow anon insert reventa_arqueos'
  ) THEN
    CREATE POLICY "Allow anon insert reventa_arqueos" ON public.reventa_arqueos FOR INSERT WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_arqueos' AND policyname = 'Allow anon update reventa_arqueos'
  ) THEN
    CREATE POLICY "Allow anon update reventa_arqueos" ON public.reventa_arqueos FOR UPDATE USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_arqueos' AND policyname = 'Allow anon delete reventa_arqueos'
  ) THEN
    CREATE POLICY "Allow anon delete reventa_arqueos" ON public.reventa_arqueos FOR DELETE USING (true);
  END IF;
END $$;
