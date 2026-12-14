import { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, ScrollView, StyleSheet, Platform, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, Redirect } from "expo-router";
import { useAuth } from "../lib/auth";
import { X, Heart, Check, CalendarDays, Download, Users, ImagePlus, CalendarHeart, Sparkles } from "lucide-react-native";
import PaperBg from "../components/PaperBg";
import SaveButton from "../components/SaveButton";
import { C, fonts, cardShadow } from "../lib/theme";
import { useApp } from "../lib/appState";
import { useEntitlement } from "../lib/entitlement";
import { formatPrice, deviceRegion } from "../lib/price";
import { track } from "../lib/analytics";
import { EV } from "../lib/events";

function loadPurchases() {
  if (Platform.OS === "web") return null;
  try {
    return require("react-native-purchases").default;
  } catch {
    return null;
  }
}

function FeatureRow({ icon, label }) {
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIcon}>{icon}</View>
      <Text style={styles.featureLabel}>{label}</Text>
    </View>
  );
}

export default function Paywall() {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useAuth();
  const { t, lang, showToast, trialActive, trialDaysLeft, waitingPages, partnerName, me, refreshMe, refreshPairToday, isPremium } = useApp();
  const { isAvailable, refresh, isLoading: entitlementLoading } = useEntitlement();
  // Already covered by the partner's subscription: nothing to buy here.
  const coveredByPartner = !isPremium && !!me?.premiumActive;

  /* The purchase reaches our server through RevenueCat's webhook, a few
     seconds later. Until it does, the server still calls the pair "free" and
     keeps today's page locked — so wait for it (up to ~12 s), then refresh the
     page state, rather than closing on a screen that still looks unpaid. */
  const waitForServer = async () => {
    for (let i = 0; i < 8; i++) {
      const data = await refreshMe?.().catch(() => null);
      if (data?.premiumActive || data?.plan === "premium") break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    await refreshPairToday?.().catch(() => {});
  };
  const insets = useSafeAreaInsets();
  const Purchases = loadPurchases();

  const [offering, setOffering] = useState(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [error, setError] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState("monthly");

  useEffect(() => {
    if (!Purchases) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    Purchases.getOfferings()
      .then((o) => {
        if (cancelled) return;
        setOffering(o.current);
        if (!o.current?.monthly && o.current?.annual) setSelectedPlan("annual");
        const hasAnyPackage = !!(o.current?.monthly || o.current?.annual || o.current?.availablePackages?.length);
        if (!hasAnyPackage) {
          console.warn("[paywall] no packages in current offering:", JSON.stringify(o));
          setError("No packages found in RevenueCat's current offering.");
        }
        // The currency shown is the App Store *storefront's*, not the device
        // region's — Apple bills in the store account's country. Log both so a
        // "why is this in euros?" report can be told apart from a formatting bug.
        Purchases.getStorefront?.()
          ?.then((sf) => {
            console.log(
              "[paywall] storefront:", sf?.countryCode,
              "device region:", deviceRegion(),
              "currency:", o.current?.monthly?.product?.currencyCode || o.current?.annual?.product?.currencyCode
            );
          })
          ?.catch(() => {});
      })
      .catch((err) => {
        console.error("[paywall] getOfferings failed:", err);
        if (!cancelled) setError(err?.message || true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [Purchases]);

  const monthlyPkg = offering?.monthly || null;
  const annualPkg = offering?.annual || null;
  const hasBothPlans = !!monthlyPkg && !!annualPkg;
  const pkg = (selectedPlan === "annual" ? annualPkg : monthlyPkg) || annualPkg || monthlyPkg || offering?.availablePackages?.[0];

  const handlePurchase = async () => {
    if (!Purchases || !pkg) return;
    setPurchasing(true);
    setError(false);
    track(EV.PURCHASE_STARTED, { plan: selectedPlan, product: pkg?.product?.identifier || null });
    try {
      await Purchases.purchasePackage(pkg);
      await refresh();
      await waitForServer();
      track(EV.PURCHASE_COMPLETED, { plan: selectedPlan, product: pkg?.product?.identifier || null, price: pkg?.product?.price ?? null, currency: pkg?.product?.currencyCode || null });
      router.back();
    } catch (err) {
      if (err?.userCancelled) {
        track(EV.PURCHASE_CANCELLED, { plan: selectedPlan });
      } else {
        console.error("[paywall] purchasePackage failed:", err);
        showToast(err?.message || t.paywallError, "info");
        track(EV.PURCHASE_FAILED, { plan: selectedPlan, reason: err?.message || "unknown" });
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    if (!Purchases) return;
    setPurchasing(true);
    setError(false);
    try {
      const info = await Purchases.restorePurchases();
      await refresh();
      // Nothing to restore: say so and stay, rather than closing as if it worked.
      if (!info?.entitlements?.active?.premium) {
        showToast(t.pxRestoreNone, "info");
        track(EV.RESTORE_COMPLETED, { found: false });
        return;
      }
      await waitForServer();
      track(EV.RESTORE_COMPLETED, { found: true });
      showToast(t.pxRestored, "heart");
      router.back();
    } catch (err) {
      console.error("[paywall] restorePurchases failed:", err);
      showToast(err?.message || t.paywallError, "info");
    } finally {
      setPurchasing(false);
    }
  };

  if (!isLoaded) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  if (!isSignedIn) return <Redirect href="/" />;

  return (
    <PaperBg>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <X size={20} color={C.inkSoft} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.iconCircle}>
          <Heart size={30} color={C.pinkText} fill={C.pinkText} />
        </View>
        <Text style={styles.title}>{t.paywallTitle}</Text>
        <Text style={styles.sub}>
          {trialActive ? t.trialPaywallSub.replace("{n}", String(trialDaysLeft)) : t.paywallSub}
        </Text>

        {/* On the free plan, the pages already waiting are the reason to be here. */}
        {waitingPages > 0 && (
          <Text style={styles.waiting}>
            {(waitingPages === 1 ? t.waitingPagesOne : t.waitingPagesMany)
              .replace("{n}", partnerName)
              .replace("{c}", String(waitingPages))}
          </Text>
        )}

        <View style={styles.features}>
          <FeatureRow icon={<Heart size={16} color={C.pinkText} />} label={t.paywallFeatureEveryDay} />
          <FeatureRow icon={<Users size={16} color={C.pinkText} />} label={t.paywallOneForTwo} />
          <FeatureRow icon={<ImagePlus size={16} color={C.pinkText} />} label={t.pxFeatPhotos} />
          <FeatureRow icon={<CalendarHeart size={16} color={C.pinkText} />} label={t.pxFeatLookback} />
          <FeatureRow icon={<Sparkles size={16} color={C.pinkText} />} label={t.pxFeatMore} />
          <FeatureRow icon={<CalendarDays size={16} color={C.pinkText} />} label={t.paywallFeatureSpecialDays} />
          <FeatureRow icon={<Download size={16} color={C.pinkText} />} label={t.paywallFeatureExport} />
        </View>

        {loading ? (
          <ActivityIndicator color={C.pinkDeep} style={{ marginTop: 20 }} />
        ) : !isAvailable ? (
          <View style={styles.priceCard}>
            <Text style={styles.trialNote}>
              Preview only in this build — real purchases need an EAS development build with a RevenueCat API key.
            </Text>
          </View>
        ) : pkg ? (
          <>
            {hasBothPlans && (
              <View style={styles.planRow}>
                <Pressable
                  onPress={() => { setSelectedPlan("monthly"); track(EV.PLAN_SELECTED, { plan: "monthly" }); }}
                  style={[styles.planBtn, selectedPlan === "monthly" && styles.planBtnSel]}
                >
                  <Text style={[styles.planLabel, { color: selectedPlan === "monthly" ? "#fff" : C.ink }]}>{t.paywallMonthlyLabel}</Text>
                  <Text style={[styles.planPrice, { color: selectedPlan === "monthly" ? "#fff" : C.inkSoft }]}>
                    {formatPrice(monthlyPkg.product, lang)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => { setSelectedPlan("annual"); track(EV.PLAN_SELECTED, { plan: "annual" }); }}
                  style={[styles.planBtn, selectedPlan === "annual" && styles.planBtnSel]}
                >
                  <Text style={[styles.planLabel, { color: selectedPlan === "annual" ? "#fff" : C.ink }]}>{t.paywallYearlyLabel}</Text>
                  <Text style={[styles.planPrice, { color: selectedPlan === "annual" ? "#fff" : C.inkSoft }]}>
                    {formatPrice(annualPkg.product, lang)}
                  </Text>
                </Pressable>
              </View>
            )}
            <View style={styles.priceCard}>
              <Text style={styles.priceLabel}>{formatPrice(pkg.product, lang)}</Text>
              <Text style={styles.trialNote}>{t.paywallTrialNote}</Text>
            </View>
            {coveredByPartner && <Text style={styles.waiting}>{t.pgCovered.replace("{n}", partnerName)}</Text>}
            {isPremium && <Text style={styles.waiting}>{t.pxAlreadyPremium}</Text>}
            {/* Not before RevenueCat knows who is buying — a purchase made in that
                moment would be filed under an anonymous id. */}
            <SaveButton
              onPress={handlePurchase}
              disabled={purchasing || entitlementLoading || coveredByPartner || isPremium}
              label={t.paywallCta}
              icon={<Check size={18} color="#fff" />}
            />
            <Pressable onPress={handleRestore} disabled={purchasing || entitlementLoading} style={{ marginTop: 14 }}>
              <Text style={styles.restore}>{t.paywallRestore}</Text>
            </Pressable>
          </>
        ) : (
          <Text style={styles.unavailable}>
            {error ? t.paywallError : t.paywallLoading}
            {typeof error === "string" ? `\n(${error})` : ""}
          </Text>
        )}

        <Pressable onPress={() => router.back()} style={{ marginTop: 18 }}>
          <Text style={styles.notNow}>{trialActive ? t.trialNoticeKeepFree : t.paywallClose}</Text>
        </Pressable>

        <View style={styles.legalRow}>
          <Pressable onPress={() => Linking.openURL("https://futari-nine.vercel.app/terms")}>
            <Text style={styles.legalLink}>{t.termsOfUse}</Text>
          </Pressable>
          <Text style={styles.legalDivider}>·</Text>
          <Pressable onPress={() => Linking.openURL("https://futari-nine.vercel.app/privacy")}>
            <Text style={styles.legalLink}>{t.privacyPolicy}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </PaperBg>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 18, paddingTop: 18 },
  closeBtn: { padding: 6 },
  body: { alignItems: "center", paddingHorizontal: 28, paddingBottom: 40, paddingTop: 6 },
  iconCircle: { width: 64, height: 64, borderRadius: 999, backgroundColor: C.pink, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  title: { fontFamily: fonts.scriptBold, fontSize: 32, lineHeight: 47, paddingVertical: 3, paddingRight: 9, color: C.ink, marginBottom: 6 },
  sub: { fontFamily: fonts.bodyRegular, fontSize: 15, color: C.inkSoft, textAlign: "center", lineHeight: 21, marginBottom: 22, maxWidth: 300 },
  features: { width: "100%", gap: 12, marginBottom: 22 },
  waiting: { fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.pinkText, textAlign: "center", marginTop: -8, marginBottom: 18 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.cardBorder, ...cardShadow },
  featureIcon: { width: 30, height: 30, borderRadius: 999, backgroundColor: C.pink, alignItems: "center", justifyContent: "center" },
  featureLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.ink, flex: 1 },
  planRow: { flexDirection: "row", gap: 10, width: "100%", marginBottom: 14 },
  planBtn: { flex: 1, borderRadius: 16, paddingVertical: 12, alignItems: "center", backgroundColor: C.card, borderWidth: 1.5, borderColor: C.cardBorder },
  planBtnSel: { backgroundColor: C.pinkDeep, borderColor: C.pinkDeep },
  planLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15 },
  planPrice: { fontFamily: fonts.bodyBold, fontSize: 13.5, marginTop: 2 },
  priceCard: { width: "100%", backgroundColor: C.greenSoft, borderRadius: 18, padding: 16, alignItems: "center", marginBottom: 16 },
  priceLabel: { fontFamily: fonts.scriptBold, fontSize: 30, lineHeight: 44, paddingVertical: 3, paddingRight: 8, color: C.ink },
  trialNote: { fontFamily: fonts.bodyRegular, fontSize: 13.5, color: C.inkSoft, textAlign: "center", marginTop: 4, lineHeight: 18 },
  restore: { fontFamily: fonts.bodyBold, fontSize: 14, color: C.pinkText },
  notNow: { fontFamily: fonts.bodySemiBold, fontSize: 14.5, color: C.inkSoft },
  legalRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  legalLink: { fontFamily: fonts.bodyRegular, fontSize: 12.5, color: C.inkSoft, textDecorationLine: "underline" },
  legalDivider: { fontFamily: fonts.bodyRegular, fontSize: 12.5, color: C.inkSoft },
  unavailable: { fontFamily: fonts.bodyRegular, fontSize: 14.5, color: C.inkSoft, textAlign: "center" },
});
