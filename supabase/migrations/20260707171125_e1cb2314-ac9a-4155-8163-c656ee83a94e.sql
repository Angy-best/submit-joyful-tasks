
UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','video_upload'],
  optional_fields = ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload']
  WHERE slug='video-to-audio';

UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','input_text'],
  optional_fields = ARRAY['file_upload','audio_upload','image_upload','document_upload','video_upload']
  WHERE slug='human-tts';

UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','input_text'],
  optional_fields = ARRAY['file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']
  WHERE slug='notes-to-report';

UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','input_text','length'],
  optional_fields = ARRAY['file_upload','audio_upload','image_upload','document_upload','video_upload']
  WHERE slug='slide-deck-formatting';

UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','input_text'],
  optional_fields = ARRAY['file_upload','audio_upload','image_upload','document_upload','video_upload']
  WHERE slug='article-to-pdf';

UPDATE services SET required_fields = ARRAY['task_title','brief_instructions','input_text'],
  optional_fields = ARRAY['file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']
  WHERE slug IN ('proposal-doc-creation','restructure-drafts','headline-hierarchy','readability-improvement','tone-alignment','executive-summary');
