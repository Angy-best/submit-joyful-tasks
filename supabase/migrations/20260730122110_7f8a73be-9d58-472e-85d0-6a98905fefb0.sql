UPDATE public.user_messages
SET cta_label = 'Take action'
WHERE category = 'Delayed Submission'
  AND cta_href LIKE '/orders/%';