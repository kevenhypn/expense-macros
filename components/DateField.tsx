import { useState } from "react";
import { Keyboard, Platform, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { CalendarDays } from "lucide-react-native";
import { dateLabel, isoDate, localDate } from "../lib/budget";
import { Action, Txt, useTheme } from "./ui";

export function DateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { c, s, scheme } = useTheme();
  const [visible, setVisible] = useState(false);
  const ios = Platform.OS === "ios";
  return <View style={[s.between, s.formRow, { flexWrap: "wrap" }]}>
    <Txt style={s.label}>Date</Txt>
    {!ios && <Action tone="soft" label={`Change date, ${dateLabel(value, { dateStyle: "medium" })}`}
      onPress={() => { Keyboard.dismiss(); setVisible(true); }}>
      <CalendarDays size={17} color={c.accent} />
      <Txt style={[s.label, { color: c.accent }]}>{dateLabel(value, { dateStyle: "medium" })}</Txt>
    </Action>}
    {(ios || visible) && <DateTimePicker value={localDate(value)} maximumDate={localDate(isoDate())}
      mode="date" display={ios ? "compact" : "default"} themeVariant={scheme} accentColor={c.accent}
      onDismiss={() => setVisible(false)}
      onValueChange={(_, date) => {
        if (!ios) setVisible(false);
        onChange(isoDate(date));
      }} />}
  </View>;
}
