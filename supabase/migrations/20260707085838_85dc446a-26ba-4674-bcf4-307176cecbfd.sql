
INSERT INTO public.services
  (category, name, slug, pricing_model, unit_price, delivery_days, min_price, max_upload_mb, description, sort_order)
VALUES
  ('Writing', 'SEO Blog Writing',        'seo-blog-writing',        'per_word',    0.50, 3,  25, 100, 'Long-form SEO articles researched, written and optimised for search.', 10),
  ('Writing', 'Blog Writing',             'blog-writing',            'per_word',    0.45, 3,  20, 100, 'Engaging blog posts written to your brief and voice.', 11),
  ('Writing', 'Article Writing',          'article-writing',         'per_word',    0.40, 3,  20, 100, 'General articles for magazines, publications and web.', 12),
  ('Writing', 'Ghostwriting',             'ghostwriting',            'per_word',    0.65, 5,  50, 100, 'Ghostwritten articles, essays, memoirs and thought leadership.', 13),
  ('Writing', 'Copywriting',              'copywriting',             'per_word',    0.60, 3,  30, 100, 'Persuasive marketing copy for landing pages, ads and campaigns.', 14),
  ('Writing', 'Technical Writing',        'technical-writing',       'per_word',    0.55, 4,  40, 100, 'Clear technical documentation, guides and API references.', 15),
  ('Writing', 'Documentation',            'documentation',           'per_word',    0.50, 4,  30, 100, 'Product and internal documentation written for clarity.', 16),
  ('Writing', 'Editing & Proofreading',   'editing-proofreading',    'per_word',    0.20, 2,  15, 100, 'Line-level editing, proofreading and polish for any manuscript.', 17),
  ('Writing', 'Translation',              'translation',             'per_word',    0.30, 3,  20, 100, 'Human translation between major world languages.', 18),
  ('Writing', 'Product Descriptions',     'product-descriptions',    'per_word',    0.40, 2,  15, 100, 'Store-ready product descriptions optimised for conversion.', 19),
  ('Writing', 'Resume / CV Writing',      'resume-cv-writing',       'per_word',    0.75, 3,  40, 100, 'Professionally rewritten resume/CV tailored to your target roles.', 20),
  ('Writing', 'Cover Letter',             'cover-letter',            'per_word',    0.75, 2,  30, 100, 'Tailored cover letter written to match a specific role.', 21),

  ('Media',   'Video Summary',            'video-summary',           'per_minute',  3.00, 3,  15, 1024, 'Concise written summary of any uploaded video.', 30),
  ('Media',   'Audio Translation',        'audio-translation',       'per_minute',  4.00, 3,  20, 1024, 'Translated transcript of your uploaded audio.', 31),
  ('Media',   'Video to Audio',           'video-to-audio',          'per_minute',  1.50, 1,  10, 1024, 'Extract clean audio from your video.', 32),
  ('Media',   'Video Repurposing',        'video-repurposing',       'per_minute',  5.00, 5,  25, 1024, 'Repurpose long videos into short-form clips for social.', 33),
  ('Media',   'Audio Transcription',      'audio-transcription',     'per_minute',  2.00, 2,  10, 1024, 'Word-for-word transcription of your audio or video.', 34),
  ('Media',   'Podcast Editing',          'podcast-editing',         'per_minute',  3.50, 4,  25, 1024, 'Clean edits, noise reduction and mixing for podcast episodes.', 35),

  ('Presentations', 'Presentation Design','presentation-design',     'per_slide',  10.00, 5,  50, 200, 'Custom-designed slide deck built to your brief.', 40),
  ('Presentations', 'Pitch Deck Design',  'pitch-deck-design',       'per_slide',  15.00, 5, 100, 200, 'Investor-ready pitch deck design with narrative structure.', 41),

  ('Documents', 'Book Formatting',        'book-formatting',         'per_page',    7.00, 5,  35, 100, 'Print- and e-book-ready manuscript formatting.', 50),
  ('Documents', 'Document Formatting',    'document-formatting',     'per_page',    5.00, 3,  20, 100, 'Format reports, whitepapers and manuals to a clean, consistent style.', 51),
  ('Documents', 'eBook Layout',           'ebook-layout',            'per_page',    6.00, 5,  30, 100, 'EPUB/MOBI-ready ebook layout and typesetting.', 52),

  ('Email',   'Cold Email Writing',       'cold-email-writing',      'per_email',  15.00, 2,  15, 25,  'High-converting cold outreach emails.', 60),
  ('Email',   'Newsletter Writing',       'newsletter-writing',      'per_email',  20.00, 3,  20, 25,  'Branded newsletters written for your audience.', 61),
  ('Email',   'Email Sequence',           'email-sequence',          'per_email',  18.00, 4,  36, 25,  'Multi-step nurture or onboarding email sequences.', 62),

  ('Design',  'Album Cover Design',       'album-cover-design',      'per_design', 120.00, 5, 120, 100, 'Original album/single cover artwork.', 70),
  ('Design',  'Illustration',             'illustration',            'per_design', 150.00, 5, 150, 100, 'Custom illustrations for editorial, product or personal use.', 71),
  ('Design',  'Social Media Graphics',    'social-media-graphics',   'per_design',  35.00, 3,  35, 100, 'On-brand graphics for Instagram, X, LinkedIn and more.', 72),
  ('Design',  'Tattoo Design',            'tattoo-design',           'per_design',  90.00, 4,  90, 100, 'Custom tattoo artwork based on your idea.', 73),
  ('Design',  'Logo Design',              'logo-design',             'per_design', 250.00, 5, 250, 100, 'Original logo design with source files.', 74),
  ('Design',  'Business Card Design',     'business-card-design',    'per_design',  60.00, 3,  60, 100, 'Print-ready business card design.', 75),
  ('Design',  'Flyer Design',             'flyer-design',            'per_design',  75.00, 3,  75, 100, 'Eye-catching flyer design for events and promos.', 76),
  ('Design',  'Poster Design',            'poster-design',           'per_design',  85.00, 3,  85, 100, 'High-impact poster design in your chosen format.', 77),

  ('Research & Strategy', 'Market Research',    'market-research',      'per_project', 1000.00, 10, 1000, 100, 'In-depth market research report with insights and recommendations.', 80),
  ('Research & Strategy', 'SEO Audit',          'seo-audit',            'per_project',  350.00,  5,  350, 100, 'Full technical + content SEO audit of your website.', 81),
  ('Research & Strategy', 'Brand Strategy',     'brand-strategy',       'per_project',  800.00,  7,  800, 100, 'Positioning, messaging and identity direction for your brand.', 82),
  ('Research & Strategy', 'Content Strategy',   'content-strategy',     'per_project',  600.00,  7,  600, 100, 'Editorial calendar and content plan mapped to your goals.', 83)
ON CONFLICT (slug) DO UPDATE SET
  category      = EXCLUDED.category,
  name          = EXCLUDED.name,
  pricing_model = EXCLUDED.pricing_model,
  unit_price    = EXCLUDED.unit_price,
  delivery_days = EXCLUDED.delivery_days,
  min_price     = EXCLUDED.min_price,
  max_upload_mb = EXCLUDED.max_upload_mb,
  description   = EXCLUDED.description,
  sort_order    = EXCLUDED.sort_order,
  active        = true;
