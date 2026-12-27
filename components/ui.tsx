import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AccessibilityInfo, Appearance, Platform, Pressable, StyleSheet, Text, TextInput, View, useColorScheme, type StyleProp, type TextStyle, type ViewStyle, type TextInputProps } from "react-native";
import { ArrowDownLeft, Car, Clapperboard, Coffee, Ellipsis, HeartPulse, ShoppingCart, PiggyBank, ReceiptText, RotateCcw, ShoppingBag, Utensils } from "lucide-react-native";
import type { TransactionCategory } from "../types";

const light = {
  bg: "#f3f5fa", surface: "#ffffff", ink: "#121932", muted: "#58627c", faint: "#626d86",
  border: "#e3e7f1", accent: "#3056ed", soft: "#e8eeff", hero: "#2547de",
  error: "#bc273f", green: "#087453", warning: "#935307", primary: "#3056ed", onPrimary: "#ffffff",
  danger: "#fce9ed", track: "#e8edf8", shade: "rgba(15, 20, 45, 0.52)",
  onHero: "#ffffff", heroMuted: "#e4ecff", heroGreen: "#ffffff", heroError: "#ffdddb",
  bar: "#a3b8ff", heroLine: "#7191fe",
};

const dark: typeof light = {
  bg: "#0b0f1a", surface: "#181e2e", ink: "#f6f8ff", muted: "#b4bed6", faint: "#a0aac3",
  border: "#2c3549", accent: "#9bb5ff", soft: "#24365f", hero: "#2547de",
  error: "#ff8e9c", green: "#66e3b9", warning: "#ffd097", primary: "#3657e8", onPrimary: "#ffffff",
  danger: "#461f2e", track: "#2c3549", shade: "rgba(5, 7, 17, 0.7)",
  onHero: "#ffffff", heroMuted: "#e4ecff", heroGreen: "#ffffff", heroError: "#ffdddb",
  bar: "#516bbd", heroLine: "#7191fe",
};

const lightCategories = {
  Food: { icon: Utensils, bg: "#fff0e0", color: "#9b4d19", bar: "#eea063" },
  Groceries: { icon: ShoppingCart, bg: "#f1f5db", color: "#566622", bar: "#9bb65a" },
  Health: { icon: HeartPulse, bg: "#fce6f2", color: "#99366e", bar: "#d877af" },
  Shopping: { icon: ShoppingBag, bg: "#e5eef8", color: "#315c8c", bar: "#739fd1" },
  Transport: { icon: Car, bg: "#e1f2f5", color: "#256675", bar: "#6cb9c8" },
  Entertainment: { icon: Clapperboard, bg: "#efe8ff", color: "#6347bf", bar: "#a789ff" },
  Other: { icon: Ellipsis, bg: "#ebedf3", color: "#53596d", bar: "#9da2b4" },
  Bills: { icon: ReceiptText, bg: "#fde9e9", color: "#9c3e4a", bar: "#ed8b90" },
  Savings: { icon: PiggyBank, bg: "#ddf4ea", color: "#28644f", bar: "#6dbfa0" },
  Income: { icon: ArrowDownLeft, bg: "#e4f4e7", color: "#28644f", bar: "#7cc697" },
};

export const darkCategories: typeof lightCategories = {
  Food: { ...lightCategories.Food, bg: "#402c25", color: "#ffba87" },
  Groceries: { ...lightCategories.Groceries, bg: "#30391f", color: "#c4df86" },
  Health: { ...lightCategories.Health, bg: "#44233e", color: "#f4a6da" },
  Shopping: { ...lightCategories.Shopping, bg: "#213247", color: "#a9caff" },
  Transport: { ...lightCategories.Transport, bg: "#1c3438", color: "#93d8e4" },
  Entertainment: { ...lightCategories.Entertainment, bg: "#352653", color: "#ceb7ff" },
  Other: { ...lightCategories.Other, bg: "#313247", color: "#ced0e7" },
  Bills: { ...lightCategories.Bills, bg: "#432936", color: "#ffabb8" },
  Savings: { ...lightCategories.Savings, bg: "#203c36", color: "#9ae4c9" },
  Income: { ...lightCategories.Income, bg: "#223b31", color: "#a1dfb6" },
};

const makeStyles = (c: typeof light) => StyleSheet.create({
  panel: { backgroundColor: c.surface, borderRadius: 24, borderCurve: "continuous" },
  panelBody: { padding: 16, gap: 12 },
  fieldGroup: { gap: 8 },
  formRow: { minHeight: 56, paddingVertical: 4, gap: 8 },
  row: { flexDirection: "row", alignItems: "center" },
  between: { flexDirection: "row", alignItems: "center", alignContent: "center", justifyContent: "space-between" },
  title: { fontSize: 22, letterSpacing: -0.65, color: c.ink, fontWeight: "700" },
  label: { color: c.ink, fontWeight: "600", fontSize: 16 },
  muted: { color: c.muted, fontSize: 15 },
  eyebrow: { color: c.faint, fontSize: 10, fontWeight: "800", letterSpacing: 1.65 },
  number: { fontVariant: ["tabular-nums"], color: c.ink, fontWeight: "700" },
  field: { minHeight: 48, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, borderRadius: 13, color: c.ink, paddingHorizontal: 13, fontSize: 17, paddingVertical: 12 },
  divider: { height: 1, backgroundColor: c.border },
});

type Scheme = "light" | "dark";
const palettes = {
  light: { c: light, s: makeStyles(light), cat: lightCategories },
  dark: { c: dark, s: makeStyles(dark), cat: darkCategories },
};
const themeKey = "expense_macros_appearance";
const Theme = createContext({
  ...palettes.light,
  scheme: "light" as Scheme,
  preference: undefined as Scheme | undefined,
  choose: (_next?: Scheme) => {},
  reduceMotion: true,
  reduceTransparency: true,
});

export const useTheme = () => useContext(Theme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<Scheme>();
  const changed = useRef(false);
  const scheme = preference ?? (system === "dark" ? "dark" : "light");

  useEffect(() => {
    AsyncStorage.getItem(themeKey).then(value => {
      if (!changed.current && (value === "light" || value === "dark")) setPreference(value);
    }).catch(() => {});
  }, []);

  const [reduceMotion, setMotion] = useState(true);
  const [reduceTransparency, setTransparency] = useState(true);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setMotion);
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setMotion);
    const opacity = Platform.OS === "ios"
      ? AccessibilityInfo.addEventListener("reduceTransparencyChanged", setTransparency) : undefined;
    if (opacity) AccessibilityInfo.isReduceTransparencyEnabled().then(setTransparency);
    return () => { motion.remove(); opacity?.remove(); };
  }, []);
  useEffect(() => {
    Appearance.setColorScheme(preference ?? "auto");
  }, [preference]);
  function choose(next?: Scheme) {
    changed.current = true;
    setPreference(next);
    const write = next ? AsyncStorage.setItem(themeKey, next) : AsyncStorage.removeItem(themeKey);
    write.catch(() => {});
  }
  return <Theme.Provider value={{ ...palettes[scheme], scheme, preference, choose, reduceMotion, reduceTransparency }}>
    {children}
  </Theme.Provider>;
}

export function Txt({ children, style, lines }: { children: ReactNode; style?: StyleProp<TextStyle>; lines?: number }) {
  const { c } = useTheme();
  return <Text numberOfLines={lines} style={[{ color: c.ink }, style]}>{children}</Text>;
}

export function Action({ children, onPress, tone = "primary", disabled, label, style }: {
  children: ReactNode; onPress: () => void; tone?: "primary" | "soft" | "plain" | "danger";
  disabled?: boolean; label?: string; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = { primary: c.primary, soft: c.soft, plain: c.surface, danger: c.danger }[tone];
  const fg = { primary: c.onPrimary, soft: c.accent, plain: c.ink, danger: c.error }[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [{ minHeight: 48, paddingVertical: 9, alignItems: "center", justifyContent: "center", borderRadius: 26,
      flexDirection: "row", gap: 7, paddingHorizontal: 14, backgroundColor: bg, opacity: disabled ? 0.48 : pressed ? 0.76 : 1 }, style]}>
    {typeof children === "string" ? <Txt style={{ color: fg, fontSize: 16, fontWeight: "600", flexShrink: 1, textAlign: "center" }}>{children}</Txt> : children}
  </Pressable>;
}

export function IconButton({ label, children, onPress, disabled, style }: {
  label: string; children: ReactNode; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    accessibilityState={{ disabled: !!disabled }}
    style={({ pressed }) => [{ minHeight: 44, minWidth: 44, borderRadius: 30, alignItems: "center",
      justifyContent: "center", opacity: disabled ? 0.32 : pressed ? 0.55 : 1 }, style]}>{children}</Pressable>;
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const { c, s, scheme } = useTheme();
  return <View style={s.fieldGroup}>
    <Txt style={s.label}>{label}</Txt>
    <TextInput allowFontScaling accessibilityLabel={label} keyboardAppearance={scheme} placeholderTextColor={c.faint} style={[s.field, style]} {...props} />
  </View>;
}

export function Badge({ category, size = 42, refund, note }: {
  category: TransactionCategory; size?: number; refund?: boolean; note?: string;
}) {
  const { cat } = useTheme();
  const item = cat[refund ? "Income" : category] ?? cat.Other;
  const Icon = refund ? RotateCcw : category === "Food" && /coffee|latte|café|starbucks/i.test(note || "") ? Coffee : item.icon;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: size / 2, backgroundColor: item.bg }}>
    <Icon size={size * 0.47} color={item.color} strokeWidth={2} />
  </View>;
}
