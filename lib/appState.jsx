import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth, useUser } from "./auth";
import { T, LANGS, detectLang } from "./i18n";
import { isoOf, fromIso } from "./format";
import { useApi } from "./api";
import { useEntitlement } from "./entitlement";
import { useDemoPair } from "./demoPair";
import { signalTutorial } from "./tutorialBus";
import { armReminders, syncNotificationsToServer } from "./reminder";
import { cancelInviteNudge, setAppBadge } from "./pushNotifications";
import { takeOnboardingAnswer, markWrittenDay } from "./onboarding";
import { armFunNotifications } from "./funNotifications";
import { identify, setSuperProperties, track, resetAnalytics } from "./analytics";
import { EV } from "./events";
import {
  DEFAULT_WIDGET_MODE,
  getWidgetMode,
  getWidgetSpecialDayId,
  setWidgetMode,
  setWidgetSpecialDayId,
  syncWidget,
} from "./widgets";
import { getWidgetPortrait, saveWidgetPortrait } from "./portraitWidget";

const EMPTY = { happy: "", mind: "", mindTag: "us", next: "", mood: null, promptAnswer: "", quizChoice: null, prompt: "", quizQuestion: "" };

/* Defined in ./format so date helpers have one home and modules that need them
   (dailyContent, widgets) don't have to import from this provider. Re-exported here
   because most screens already reach for them alongside `useApp`. */
export { isoOf, fromIso };

const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const api = useApi();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { isPremium } = useEntitlement();

  const [lang, setLangState] = useState("en");
  useEffect(() => {
    AsyncStorage.getItem("futari_lang").then((saved) => {
      setLangState(saved && LANGS.includes(saved) ? saved : detectLang());
    });
  }, []);
  const baseT = T[lang];
  const setLang = useCallback(
    (l) => {
      setLangState(l);
      AsyncStorage.setItem("futari_lang", l).catch(() => {});
      api.saveUserLang(l).catch(() => {});
    },
    [api]
  );

  /* Not a one-time useMemo: the app is often left open (foregrounded, tab not
     closed) across midnight, and a stale `today` silently kept yesterday's page
     as "today's page". Re-check on foreground for an instant correction after
     backgrounding, and poll while foregrounded to catch the rollover even if the
     app is never backgrounded at all. */
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refreshIfDayChanged = () => {
      setToday((prev) => (isoOf(prev) === isoOf(new Date()) ? prev : new Date()));
    };
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshIfDayChanged();
    });
    const interval = setInterval(refreshIfDayChanged, 60000);
    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, []);
  const todayIso = isoOf(today);

  const [me, setMe] = useState(null);
  const [mode, setModeState] = useState("personal");

  /* A themed prompt pack (Premium, build 65+) replaces the shared diary's
     daily prompts for both partners: the server only reports it while the pair
     is on Premium or the trial, so both phones always agree. */
  const promptPack = me?.pairId ? me?.promptPack || null : null;
  const t = useMemo(() => {
    const list = promptPack ? baseT.packLists?.[promptPack] : null;
    return list && list.length ? { ...baseT, prompts: list } : baseT;
  }, [baseT, promptPack]);
  const refreshMe = useCallback(async () => {
    const data = await api.getMe();
    setMe(data);
    if (!data.pairId) setModeState("personal");
    return data;
  }, [api]);
  useEffect(() => {
    if (!isSignedIn) {
      // A shared phone must not attribute the next person's session to the last.
      resetAnalytics();
      return;
    }
    track(EV.SIGNIN_COMPLETED);
    refreshMe().then((data) => {
      if (data.pairId) setModeState("pair");
    });
  }, [isSignedIn]); // eslint-disable-line

  /* Who this is, and the handful of properties every funnel wants to break down
     by. Sent on each change of `me` so "paired" and "entitled" stay true as they
     change rather than describing the user as they were at first launch. */
  useEffect(() => {
    if (!me?.userId) return;
    const props = {
      paired: !!me.pairId,
      premium: !!me.premiumActive,
      plan: me.plan || null,
      trial_active: !!me.trialActive,
      trial_available: !!me.trialAvailable,
      lang,
    };
    identify(me.userId, props);
    setSuperProperties(props);
  }, [me?.userId, me?.pairId, me?.premiumActive, me?.plan, me?.trialActive, me?.trialAvailable, lang]); // eslint-disable-line

  /* Once per account per launch: tell the server this device's time zone and
     reminder state, and hand it a push token if notifications are allowed —
     onboarding asks before there is an account, so this is the first moment
     either can be sent. */
  useEffect(() => {
    if (!me?.userId) return;
    syncNotificationsToServer({ api }).catch(() => {});
  }, [me?.userId]); // eslint-disable-line

  /* Anniversaries, the month's bingo card, the trial's last day and the
     come-back nudge — re-armed whenever what they depend on changes. */
  useEffect(() => {
    if (!me?.userId) return;
    armFunNotifications({ t, startDate: me.startDate || null, trialEndsAt: me.trialEndsAt || null, trialActive: !!me.trialActive }).catch(() => {});
  }, [me?.userId, me?.startDate, me?.trialEndsAt, me?.trialActive, lang]); // eslint-disable-line

  /* Pairing done: the "did your partner get the link?" nudge has no point. */
  useEffect(() => {
    if (me?.pairId) cancelInviteNudge().catch(() => {});
  }, [me?.pairId]);

  const setMode = useCallback((m) => setModeState(m), []);
  const spaceId = me ? (mode === "pair" && me.pairSpaceId ? me.pairSpaceId : me.personalSpaceId) : null;
  const partnerName = me?.partner?.firstName || t.partnerFallback;
  const myName = user?.firstName || t.me;
  const describeQuizChoice = useCallback(
    (choice, isMine) => {
      if (!choice) return t.homeNotAnswered;
      if (isMine) return choice === "me" ? myName : partnerName;
      return choice === "me" ? partnerName : myName;
    },
    [t, myName, partnerName]
  );

  const [entries, setEntries] = useState({});
  const [entriesLoaded, setEntriesLoaded] = useState(false);
  useEffect(() => {
    if (!spaceId) return;
    let cancelled = false;
    setEntriesLoaded(false);
    api.listMyEntries(spaceId).then((data) => {
      if (cancelled) return;
      setEntries(data);
      setEntriesLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [spaceId]); // eslint-disable-line

  const getEntry = useCallback((dIso) => entries[dIso] || EMPTY, [entries]);
  const wroteAnyRef = useRef(false);
  const patchEntry = useCallback(
    (dIso, patch) => {
      setEntries((es) => ({ ...es, [dIso]: { ...(es[dIso] || EMPTY), ...patch } }));

      /* The tutorial waits on these rather than on a "next" button, and the
         funnel is built out of them. Only a field that now has something in it
         counts — blurring an empty box is not writing. */
      for (const field of Object.keys(patch)) {
        if (!patch[field]) continue;
        signalTutorial(`wrote:${field}`);
        track(EV.ENTRY_SAVED, { field, mode });
        if (!wroteAnyRef.current) {
          wroteAnyRef.current = true;
          track(EV.FIRST_ENTRY_WRITTEN, { field, mode });
        }
      }

      if (!spaceId) return;
      api.saveEntry(spaceId, dIso, patch).then(() => {
        if (mode === "pair" && dIso === todayIso) refreshPairToday();
      });
    },
    [spaceId, mode, todayIso] // eslint-disable-line
  );

  const [pairToday, setPairToday] = useState(null);
  const refreshPairToday = useCallback(async () => {
    if (!me?.pairSpaceId) {
      setPairToday(null);
      return;
    }
    setPairToday(await api.getPairDay(me.pairSpaceId, todayIso));
  }, [api, me?.pairSpaceId, todayIso]);
  useEffect(() => {
    if (me?.pairSpaceId) refreshPairToday();
  }, [me?.pairSpaceId]); // eslint-disable-line

  const [specialDays, setSpecialDays] = useState([]);
  useEffect(() => {
    if (!spaceId) return;
    let cancelled = false;
    api.listSpecialDays(spaceId).then((data) => {
      if (!cancelled) setSpecialDays(data);
    });
    return () => {
      cancelled = true;
    };
  }, [spaceId]); // eslint-disable-line

  const wroteToday = useCallback(() => {
    const e = getEntry(todayIso);
    return !!(e.happy || e.mind || e.next || e.promptAnswer);
  }, [getEntry, todayIso]);

  const streak = useMemo(() => {
    let n = 0;
    const d = new Date(today);
    if (!wroteToday()) d.setDate(d.getDate() - 1);
    while (true) {
      const e = entries[isoOf(d)];
      if (e && (e.happy || e.mind || e.next || e.promptAnswer)) {
        n++;
        d.setDate(d.getDate() - 1);
      } else break;
    }
    return n;
  }, [entries, today]); // eslint-disable-line

  /* The answer written during onboarding, before there was an account, becomes
     the first line of today's page. Never over an answer already there. */
  useEffect(() => {
    if (!me?.personalSpaceId) return;
    let cancelled = false;
    (async () => {
      const carried = await takeOnboardingAnswer(todayIso);
      if (!carried) return;
      const existing = await api.listMyEntries(me.personalSpaceId).catch(() => ({}));
      if (existing[todayIso]?.promptAnswer) return;
      const patch = { promptAnswer: carried.answer, prompt: carried.prompt };
      await api.saveEntry(me.personalSpaceId, todayIso, patch).catch(() => {});
      track(EV.ONBOARDING_ANSWER_CARRIED);
      if (!cancelled && spaceId === me.personalSpaceId) {
        setEntries((es) => ({ ...es, [todayIso]: { ...(es[todayIso] || EMPTY), ...patch } }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [me?.personalSpaceId]); // eslint-disable-line

  /* The reminder series carries each day's question and skips a day already
     written, so it is re-armed whenever either of those could have changed. */
  const wroteTodayFlag = wroteToday();
  useEffect(() => {
    if (!me?.userId) return;
    armReminders({ t, paired: !!me.pairId, partnerName: me?.partner?.firstName || null, skipToday: wroteTodayFlag }).catch(() => {});
  }, [me?.userId, me?.pairId, me?.partner?.firstName, lang, todayIso, wroteTodayFlag]); // eslint-disable-line

  /* Today's page still blank: a red 1 on the icon. Written: gone. Only once
     this space's pages have loaded, so a slow network doesn't flash it. */
  useEffect(() => {
    if (!me?.userId || !entriesLoaded) return;
    setAppBadge(wroteTodayFlag ? 0 : 1);
    if (wroteTodayFlag) markWrittenDay(todayIso);
  }, [me?.userId, entriesLoaded, wroteTodayFlag, todayIso]); // eslint-disable-line

  /* Home/Lock Screen widget. The chosen mode lives on the device (it's a per-phone
     preference, not per-account), and every input the widget can show is pushed
     across whenever it changes — the widget never talks to the network itself. */
  const [widgetMode, setWidgetModeState] = useState(DEFAULT_WIDGET_MODE);
  const [widgetSpecialDayId, setWidgetSpecialDayIdState] = useState(null);
  useEffect(() => {
    getWidgetMode().then(setWidgetModeState);
    getWidgetSpecialDayId().then(setWidgetSpecialDayIdState);
  }, []);
  const chooseWidgetMode = useCallback((m) => {
    setWidgetModeState(m);
    setWidgetMode(m);
  }, []);
  /* A portrait drawn in the games can be put on the widget (mode "portrait"). */
  const [widgetPortrait, setWidgetPortraitState] = useState(null);
  useEffect(() => {
    getWidgetPortrait().then(setWidgetPortraitState);
  }, []);
  const putPortraitOnWidget = useCallback(
    async (viewRef, label) => {
      const saved = await saveWidgetPortrait(viewRef, label);
      setWidgetPortraitState(saved);
      chooseWidgetMode("portrait");
      return saved;
    },
    [chooseWidgetMode]
  );
  const chooseWidgetSpecialDay = useCallback((id) => {
    setWidgetSpecialDayIdState(id);
    setWidgetSpecialDayId(id);
  }, []);

  /* A plane from the partner that hasn't been unfolded yet shows on the widget
     (build 65+). Checked on launch, on coming back to the foreground, when a
     plane push arrives while the app is open, and after the inbox is opened. */
  const [planeFrom, setPlaneFrom] = useState(null);
  const refreshPlanes = useCallback(async () => {
    if (!me?.pairId) {
      setPlaneFrom(null);
      return;
    }
    try {
      const list = await api.planeInbox();
      setPlaneFrom(Array.isArray(list) && list.length ? list[0]?.fromName || partnerName || "\u2661" : null);
    } catch {}
  }, [me?.pairId, api, partnerName]);
  const refreshPlanesRef = useRef(refreshPlanes);
  refreshPlanesRef.current = refreshPlanes;
  useEffect(() => {
    refreshPlanes();
  }, [me?.pairId]); // eslint-disable-line
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshPlanesRef.current();
    });
    let notifSub = null;
    try {
      const Notifications = require("expo-notifications");
      notifSub = Notifications.addNotificationReceivedListener((n) => {
        const data = n?.request?.content?.data;
        if (data && data.kind === "plane") refreshPlanesRef.current();
      });
    } catch {}
    return () => {
      sub.remove();
      try {
        notifSub?.remove?.();
      } catch {}
    };
  }, []);

  useEffect(() => {
    syncWidget({
      mode: widgetMode,
      lang,
      planeFrom,
      specialDayId: widgetSpecialDayId,
      t,
      todayIso,
      entry: entries[todayIso] || null,
      entries,
      pairToday,
      me,
      appMode: mode,
      specialDays,
      partnerName,
      portrait: widgetPortrait,
    });
  }, [widgetMode, widgetSpecialDayId, t, lang, planeFrom, todayIso, entries, pairToday, me, mode, specialDays, partnerName, widgetPortrait]);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = useCallback((msg, icon = "check") => {
    setToast({ msg, icon });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* The tour itself lives in ./tutorial, one provider below this one — it needs
     everything here to drive the real screens. Settings still asks for a replay
     through `useApp`, so the request goes out over the bus rather than dragging
     the tutorial's React tree up into this file. */
  const openTutorial = useCallback(() => signalTutorial("tutorial:open"), []);

  /* The demo partner. Held here because AppStateProvider is the only thing that
     can put it in front of the screens: while it's running, the values below are
     swapped for a pair that isn't real. */
  const demo = useDemoPair({ t, todayIso });

  /* Entitlement = a live subscription OR an unexpired free trial. The trial half
     is server state (users/<uid>.trialStartedAt), so it survives signing out,
     reinstalling and switching devices in a way RevenueCat's local cache does not. */
  const trialActive = !!me?.trialActive;
  const trialAvailable = !!me?.trialAvailable;
  const trialDaysLeft = me?.trialDaysLeft ?? 0;
  const trialDayIndex = me?.trialDayIndex ?? 0;
  const trialEndsAt = me?.trialEndsAt ?? null;
  // me.premiumActive is what RevenueCat's webhook last told the server. Trust
  // either source: the device may know about a purchase before the webhook lands,
  // and the server still knows after a sign-out clears the local cache.
  const entitled = isPremium || !!me?.premiumActive || trialActive || me?.plan === "trial";
  // Anyone may pair: before a first-ever trial it starts one, and after it the
  // pair simply lands on the free plan (the server allows this from 1.0.6).
  const canPair = true;

  /* The pair's plan, from the server: "premium" (either partner pays), "trial"
     or "free" — on the free plan both keep writing and may open one page a week.
     A purchase this device just made counts before the webhook reaches the server. */
  const plan = !me?.pairId ? null : isPremium ? "premium" : me?.plan || null;
  const freeRevealsLeft = plan === "free" ? me?.freeRevealsLeft ?? 0 : null;
  const waitingPages = plan === "free" ? me?.waitingPages || 0 : 0;

  /* Releasing a lapsed pairing is the SERVER's job (the RevenueCat webhook, plus
     the daily cron that also enforces trial expiry). It used to be done here, and
     that was wrong: signing out clears the local RevenueCat cache, so isPremium
     briefly reads false while `me` still holds a pairing — and the app would
     unpair a perfectly valid subscriber on their way out. The client now only
     reflects what the server decided. */

  const base = {
    api,
    lang, setLang, t,
    today, todayIso,
    me, setMe, refreshMe, promptPack,
    mode, setMode, spaceId, partnerName, myName, describeQuizChoice,
    entries, setEntries, getEntry, patchEntry,
    pairToday, setPairToday, refreshPairToday,
    specialDays, setSpecialDays,
    wroteToday, streak,
    isPremium, entitled, canPair,
    plan, freeRevealsLeft, waitingPages,
    trialActive, trialAvailable, trialDaysLeft, trialDayIndex, trialEndsAt,
    widgetMode, chooseWidgetMode, widgetSpecialDayId, chooseWidgetSpecialDay,
    widgetPortrait, putPortraitOnWidget, refreshPlanes,
    toast, showToast,
    openTutorial, demo,
    isDemo: false,
  };

  // While the demo runs, the screens are handed a pair that doesn't exist. They
  // never find out: same keys, same shapes, no branching anywhere downstream.
  const value = demo.active ? { ...base, ...demo.buildOverrides(base) } : base;

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useApp must be used within AppStateProvider");
  return ctx;
}
