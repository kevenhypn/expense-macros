import { ArrowDownLeft, Car, Clapperboard, Ellipsis, HeartPulse, ShoppingCart, PiggyBank, ReceiptText, ShoppingBag, Utensils } from "lucide-react-native";

export const lightCategories = {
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
