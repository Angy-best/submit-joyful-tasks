
-- policy-simplification: remove input_text, file_upload
UPDATE services SET
  required_fields = array_remove(array_remove(required_fields, 'input_text'), 'file_upload'),
  optional_fields = array_remove(array_remove(optional_fields, 'input_text'), 'file_upload')
WHERE slug = 'policy-simplification';

-- H. Content Structuring & Editing: remove file, document, video, audio, spreadsheet uploads
UPDATE services SET
  required_fields = array_remove(array_remove(array_remove(array_remove(array_remove(required_fields,'file_upload'),'document_upload'),'video_upload'),'audio_upload'),'spreadsheet_upload'),
  optional_fields = array_remove(array_remove(array_remove(array_remove(array_remove(optional_fields,'file_upload'),'document_upload'),'video_upload'),'audio_upload'),'spreadsheet_upload')
WHERE category = 'H. Content Structuring & Editing';

-- business-email: remove input_text, spreadsheet_upload, document_upload
UPDATE services SET
  required_fields = array_remove(array_remove(array_remove(required_fields,'input_text'),'spreadsheet_upload'),'document_upload'),
  optional_fields = array_remove(array_remove(array_remove(optional_fields,'input_text'),'spreadsheet_upload'),'document_upload')
WHERE slug = 'business-email';

-- refine-memos, refine-meeting-summaries: remove file, document, spreadsheet, audio, video
UPDATE services SET
  required_fields = array_remove(array_remove(array_remove(array_remove(array_remove(required_fields,'file_upload'),'document_upload'),'spreadsheet_upload'),'audio_upload'),'video_upload'),
  optional_fields = array_remove(array_remove(array_remove(array_remove(array_remove(optional_fields,'file_upload'),'document_upload'),'spreadsheet_upload'),'audio_upload'),'video_upload')
WHERE slug IN ('refine-memos','refine-meeting-summaries');

-- guides-manuals, how-to-docs, faq-docs, interview-to-article: remove file, document, spreadsheet, video
UPDATE services SET
  required_fields = array_remove(array_remove(array_remove(array_remove(required_fields,'file_upload'),'document_upload'),'spreadsheet_upload'),'video_upload'),
  optional_fields = array_remove(array_remove(array_remove(array_remove(optional_fields,'file_upload'),'document_upload'),'spreadsheet_upload'),'video_upload')
WHERE slug IN ('guides-manuals','how-to-docs','faq-docs','interview-to-article');
