import { Platform } from "react-native";
import { showPlaneOnWidget } from "./widgets";

/* When a partner's paper plane lands, the server sends a push that also wakes
   the app in the background (content-available). This task puts the plane on
   the Home Screen widget right away, without the app being opened.

   It must be defined at module scope, early: iOS may start the JS bundle in the
   background just to run it. Everything is guarded — a failure here must never
   stop the app from starting. */

export const PLANE_TASK = "futari-plane-landed";

/** The push's data, whichever shape this platform / SDK version hands over. */
export function pushData(payload) {
  const candidates = [];
  const d = payload?.data;
  if (d && typeof d === "object") {
    if (typeof d.dataString === "string") {
      try {
        candidates.push(JSON.parse(d.dataString));
      } catch {}
    }
    if (typeof d.body === "string") {
      try {
        candidates.push(JSON.parse(d.body));
      } catch {}
    } else if (d.body && typeof d.body === "object") candidates.push(d.body);
    candidates.push(d);
  }
  if (payload?.body && typeof payload.body === "object") candidates.push(payload.body);
  candidates.push(payload?.notification?.request?.content?.data);
  candidates.push(payload?.notification?.data);
  return candidates.find((c) => c && typeof c === "object" && c.kind) || null;
}

if (Platform.OS === "ios") {
  try {
    const TaskManager = require("expo-task-manager");
    const Notifications = require("expo-notifications");
    if (!TaskManager.isTaskDefined(PLANE_TASK)) {
      TaskManager.defineTask(PLANE_TASK, async ({ data, error }) => {
        if (error) return Notifications.BackgroundNotificationTaskResult?.Failed ?? 2;
        try {
          const push = pushData(data);
          if (push?.kind === "plane") {
            const ok = await showPlaneOnWidget(typeof push.fromName === "string" ? push.fromName : "");
            return ok ? Notifications.BackgroundNotificationTaskResult?.NewData ?? 0 : Notifications.BackgroundNotificationTaskResult?.NoData ?? 1;
          }
        } catch {}
        return Notifications.BackgroundNotificationTaskResult?.NoData ?? 1;
      });
    }
    Notifications.registerTaskAsync(PLANE_TASK).catch(() => {});
  } catch {}
}
