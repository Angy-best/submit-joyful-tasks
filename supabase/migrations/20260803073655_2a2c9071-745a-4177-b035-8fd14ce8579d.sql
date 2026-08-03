CREATE OR REPLACE FUNCTION public.send_welcome_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_messages (user_id, subject, body, category, color, cta_label, cta_href)
  VALUES (
    NEW.id,
    'Welcome to Submit Tasks',
    'Hi ' || COALESCE(NULLIF(TRIM(COALESCE(NEW.first_name, '')), ''), 'there') || ', welcome to Submit Tasks.' || chr(10) || chr(10) ||
    'We are glad to have you. Here is a quick guide to get you started:' || chr(10) || chr(10) ||
    '1. Order Now: browse the service list, pick a task, fill in the details and place your order.' || chr(10) ||
    '2. Wallet: fund your wallet first, orders are paid from your wallet balance.' || chr(10) ||
    '3. My Orders: track progress, request a revision, or download delivered work.' || chr(10) ||
    '4. Messages: receipts, delivery notices and updates land right here.' || chr(10) ||
    '5. Support: reach us any time if you need help with anything.' || chr(10) || chr(10) ||
    'Tap the button below to make your first order.',
    'Welcome',
    '#16a34a',
    'Make your first order',
    '/services'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_send_welcome_message ON public.profiles;
CREATE TRIGGER profiles_send_welcome_message
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.send_welcome_message();