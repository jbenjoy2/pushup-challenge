// import "react-native-gesture-handler"; // keep if you added swipe
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  Alert,
  Modal,
  Platform,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { SafeAreaView } from "react-native-safe-area-context";
import { MY_AWESOME_LIFE_30 } from "./src/challenge";
import { load, save, reset, SavedData, remapSetsByDay } from "./src/storage";
import {
  challengeIndexForDate,
  dayIndexFrom,
  getMonthMatrix,
} from "./src/date";
import { StatusBar } from "expo-status-bar";
import { Feather } from "@expo/vector-icons";
import ConfettiCannon from "react-native-confetti-cannon";
import * as Haptics from "expo-haptics";
import { KeyboardAwareFlatList } from "react-native-keyboard-aware-scroll-view";

type SetItem = {
  id: string;
  index: number;
  value: number;
  editing?: boolean;
  savedAtISO?: string;
};

export default function App() {
  const [data, setData] = useState<SavedData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setData(await load());
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.center, { backgroundColor: "#000" }]}
        edges={["top", "left", "right", "bottom"]}
      >
        <Text>Loading…</Text>
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <Intro
        onStart={async () => {
          const startDateISO = new Date().toISOString();
          const fresh: SavedData = { startDateISO, setsByDay: {} };
          await save(fresh);
          setData(fresh);
        }}
      />
    );
  }

  return <Challenge data={data} setData={setData} />;
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <SafeAreaView
      style={[
        styles.container,
        { justifyContent: "center", alignItems: "center" },
      ]}
      edges={["top", "left", "right", "bottom"]}
    >
      <Text style={styles.title}>My Awesome Life 30 — Push-Up Challenge</Text>
      <Text style={styles.paragraph}>
        Follow a 30-day plan that starts small and builds to a big finish. Rest
        days included. When you tap <Text style={styles.bold}>Start</Text>,
        today becomes Day 1.
      </Text>
      <Pressable style={styles.primaryBtn} onPress={onStart}>
        <Text style={styles.btnText}>Start</Text>
      </Pressable>
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

function Challenge({
  data,
  setData,
}: {
  data: SavedData;
  setData: (d: SavedData) => void;
}) {
  const todayIdx = dayIndexFrom(data.startDateISO);
  const [activeIdx, setActiveIdx] = useState<number>(todayIdx);

  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [showConfetti, setShowConfetti] = useState(false);
  const [showCongrats, setShowCongrats] = useState(true);

  useEffect(() => {
    setActiveIdx(todayIdx);
  }, [data.startDateISO]);

  const plan = MY_AWESOME_LIFE_30[activeIdx];
  const isRest = plan.isRest;
  const target = plan.reps;

  const todaysSets = data.setsByDay[activeIdx] ?? [];
  const completed = todaysSets.reduce((a, b) => a + b.value, 0);
  const remaining = Math.max(0, target - completed);

  const [sets, setSets] = useState<SetItem[]>(
    (todaysSets.length ? todaysSets : [{ value: 0 }]).map((s, i) => ({
      id: `${i}`,
      index: i,
      value: s.value ?? 0,
      editing: false,
      savedAtISO: s.savedAtISO,
    }))
  );

  useEffect(() => {
    const ts = data.setsByDay[activeIdx] ?? [];
    const base = ts.length ? ts : [{ value: 0 }];
    setSets(
      base.map((s, i) => ({
        id: `${i}`,
        index: i,
        value: s.value ?? 0,
        editing: false,
        savedAtISO: s.savedAtISO,
      }))
    );
  }, [activeIdx, data.setsByDay]);

  const disableInputs = isRest || remaining === 0;
  const onToggleEdit = (i: number) => {
    if (disableInputs) return;
    setSets((s) =>
      s.map((r) => (r.index === i ? { ...r, editing: !r.editing } : r))
    );
  };
  const onChangeValue = (i: number, text: string) => {
    if (disableInputs) return;
    const cleaned = text.replace(/[^\d]/g, "");
    const num = cleaned === "" ? 0 : Math.min(9999, parseInt(cleaned, 10));
    setSets((s) => s.map((r) => (r.index === i ? { ...r, value: num } : r)));
  };

  const fmtTime = (iso?: string) => {
    if (!iso) return null;
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const onSaveRow = async (i: number) => {
    const nowISO = new Date().toISOString();
    const updated = sets.map((s) =>
      s.index === i ? { ...s, editing: false, savedAtISO: nowISO } : s
    );
    setSets(updated);

    const list = updated.map((s) => ({
      value: s.value,
      savedAtISO: s.savedAtISO,
    }));
    const next: SavedData = {
      ...data,
      setsByDay: { ...data.setsByDay, [activeIdx]: list },
    };
    await save(next);
    setData(next);

    if (!isRest) {
      const newCompleted = list.reduce((acc, s) => acc + (s.value ?? 0), 0);
      const newRemaining = Math.max(0, target - newCompleted);
      if (newRemaining === 0) {
        setShowConfetti(true);
        setShowCongrats(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  };

  const onAddSet = () => {
    if (disableInputs) return;
    setSets((s) => [
      ...s,
      { id: `${s.length}`, index: s.length, value: 0, editing: true },
    ]);
  };

  const onDeleteSet = async (i: number) => {
    if (disableInputs) return;
    let nextSets = sets.filter((r) => r.index !== i);
    if (nextSets.length === 0) {
      nextSets = [{ id: "0", index: 0, value: 0, editing: false }];
    }
    nextSets = nextSets.map((r, idx) => ({
      ...r,
      id: String(idx),
      index: idx,
    }));

    setSets(nextSets);
    const list = nextSets.map((s) => ({
      value: s.value,
      savedAtISO: s.savedAtISO,
    }));
    const next: SavedData = {
      ...data,
      setsByDay: { ...data.setsByDay, [activeIdx]: list },
    };
    await save(next);
    setData(next);
  };

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tempDate, setTempDate] = useState(new Date(data.startDateISO));

  const monthDays = getMonthMatrix(calYear, calMonth, 0);
  const dayDate = new Date(data.startDateISO);
  dayDate.setDate(dayDate.getDate() + activeIdx);
  const formattedDate = dayDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const headerTitle = isRest
    ? `Day ${plan.day} — REST`
    : `Day ${plan.day} — ${formattedDate} — ${target} total`;
  const footer = isRest ? (
    <Text style={styles.rest}>Rest day! No push-ups today.</Text>
  ) : (
    <Text style={styles.remaining}>Remaining today: {remaining}</Text>
  );
  useEffect(() => {
    if (!isRest && remaining === 0) {
      setShowCongrats(true);
    } else {
      setShowCongrats(false); // hide if not finished
    }
  }, [activeIdx, remaining, isRest]);

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "left", "right", "bottom"]}
    >
      <Text style={[styles.title, { textAlign: "center" }]}>{headerTitle}</Text>
      {!isRest && (
        <Text style={[styles.title, { textAlign: "center" }]}>
          {remaining} Remaining
        </Text>
      )}
      {!isRest && (
        <Text style={styles.subtle}>
          Counts only change after you tap <Text style={styles.bold}>Save</Text>
          .
        </Text>
      )}

      {isRest ? (
        <View style={{ flex: 1, width: "100%", justifyContent: "center" }}>
          {footer}
        </View>
      ) : (
        <View style={{ flex: 1, width: "100%" }}>
          <KeyboardAwareFlatList
            data={sets}
            keyExtractor={(item) => item.id}
            style={{ flex: 1, marginTop: 25 }}
            contentContainerStyle={{ paddingBottom: 24 }}
            enableOnAndroid={true}
            extraScrollHeight={60}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <View style={styles.rowWrap}>
                <View style={[styles.row, disableInputs && styles.rowDisabled]}>
                  <Text style={styles.rowLabel}>Set {item.index + 1}</Text>

                  {item.editing ? (
                    <>
                      <TextInput
                        style={[
                          styles.input,
                          disableInputs && styles.inputDisabled,
                        ]}
                        editable={!disableInputs}
                        keyboardType={
                          Platform.OS === "ios" ? "number-pad" : "numeric"
                        }
                        value={item.value === 0 ? "" : String(item.value)}
                        onChangeText={(t) => onChangeValue(item.index, t)}
                        autoFocus
                        returnKeyType="done"
                        onSubmitEditing={() => onSaveRow(item.index)}
                      />
                      <Pressable
                        style={[
                          styles.saveBtn,
                          disableInputs && styles.btnDisabled,
                        ]}
                        onPress={() => onSaveRow(item.index)}
                        disabled={disableInputs}
                      >
                        <Text style={styles.btnText}>Save</Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Text style={styles.count}>{item.value}</Text>
                      <Pressable
                        style={[
                          styles.iconBtn,
                          disableInputs && styles.btnDisabled,
                        ]}
                        onPress={() => onToggleEdit(item.index)}
                        disabled={disableInputs}
                      >
                        <Feather name="edit-2" size={20} color="#333" />
                      </Pressable>
                      <Pressable
                        style={[
                          styles.iconBtnDanger,
                          disableInputs && styles.btnDisabled,
                        ]}
                        onPress={() => onDeleteSet(item.index)}
                        disabled={disableInputs}
                      >
                        <Feather name="trash-2" size={20} color="#c0392b" />
                      </Pressable>
                    </>
                  )}
                </View>

                {/* ✅ Timestamp BELOW the row */}
                {!!item.savedAtISO && (
                  <Text style={styles.timestamp}>
                    completed at {fmtTime(item.savedAtISO)}
                  </Text>
                )}
              </View>
            )}
            ListFooterComponent={
              <View style={{ paddingTop: 16 }}>{footer}</View>
            }
          />

          {/* ✅ Buttons moved OUTSIDE FlatList */}
          <View style={{ marginTop: 12 }}>
            {!isRest && (
              <Pressable
                style={[
                  styles.secondaryBtn,
                  disableInputs && styles.btnDisabled,
                ]}
                onPress={onAddSet}
                disabled={disableInputs}
              >
                <Text style={styles.btnText}>Add set</Text>
              </Pressable>
            )}

            <Pressable
              style={[styles.linkBtn]}
              onPress={() => {
                Alert.alert(
                  "Reset challenge?",
                  "This clears your start date and all logged sets.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Reset",
                      style: "destructive",
                      onPress: async () => {
                        await reset();
                        Alert.alert(
                          "Reset complete",
                          "Reload the app to start again."
                        );
                      },
                    },
                  ]
                );
              }}
            >
              <Text style={styles.linkText}>Reset</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* sticky controls at bottom remain unchanged */}
      <View style={styles.stickyControls}>
        <Pressable style={styles.bigBtn} onPress={() => setCalendarOpen(true)}>
          <Text style={styles.bigBtnText}>Calendar</Text>
        </Pressable>
        <Pressable style={styles.bigBtn} onPress={() => setPickerOpen(true)}>
          <Text style={styles.bigBtnText}>Start date</Text>
        </Pressable>
      </View>

      {showConfetti && (
        <ConfettiCannon
          count={120}
          origin={{ x: 0, y: 0 }}
          fadeOut
          explosionSpeed={450}
          fallSpeed={2500}
          onAnimationEnd={() => setShowConfetti(false)}
          autoStart
        />
      )}
      {showCongrats && (
        <View style={styles.overlay}>
          <View style={styles.popup}>
            <Text style={styles.popupText}>
              🎉 Congrats! You finished today!
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => setShowCongrats(false)}
            >
              <Text style={styles.btnText}>OK</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: "#000",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // no solid bg; let the sets show through
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  rowWrap: {
    width: "100%",
    marginBottom: 12, // spacing between items
  },
  popup: {
    backgroundColor: "rgba(0,0,0,0.35)", // ← translucent white
    padding: 24,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "80%",
    // a little elevation so it stands off the blurred content
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  popupText: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 16,
    textAlign: "center",
    color: "#fff",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    color: "red",
  },
  paragraph: {
    fontSize: 16,
    color: "#444",
    marginBottom: 20,
    textAlign: "center",
  },
  subtle: {
    fontSize: 14,
    color: "#666",
    marginBottom: 10,
    textAlign: "center",
  },
  bold: { fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 0,
    gap: 12,
  },
  rowDisabled: { opacity: 0.5 },
  rowLabel: { fontSize: 16, fontWeight: "600", minWidth: 70, color: "green" },
  count: {
    fontSize: 18,
    fontWeight: "700",
    marginLeft: "auto",
    marginRight: 10,
    color: "#fefefe",
  },
  input: {
    flex: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    color: "#fefefe",
  },
  inputDisabled: { backgroundColor: "#f3f3f3" },
  primaryBtn: {
    backgroundColor: "#22a447",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    alignSelf: "center",
  },
  secondaryBtn: {
    backgroundColor: "#0f6abf",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    alignSelf: "center",
    marginTop: 12,
  },
  iconBtn: {
    backgroundColor: "#eee",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  saveBtn: {
    backgroundColor: "#22a447",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    marginLeft: 8,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "white", fontWeight: "700" },
  iconBtnDanger: {
    backgroundColor: "#fbe9e9",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  remaining: { textAlign: "center", fontSize: 16, fontWeight: "600" },
  rest: { textAlign: "center", fontSize: 16, fontWeight: "600", color: "#666" },
  congrats: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: "#22a447",
  },
  linkBtn: { alignSelf: "center", marginTop: 12, padding: 6 },
  linkText: { color: "#888", textDecorationLine: "underline" },
  bigBtn: {
    backgroundColor: "white",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 10,
    minWidth: 140,
    alignItems: "center",
  },
  bigBtnText: {
    color: "#0f6abf",
    fontWeight: "700",
    fontSize: 16,
  },
  timestamp: {
    fontSize: 12,
    color: "#aaa",
    marginTop: 0,
    paddingHorizontal: 12,
  },
  stickyControls: {
    position: "absolute",
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
});
