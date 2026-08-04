import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { latestDeliveryAlert } from "@/lib/messages.functions";

const SEEN_KEY = "st-delivery-alert-seen";

/**
 * Shows a system (phone) notification only for delivered tasks and delivered
 * revisions. Nothing else raises a phone notification.
 */
export function useDeliveryNotifications(enabled: boolean) {
  const fetchLatest = useServerFn(latestDeliveryAlert);
  const { data } = useQuery({
    queryKey: ["delivery-alert"],
    queryFn: () => fetchLatest(),
    enabled,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!data || typeof window === "undefined") return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const seen = localStorage.getItem(SEEN_KEY);
    if (seen === data.id) return;
    localStorage.setItem(SEEN_KEY, data.id);
    if (!seen) return; // do not fire for history on first run
    const body =
      data.category === "Revision Delivered"
        ? "Your revision is delivered. Check it out!"
        : "Your task is delivered. Check it out!";
    try {
      new Notification("Submit Tasks", { body, icon: "/favicon.ico" });
    } catch {
      /* notification not available */
    }
  }, [data]);
}

export async function requestPhoneNotifications() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    throw new Error("Notifications are not supported on this device");
  }
  const result = await Notification.requestPermission();
  if (result !== "granted") throw new Error("Notifications were not allowed");
  return true;
}
