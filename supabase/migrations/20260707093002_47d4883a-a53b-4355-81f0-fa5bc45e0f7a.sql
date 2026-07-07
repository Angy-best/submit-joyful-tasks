
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS required_fields text[] NOT NULL DEFAULT ARRAY['task_title','brief_instructions']::text[],
  ADD COLUMN IF NOT EXISTS optional_fields text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Hide previous seed rows; the doc-driven upsert below reactivates the ones we keep.
UPDATE public.services SET active = false;

INSERT INTO public.services
  (slug, name, category, description, pricing_model, unit_price, delivery_days, min_price, max_upload_mb, sort_order, active, required_fields, optional_fields)
VALUES
-- A. Writing & Content
('seo-blog-writing','SEO Blog Writing','A. Writing & Content','Long-form, keyword-optimized SEO blog posts.','per_word',0.50,5,25,100,101,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('newsletter-writing','Newsletter Writing','A. Writing & Content','Substack and email campaign newsletters.','per_word',0.40,3,20,100,102,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('ghostwriting','Ghostwriting','A. Writing & Content','Ghostwriting for founders, executives and creators.','per_word',0.75,7,50,100,103,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('thought-leadership','Thought Leadership Posts','A. Writing & Content','LinkedIn / X threads that build authority.','per_word',0.50,3,15,100,104,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('script-writing','Script Writing','A. Writing & Content','YouTube, TikTok and explainer video scripts.','per_word',0.40,4,20,100,105,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('case-study-writing','Case Study Writing','A. Writing & Content','Business results and product impact stories.','per_word',0.60,5,40,100,106,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('landing-page-copy','Landing Page Copywriting','A. Writing & Content','Conversion-focused landing page copy.','per_project',250,5,250,100,107,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('product-descriptions','Product Descriptions','A. Writing & Content','E-commerce, SaaS, and catalog product copy.','per_word',0.25,3,15,100,108,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),

-- B. Translation Tasks
('text-translation','Text Translation','B. Translation Tasks','Meaning and tone adaptation across languages.','per_word',0.20,3,15,100,201,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('subtitling','Subtitling','B. Translation Tasks','Subtitles for videos, courses, and webinars.','per_minute',3,5,15,1024,202,true,
  ARRAY['task_title','brief_instructions','video_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload']),
('audio-translation','Audio Translation','B. Translation Tasks','Translate audio into another language.','per_minute',3,5,15,250,203,true,
  ARRAY['task_title','brief_instructions','audio_upload'], ARRAY['length','input_text','file_upload','image_upload','document_upload','video_upload']),

-- C. Marketing & Advertising
('ad-campaign-copy','Ad Campaign Copy','C. Marketing & Advertising','Meta, Instagram, Facebook, Google, TikTok ads.','per_project',80,3,80,100,301,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('email-marketing-sequence','Email Marketing Sequence','C. Marketing & Advertising','Funnels and drip campaigns.','per_email',20,4,40,100,302,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('social-caption-hashtags','Social Media Captions & Hashtags','C. Marketing & Advertising','Captions and hashtags for social posts.','per_email',10,2,20,100,303,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('content-strategy-plan','Content Strategy Planning','C. Marketing & Advertising','What to post, when, and why.','per_project',120,5,120,100,304,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),

-- D. Creative + Visual Communication
('presentation-design','Presentation Design','D. Creative + Visual Communication','Pitch decks, investor decks.','per_slide',10,5,50,100,401,true,
  ARRAY['task_title','brief_instructions','document_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','video_upload','spreadsheet_upload']),
('infographic-creation','Infographic Creation','D. Creative + Visual Communication','Data storytelling infographics.','per_design',35,4,35,100,402,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('social-graphic-design','Social Media Graphic Design','D. Creative + Visual Communication','Posts, carousels, social graphics.','per_design',20,3,20,25,403,true,
  ARRAY['task_title','brief_instructions','image_upload'], ARRAY['length','input_text','file_upload','audio_upload','document_upload','video_upload','spreadsheet_upload']),

-- E. Research & Knowledge Work
('market-research-summary','Market Research Summary','E. Research & Knowledge Work','Concise market research reports.','per_project',150,7,150,100,501,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('competitor-analysis','Competitor Analysis Report','E. Research & Knowledge Work','Structured competitor benchmarking.','per_project',150,7,150,100,502,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('trend-reports','Trend Reports','E. Research & Knowledge Work','Industry and consumer behavior trends.','per_project',150,7,150,100,503,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('policy-simplification','Policy / Document Simplification','E. Research & Knowledge Work','Plain-language versions of policies and long docs.','per_page',7,5,14,100,504,true,
  ARRAY['task_title','brief_instructions','document_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','video_upload','spreadsheet_upload']),

-- F. Audio / Video Content
('video-summaries','Video Summaries & Breakdowns','F. Audio / Video Content','Structured summaries of long videos.','per_minute',3,3,15,1024,601,true,
  ARRAY['task_title','brief_instructions','video_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload']),
('video-to-audio','Video to Audio Conversion','F. Audio / Video Content','Extract audio tracks from video files.','per_minute',2,2,10,1024,602,true,
  ARRAY['task_title','video_upload'], ARRAY['brief_instructions','length','input_text','file_upload','audio_upload','image_upload','document_upload']),
('human-tts','Human Text-to-Speech','F. Audio / Video Content','Human narration of your text.','per_word',0.15,4,15,100,603,true,
  ARRAY['task_title','input_text'], ARRAY['brief_instructions','length','file_upload','audio_upload','image_upload','document_upload','video_upload']),

-- G. Document Formatting & Publishing
('notes-to-report','Convert Raw Notes to Polished Report','G. Document Formatting & Publishing','Turn rough notes into a finished report.','per_word',0.50,5,25,100,701,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('ebook-formatting','Ebook Formatting','G. Document Formatting & Publishing','Print- and e-reader-ready ebook layout.','per_project',120,5,120,100,702,true,
  ARRAY['task_title','brief_instructions','document_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','video_upload']),
('slide-deck-formatting','Slide Deck Formatting','G. Document Formatting & Publishing','Clean, consistent formatting of an existing deck.','per_slide',5,3,15,100,703,true,
  ARRAY['task_title','document_upload'], ARRAY['brief_instructions','length','input_text','file_upload','audio_upload','image_upload','video_upload']),
('article-to-pdf','Article to PDF Conversion','G. Document Formatting & Publishing','Turn an article into a shareable PDF.','per_project',15,2,15,100,704,true,
  ARRAY['task_title','document_upload'], ARRAY['brief_instructions','length','input_text','file_upload','audio_upload','image_upload','video_upload']),
('proposal-doc-creation','Proposal Document Creation','G. Document Formatting & Publishing','Build a proposal from drafts and raw notes.','per_word',0.50,5,25,100,705,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),

-- H. Content Structuring & Editing
('restructure-drafts','Restructure Messy Drafts','H. Content Structuring & Editing','Reorganise drafts into logical flow.','per_word',0.25,4,15,100,801,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('headline-hierarchy','Headline Hierarchy Creation','H. Content Structuring & Editing','H1/H2/H3 structuring for readability.','per_word',0.10,3,10,100,802,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('readability-improvement','Readability Improvement','H. Content Structuring & Editing','Break walls of text into scannable content.','per_word',0.20,3,15,100,803,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('tone-alignment','Tone Alignment Editing','H. Content Structuring & Editing','Make multiple writers sound like one voice.','per_word',0.30,4,20,100,804,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('executive-summaries','Executive Summary Condensing','H. Content Structuring & Editing','Condense long text into executive summaries.','per_word',0.20,3,15,100,805,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),

-- I. Data → Story Conversion
('survey-to-report','Convert Survey Results to Report','I. Data → Story Conversion','Turn survey results into readable reports.','per_project',150,5,150,100,901,true,
  ARRAY['task_title','brief_instructions','spreadsheet_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('spreadsheet-narrative','Spreadsheet to Narrative','I. Data → Story Conversion','Explain what the data means, in plain language.','per_project',120,5,120,100,902,true,
  ARRAY['task_title','brief_instructions','spreadsheet_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('research-insights-summary','Research Insights Summary','I. Data → Story Conversion','Insights summaries from raw research data.','per_project',150,5,150,100,903,true,
  ARRAY['task_title','brief_instructions','spreadsheet_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload']),
('key-findings-doc','Key Findings Document','I. Data → Story Conversion','"Key findings" documents from analysis reports.','per_project',100,5,100,100,904,true,
  ARRAY['task_title','brief_instructions','document_upload'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','video_upload','spreadsheet_upload']),

-- J. Business Communication Support
('business-email-writing','Formal Business Email Writing','J. Business Communication Support','Client, partnership, and outreach emails.','per_email',20,2,20,100,1001,true,
  ARRAY['task_title','brief_instructions','length'], ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('refine-memos','Refine Internal Memos','J. Business Communication Support','Polish internal memos and announcements.','per_word',0.20,2,10,100,1002,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('refine-meeting-summaries','Refine Meeting Summaries','J. Business Communication Support','Refine meeting summaries and action points.','per_word',0.20,2,10,100,1003,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('onboarding-docs','Onboarding Documents','J. Business Communication Support','Onboarding docs for teams or customers.','per_project',150,5,150,100,1004,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),

-- K. Knowledge Packaging
('guides-manuals','Guides & Manuals','K. Knowledge Packaging','Turn raw information into guides or manuals.','per_word',0.50,7,50,100,1101,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('how-to-docs','How-to Documentation','K. Knowledge Packaging','"How-to" documentation from scattered instructions.','per_word',0.50,5,25,100,1102,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('faq-docs','FAQ Documents','K. Knowledge Packaging','Build FAQ documents from conversations or support logs.','per_word',0.30,4,15,100,1103,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']),
('interview-to-article','Interview to Article','K. Knowledge Packaging','Convert interviews into structured articles.','per_word',0.50,5,25,100,1104,true,
  ARRAY['task_title','brief_instructions'], ARRAY['length','input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload'])

ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  pricing_model = EXCLUDED.pricing_model,
  unit_price = EXCLUDED.unit_price,
  delivery_days = EXCLUDED.delivery_days,
  min_price = EXCLUDED.min_price,
  max_upload_mb = EXCLUDED.max_upload_mb,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active,
  required_fields = EXCLUDED.required_fields,
  optional_fields = EXCLUDED.optional_fields;
