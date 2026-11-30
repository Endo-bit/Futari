import { useState } from "react";
import { View, Text, Pressable, Modal, StyleSheet } from "react-native";
import { Flame } from "lucide-react-native";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { useAdultMode } from "../../lib/play/adult";

/* The 18+ switch. Turning it on asks once, every time, whether you are 18 or
   older; turning it off is instant. */
export default function AdultToggle() {
  const { t } = useApp();
  const [adult, setAdult] = useAdultMode();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => (adult ? setAdult(false) : setAsking(true))}
        style={[styles.row, adult && styles.rowOn]}
        accessibilityRole="switch"
        accessibilityState={{ checked: adult }}
      >
        <Flame size={18} color={adult ? "#fff" : C.pinkText} />
        <Text style={[styles.label, adult && { color: "#fff" }]}>{t.adultTitle}</Text>
        <Text style={[styles.state, adult && { color: "#fff" }]}>{adult ? t.adultOn : t.adultOff}</Text>
      </Pressable>
      <Modal visible={asking} transparent animationType="fade" onRequestClose={() => setAsking(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>{t.adultTitle}</Text>
            <Text style={styles.body}>{t.adultBody}</Text>
            <Pressable
              onPress={() => {
                setAdult(true);
                setAsking(false);
              }}
              style={styles.yes}
              accessibilityRole="button"
            >
              <Text style={styles.yesLabel}>{t.adultYes}</Text>
            </Pressable>
            <Pressable onPress={() => setAsking(false)} style={styles.no} accessibilityRole="button">
              <Text style={styles.noLabel}>{t.adultNo}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderRadius: 16, borderWidth: 1.5, borderColor: C.cardBorder, paddingVertical: 12, paddingHorizontal: 14 },
  rowOn: { backgroundColor: C.pinkText, borderColor: C.pinkText },
  label: { flex: 1, fontFamily: fonts.bodyExtraBold, fontSize: 15.5, color: C.ink },
  state: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.inkSoft },
  backdrop: { flex: 1, backgroundColor: "rgba(40,30,20,0.45)", justifyContent: "center", padding: 26 },
  sheet: { backgroundColor: C.paper, borderRadius: 24, padding: 22, gap: 12 },
  title: { fontFamily: fonts.scriptBold, fontSize: 30, lineHeight: 40, color: C.ink },
  body: { fontFamily: fonts.bodyRegular, fontSize: 16, lineHeight: 24, color: C.ink },
  yes: { backgroundColor: C.pinkText, borderRadius: 999, paddingVertical: 14, alignItems: "center", marginTop: 6 },
  yesLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 16, color: "#fff" },
  no: { paddingVertical: 10, alignItems: "center" },
  noLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.inkSoft },
});
