-- Create journals table
CREATE TABLE IF NOT EXISTS public.journals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    template_id TEXT NOT NULL,
    content JSONB NOT NULL,
    display_text TEXT NOT NULL,
    bg_style TEXT
);

-- Create encouragements table
CREATE TABLE IF NOT EXISTS public.encouragements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    text TEXT NOT NULL
);

-- Enable RLS for journals
ALTER TABLE public.journals ENABLE ROW LEVEL SECURITY;

-- Policy to allow anyone to read journals
CREATE POLICY "Allow public read access to journals" 
ON public.journals FOR SELECT 
TO anon 
USING (true);

-- Policy to allow anyone to insert journals
CREATE POLICY "Allow public insert access to journals" 
ON public.journals FOR INSERT 
TO anon 
WITH CHECK (true);

-- Enable RLS for encouragements
ALTER TABLE public.encouragements ENABLE ROW LEVEL SECURITY;

-- Policy to allow anyone to read encouragements
CREATE POLICY "Allow public read access to encouragements" 
ON public.encouragements FOR SELECT 
TO anon 
USING (true);

-- Policy to allow anyone to insert encouragements
CREATE POLICY "Allow public insert access to encouragements" 
ON public.encouragements FOR INSERT 
TO anon 
WITH CHECK (true);

-- Insert some default encouragements so the app is not empty at first launch
INSERT INTO public.encouragements (text) VALUES
('Kamu sudah berjuang dengan sangat baik hari ini. Istirahat yang cukup ya!'),
('Tidak apa-apa merasa lelah, esok adalah hari baru yang penuh dengan kemungkinan baru.'),
('Ingatlah bahwa kamu berharga, terlepas dari apa pun pencapaianmu hari ini.'),
('Badai pasti berlalu, tetap semangat!'),
('Terima kasih sudah bertahan sampai detik ini. Proud of you!');

-- Create submissions_ratelimit table
CREATE TABLE IF NOT EXISTS public.submissions_ratelimit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Enable RLS for submissions_ratelimit
ALTER TABLE public.submissions_ratelimit ENABLE ROW LEVEL SECURITY;

-- Allow public inserts
CREATE POLICY "Allow public insert to rate limit logs"
ON public.submissions_ratelimit FOR INSERT
TO anon
WITH CHECK (true);

-- Allow public selects
CREATE POLICY "Allow public read rate limit logs"
ON public.submissions_ratelimit FOR SELECT
TO anon
USING (true);

