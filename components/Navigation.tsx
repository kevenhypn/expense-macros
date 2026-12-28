import { useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Tabs } from "react-native-screens";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { House, ReceiptText, Wallet, Plus, X } from "lucide-react-native";
import { IconButton, Txt, useTheme } from "./ui";

const items = [
  { title: "Today", symbol: "house", icon: House },
  { title: "Activity", symbol: "list.bullet.rectangle", icon: ReceiptText },
  { title: "Plan", symbol: "wallet.pass", icon: Wallet },
] as const;
export type Page = typeof items[number]["title"];
const ios = Platform.OS === "ios";

const prominentAdd = ios && Number.parseInt(String(Platform.Version), 10) >= 27;

export function Navigation({ pages, active, select, notice, reset, add }: {
  pages: Record<Page, ReactNode>; active: Page; select: (page: Page) => void;
  notice: ReactNode; reset: string; add: () => void;
}) {
  const { c, s, reduceMotion } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroll = useRef<Partial<Record<Page, ScrollViewInstance | null>>>({});
  const top = (tab: Page) => scroll.current[tab]?.scrollTo({ y: 0, animated: !reduceMotion });
  const [tabProvenance, setTabProvenance] = useState(0);
  const prior = useRef(reset);
  useEffect(() => {
    if (reset !== prior.current) {
      prior.current = reset;
      top(active);
    }
  }, [reset, active]);
  useEffect(() => {
    if (ios || active === "Today") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      Keyboard.dismiss();
      select("Today");
      return true;
    });
    return () => subscription.remove();
  }, [active, select]);

  function focus(page: Page) {
    Keyboard.dismiss();
    if (page === active) top(page);
    else select(page);
  }
  const gutter = width < 365 ? 12 : 16;
  const bottom = ios ? insets.bottom + 66 : 12;
  const actions = notice && <View pointerEvents="box-none" style={{
    position: "absolute", bottom, alignSelf: "center", width: "100%", maxWidth: 640, paddingHorizontal: gutter,
    alignItems: "flex-end", gap: 10,
  }}>
    {notice}
  </View>;
  function page(name: Page) {
    return <ScrollView ref={node => { scroll.current[name] = node; }} style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets keyboardDismissMode={ios ? "interactive" : "on-drag"}
      keyboardShouldPersistTaps="handled" scrollsToTop={active === name}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 12, paddingBottom: notice ? 100 : 38 }}>
      {/* Re-measure native text after an in-place Dynamic Type change. */}
      <View key={fontScale} style={{ width: "100%", maxWidth: 640, alignSelf: "center", gap: 16, paddingHorizontal: gutter }}>
        {pages[name]}
      </View>
    </ScrollView>;
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={ios ? ["top", "left", "right"] : undefined}>
    {ios ? <>
      <Tabs.Host
        ios={{ tabBarTintColor: c.accent, prominentScreenKey: prominentAdd ? "Add" : undefined }}
        onTabSelectionPrevented={({ nativeEvent }) => {
          if (nativeEvent.preventedScreenKey === "Add") add();
        }}
        navStateRequest={{ selectedScreenKey: active, baseProvenance: tabProvenance }}
        onTabSelected={({ nativeEvent }) => {
          setTabProvenance(nativeEvent.provenance);
          if (nativeEvent.selectedScreenKey !== active || nativeEvent.actionOrigin === "user") {
            focus(nativeEvent.selectedScreenKey as Page);
          }
        }}>
        {items.map(({ title, symbol }) => <Tabs.Screen key={title} screenKey={title} title={title}
          ios={{
            icon: { type: "sfSymbol", name: symbol },
            selectedIcon: { type: "sfSymbol", name: symbol + ".fill" },
          }}
          specialEffects={{ repeatedTabSelection: { scrollToTop: false } }}>
          {page(title)}
        </Tabs.Screen>)}
        <Tabs.Screen screenKey="Add" title={prominentAdd ? "" : "Add"} preventNativeSelection
          tabBarItemAccessibilityLabel="Log a transaction" ios={{ icon: { type: "sfSymbol", name: "plus" } }} />
      </Tabs.Host>
      {actions}
    </> : <>
      <View style={{ flex: 1 }}>
        {items.map(({ title }) => <View key={title} style={{ flex: 1, display: title === active ? "flex" : "none" }}>
          {page(title)}
        </View>)}
        {actions}
      </View>
      <View accessibilityRole="tablist" style={[s.row, { padding: 6, backgroundColor: c.surface, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
        {items.map(({ title, icon: Icon }) => {
          const selected = title === active;
          return <Pressable key={title} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => focus(title)}
            android_ripple={{ color: c.soft }} style={{ flex: 1, alignItems: "center", minHeight: 58, justifyContent: "center", gap: 4 }}>
            <View style={{ paddingHorizontal: 20, paddingVertical: 4, borderRadius: 30, backgroundColor: selected ? c.soft : undefined }}>
              <Icon color={selected ? c.accent : c.muted} size={22} />
            </View>
            <Txt style={{ fontSize: 13, color: selected ? c.accent : c.muted, fontWeight: "600" }}>{title}</Txt>
          </Pressable>;
        })}
        <IconButton label="Log a transaction" onPress={add} style={{ width: 54, height: 54 }}>
          <Plus size={26} color={c.ink} />
        </IconButton>
      </View>
    </>}
  </SafeAreaView>;
}

export function Sheet({ close, children, busy = false, title }: { close: () => void; children: ReactNode; busy?: boolean; title?: string }) {
  const { c, s, reduceMotion } = useTheme();
  const inset = useSafeAreaInsets();
  return <Modal visible presentationStyle="pageSheet" allowSwipeDismissal={!busy}
    onRequestClose={close} animationType={reduceMotion ? "none" : "slide"}>
    <View accessibilityViewIsModal onAccessibilityEscape={close} style={{ flex: 1, backgroundColor: c.bg, paddingTop: ios ? 8 : inset.top }}>
      {ios && <View style={{ height: 5, borderRadius: 3, backgroundColor: c.faint, opacity: 0.5, width: 38, alignSelf: "center" }} />}
      <View style={[s.row, { gap: 8, justifyContent: "flex-end", paddingHorizontal: 16, paddingVertical: 8 }]}>
        {!!title && <Txt style={[s.title, { flex: 1 }]}>{title}</Txt>}
        <IconButton label="Close" onPress={close} disabled={busy}
          style={{ backgroundColor: c.surface }}><X color={c.ink} size={20} /></IconButton>
      </View>
      <ScrollView keyboardDismissMode={ios ? "interactive" : "on-drag"} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: inset.bottom + 24, gap: 16 }}>
        {children}
      </ScrollView>
    </View>
  </Modal>;
}
