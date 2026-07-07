UPDATE services
SET
  pricing_model = 'per_project',
  required_fields = ARRAY['task_title','brief_instructions'],
  optional_fields = ARRAY['input_text','file_upload','audio_upload','image_upload','document_upload','video_upload','spreadsheet_upload']
WHERE slug = 'business-email-writing';