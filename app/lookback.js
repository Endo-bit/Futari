import { useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, Redirect } from "expo-router";
import { ChevronLeft, ChevronRight, Lock, Search, FileText, Sparkles, Smile, Meh, Moon, Heart } from "lucide-react-native";
import PaperBg from "../components/PaperBg";
import KeyboardScrollView from "../components/KeyboardScrollView";
import { C, fonts, cardShadow } from "../lib/theme";
import { useApp, fromIso } from "../lib/appState";
import { useAuth } from "../lib/auth";
import { pageTitle, yearMonthLabel } from "../lib/format";
import { track } from "../lib/analytics";
import { EV } from "../lib/events";
import { photoThemeFor } from "../lib/text115";
import { bookHtml, hasText, monthKey, monthSummary, monthsWithPages, onThisDay, searchDays, shiftMonth } from "../lib/lookback";

/* Looking back (build 65+): "on this day" is for everyone; the month's
   summary, search and "our book" (a PDF of every page) are Premium. */

const MOOD_ICONS = { smile: Smile, meh: Meh, zzz: Moon, love: Heart };

function loadPrint() {
  try {
    return require("expo-print");
  } catch {
    return null;
  }
}
function loadSharing() {
  try {
    return require("expo-sharing");
  } catch {
    return null;
  }
}

/** Days whose photos go in the book, newest first. Beyond this the book prints without photos for the oldest days. */
const MAX_BOOK_PHOTO_DAYS = 400;

export default function LookBack() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSignedIn, isLoaded } = useAuth();
  const { t, lang, api, me, mode, spaceId, entries, todayIso, partnerName, entitled, isDemo, showToast } = useApp();
  const pair = mode === "pair" && !!me?.pairSpaceId && !isDemo;
  const locked = !entitled && !isDemo;

  const [pairDays, setPairDays] = useState(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    track(EV.LOOKBACK_OPENED, { mode });
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!pair) return undefined;
    let live = true;
    setLoadError(false);
    api
      .listPairDays(me.pairSpaceId)
      .then((res) => {
        if (live) setPairDays(Array.isArray(res?.days) ? res.days : []);
      })
      .catch(() => {
        if (live) setLoadError(true);
      });
    return () => {
      live = false;
    };
  }, [pair, me?.pairSpaceId]); // eslint-disable-line

  const days = useMemo(() => {
    if (pair) return pairDays || [];
    return Object.entries(entries || {})
      .filter(([, page]) => hasText(page))
      .map(([dateIso, page]) => ({ dateIso, mine: page, partner: null }));
  }, [pair, pairDays, entries]);
  const loading = pair && pairDays === null && !loadError;

  const memories = useMemo(() => onThisDay(days, todayIso), [days, todayIso]);
  const [month, setMonth] = useState(monthKey(todayIso));
  const summary = useMemo(() => monthSummary(days, month), [days, month]);
  const anyMonths = useMemo(() => monthsWithPages(days), [days]);
  const [query, setQuery] = useState("");
  const results = useMemo(() => (locked ? [] : searchDays(days, query)), [days, query, locked]);
  const [printing, setPrinting] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(null);

  const dateText = (iso) => pageTitle(fromIso(iso), t, lang);
  const [my, mm] = month.split("-").map(Number);

  const goPaywall = (source) => {
    track(EV.PAYWALL_VIEWED, { source });
    router.push("/paywall");
  };

  const makeBook = async () => {
    if (locked) return goPaywall("lookback_book");
    const Print = loadPrint();
    if (!Print) return showToast(t.pxBookFailed, "info");
    setPrinting(true);
    try {
      const photos = await gatherPhotos();
      const html = bookHtml(
        days,
        {
          title: t.pxBookTitle,
          subtitle: pair ? t.pxBookSubtitlePair.replace("{n}", partnerName) : t.pxBookSubtitleSolo,
          me: t.you,
          partner: partnerName,
          prompt: t.littlePrompt,
          happy: t.tagHappy,
          mind: t.tagMind,
          next: t.tagNext,
          photoTheme: t.bkPhotoTheme,
          days: t.bkDays,
          end: t.bkEnd,
          lang,
        },
        dateText,
        { photos, themeFor: (iso) => photoThemeFor(t, iso) }
      );
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        const Sharing = loadSharing();
        if (Sharing && (await Sharing.isAvailableAsync())) {
          await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: t.pxBookTitle });
        } else {
          await Print.printAsync({ uri });
        }
      }
      track(EV.BOOK_EXPORTED, { pages: days.length, mode });
    } catch {
      showToast(t.pxBookFailed, "info");
    } finally {
      setPrinting(false);
      setPhotoProgress(null);
    }
  };

  /* The book's photos, fetched a day at a time through the same call the
     diary page uses (the server only hands the partner's photo over once that
     page is open). Four at a time; the newest MAX_BOOK_PHOTO_DAYS days only,
     so a very long diary still prints. A day that fails is printed without
     its photo rather than stopping the book. */
  const gatherPhotos = async () => {
    const sid = pair ? me.pairSpaceId : spaceId;
    if (isDemo || !sid) return {};
    const want = days
      .filter((d) => hasText(d.mine) || hasText(d.partner))
      .map((d) => d.dateIso)
      .sort()
      .slice(-MAX_BOOK_PHOTO_DAYS);
    const out = {};
    let done = 0;
    setPhotoProgress({ i: 0, n: want.length });
    const queue = [...want];
    const worker = async () => {
      for (let iso = queue.shift(); iso; iso = queue.shift()) {
        try {
          const res = await api.getPhotos(sid, iso);
          const mine = res?.mine?.data || null;
          const partner = res?.partner?.data || null;
          if (mine || partner) out[iso] = { mine, partner };
        } catch {}
        done += 1;
        setPhotoProgress({ i: done, n: want.length });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out;
  };

  if (!isLoaded) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  if (!isSignedIn) return <Redirect href="/" />;

  const LockCard = ({ source }) => (
    <Pressable onPress={() => goPaywall(source)} style={styles.lockCard} accessibilityRole="button">
      <Lock size={16} color={C.pinkText} />
      <Text style={styles.lockText}>{t.pxLookbackLocked}</Text>
    </Pressable>
  );

  return (
    <PaperBg>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} style={{ padding: 4, marginLeft: -8 }} accessibilityRole="button" accessibilityLabel={t.plBack}>
          <ChevronLeft size={22} color={C.inkSoft} />
        </Pressable>
        <Text style={styles.title}>{t.pxLookbackTitle}</Text>
      </View>

      <KeyboardScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 16 }}>
        {loading ? (
          <ActivityIndicator color={C.pinkText} style={{ marginTop: 40 }} />
        ) : loadError ? (
          <Text style={styles.empty}>{t.plErrNet}</Text>
        ) : (
          <>
            {/* On this day — free for everyone */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t.pxOnThisDay}</Text>
              {memories.length === 0 ? (
                <Text style={styles.empty}>{t.pxOnThisDayEmpty}</Text>
              ) : (
                memories.map(({ key, day }) => (
                  <Pressable key={key} onPress={() => router.push(`/entry/${day.dateIso}`)} style={styles.memory} accessibilityRole="button">
                    <Text style={styles.memoryWhen}>{`${t[key]} · ${dateText(day.dateIso)}`}</Text>
                    {!!(day.mine?.prompt || day.partner?.prompt) && <Text style={styles.memoryPrompt}>{day.mine?.prompt || day.partner?.prompt}</Text>}
                    {hasText(day.mine) && <Text style={styles.memoryText} numberOfLines={3}>{`${t.you}: ${day.mine.promptAnswer || day.mine.happy || day.mine.next || day.mine.mind}`}</Text>}
                    {hasText(day.partner) && <Text style={styles.memoryText} numberOfLines={3}>{`${partnerName}: ${day.partner.promptAnswer || day.partner.happy || day.partner.next || day.partner.mind}`}</Text>}
                  </Pressable>
                ))
              )}
            </View>

            {/* The month in review */}
            <View style={styles.card}>
              <View style={styles.monthNav}>
                <Pressable onPress={() => setMonth((k) => shiftMonth(k, -1))} hitSlop={10} accessibilityRole="button">
                  <ChevronLeft size={19} color={C.inkSoft} />
                </Pressable>
                <Text style={styles.cardTitle}>{`${t.pxMonthTitle} · ${yearMonthLabel(my, mm - 1, t, lang)}`}</Text>
                <Pressable onPress={() => setMonth((k) => shiftMonth(k, 1))} disabled={month >= monthKey(todayIso)} hitSlop={10} accessibilityRole="button">
                  <ChevronRight size={19} color={month >= monthKey(todayIso) ? "#D9CFBF" : C.inkSoft} />
                </Pressable>
              </View>
              {locked ? (
                <LockCard source="lookback_month" />
              ) : summary.mine + summary.partner === 0 ? (
                <Text style={styles.empty}>{anyMonths.length ? t.pxMonthEmpty : t.pxOnThisDayEmpty}</Text>
              ) : (
                <View style={{ gap: 10 }}>
                  <View style={styles.statsRow}>
                    <Stat n={summary.mine} label={t.pxStatMine} />
                    {pair && <Stat n={summary.partner} label={t.pxStatPartner.replace("{n}", partnerName)} />}
                    {pair && <Stat n={summary.both} label={t.pxStatBoth} />}
                  </View>
                  <View style={styles.moodRow}>
                    {Object.entries(summary.moods).map(([id, n]) => {
                      const Icon = MOOD_ICONS[id];
                      return (
                        <View key={id} style={styles.moodItem}>
                          <Icon size={18} color={C.pinkText} fill={id === "love" ? C.pinkText : "none"} />
                          <Text style={styles.moodN}>{n}</Text>
                        </View>
                      );
                    })}
                  </View>
                  {[...summary.myLines.map((l) => ({ ...l, who: t.you })), ...summary.partnerLines.map((l) => ({ ...l, who: partnerName }))].map((l, i) => (
                    <Pressable key={i} onPress={() => router.push(`/entry/${l.dateIso}`)} style={styles.line} accessibilityRole="button">
                      <Text style={styles.lineWho}>{`${l.who} · ${dateText(l.dateIso)}`}</Text>
                      <Text style={styles.lineText} numberOfLines={2}>{l.text}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            {/* Search */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t.pxSearchTitle}</Text>
              {locked ? (
                <LockCard source="lookback_search" />
              ) : (
                <>
                  <View style={styles.searchBox}>
                    <Search size={16} color={C.inkSoft} />
                    <TextInput
                      value={query}
                      onChangeText={setQuery}
                      placeholder={t.pxSearchPh}
                      placeholderTextColor="#B3A794"
                      style={styles.searchInput}
                      autoCorrect={false}
                      returnKeyType="search"
                    />
                  </View>
                  {!!query.trim() && results.length === 0 && <Text style={styles.empty}>{t.pxSearchNone}</Text>}
                  {results.map((r) => (
                    <Pressable key={r.dateIso} onPress={() => router.push(`/entry/${r.dateIso}`)} style={styles.line} accessibilityRole="button">
                      <Text style={styles.lineWho}>{`${r.who === "mine" ? t.you : partnerName} · ${dateText(r.dateIso)}`}</Text>
                      <Text style={styles.lineText} numberOfLines={2}>{r.snippet}</Text>
                    </Pressable>
                  ))}
                </>
              )}
            </View>

            {/* Our book */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t.pxBookTitle}</Text>
              <Text style={styles.empty}>{t.pxBookBody}</Text>
              <Pressable onPress={makeBook} disabled={printing || days.length === 0} style={[styles.bookBtn, (printing || days.length === 0) && { opacity: 0.5 }]} accessibilityRole="button">
                {printing ? <ActivityIndicator color="#fff" /> : locked ? <Lock size={16} color="#fff" /> : <FileText size={16} color="#fff" />}
                <Text style={styles.bookBtnLabel}>{t.pxBookCta}</Text>
              </Pressable>
              {!!photoProgress && photoProgress.n > 0 && (
                <Text style={styles.progress}>{t.bkPhotosLoading.replace("{i}", String(photoProgress.i)).replace("{n}", String(photoProgress.n))}</Text>
              )}
            </View>

            {locked && (
              <Pressable onPress={() => goPaywall("lookback_footer")} style={styles.premiumBtn} accessibilityRole="button">
                <Sparkles size={16} color={C.pinkText} />
                <Text style={styles.premiumBtnLabel}>{t.pxLookbackCta}</Text>
              </Pressable>
            )}
          </>
        )}
      </KeyboardScrollView>
    </PaperBg>
  );
}

function Stat({ n, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statN}>{n}</Text>
      <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingBottom: 8, gap: 6 },
  title: { fontFamily: fonts.scriptSemiBold, fontSize: 30, lineHeight: 44, color: C.ink, flex: 1 },
  card: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.cardBorder, padding: 16, gap: 10, ...cardShadow },
  cardTitle: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.ink, flexShrink: 1, textAlign: "center" },
  empty: { fontFamily: fonts.bodyRegular, fontSize: 13.5, lineHeight: 20, color: C.inkSoft },
  memory: { backgroundColor: "#fff", borderRadius: 14, padding: 12, gap: 4, borderWidth: 1, borderColor: C.cardBorder },
  memoryWhen: { fontFamily: fonts.bodyExtraBold, fontSize: 12, letterSpacing: 0.6, color: C.pinkText },
  memoryPrompt: { fontFamily: fonts.bodyBold, fontSize: 14, color: C.ink },
  memoryText: { fontFamily: fonts.bodyRegular, fontSize: 14, lineHeight: 20, color: C.ink },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  statsRow: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, backgroundColor: "#fff", borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, alignItems: "center", borderWidth: 1, borderColor: C.cardBorder },
  statN: { fontFamily: fonts.bodyExtraBold, fontSize: 24, color: C.pinkText },
  statLabel: { fontFamily: fonts.bodyBold, fontSize: 11.5, color: C.inkSoft, textAlign: "center" },
  moodRow: { flexDirection: "row", justifyContent: "space-around" },
  moodItem: { alignItems: "center", gap: 3 },
  moodN: { fontFamily: fonts.bodyExtraBold, fontSize: 13, color: C.ink },
  line: { backgroundColor: "#fff", borderRadius: 12, padding: 10, borderWidth: 1, borderColor: C.cardBorder, gap: 2 },
  lineWho: { fontFamily: fonts.bodyExtraBold, fontSize: 11.5, color: C.pinkText },
  lineText: { fontFamily: fonts.bodyRegular, fontSize: 14, lineHeight: 20, color: C.ink },
  lockCard: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.pink, borderRadius: 14, padding: 12 },
  lockText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 13.5, lineHeight: 19, color: C.pinkText },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: C.cardBorder, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 10, fontFamily: fonts.bodyRegular, fontSize: 15, color: C.ink },
  bookBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.pinkDeep, borderRadius: 999, paddingVertical: 13 },
  progress: { fontFamily: fonts.bodyBold, fontSize: 12.5, color: C.inkSoft, textAlign: "center", marginTop: 8 },
  bookBtnLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: "#fff" },
  premiumBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999, borderWidth: 1.5, borderColor: C.pinkDeep, paddingVertical: 13, backgroundColor: C.card },
  premiumBtnLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.pinkText },
});
