// import "react-native-gesture-handler"; // keep if you added swipe
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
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

// If you use Swipeable rows, keep your Swipeable imports & wrappers.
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
        edges={["top", "bottom"]}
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
      style={[styles.container, { justifyContent: "center" }]}
      edges={["top", "bottom"]}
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
  const [activeIdx, setActiveIdx] = useState<number>(todayIdx); // can navigate to completed days

  // Base month shown in the calendar (defaults to today's month)
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth()); // 0..11
  const [showConfetti, setShowConfetti] = useState(false);
  useEffect(() => {
    setActiveIdx(todayIdx);
  }, [data.startDateISO]); // if start date changes, reset view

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
    // e.g., "3:12 PM" (local)
    return d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  };
  // const onSaveRow = async (i: number) => {
  //   const nowISO = new Date().toISOString();
  //   // update local UI first
  //   const updated = sets.map((s) =>
  //     s.index === i ? { ...s, editing: false, savedAtISO: nowISO } : s
  //   );
  //   setSets(updated);

  //   // persist
  //   const list = updated.map((s) => ({
  //     value: s.value,
  //     savedAtISO: s.savedAtISO,
  //   }));
  //   const next: SavedData = {
  //     ...data,
  //     setsByDay: { ...data.setsByDay, [activeIdx]: list },
  //   };
  //   await save(next);
  //   setData(next);
  // };
  const onSaveRow = async (i: number) => {
    const nowISO = new Date().toISOString();

    // Update local UI first
    const updated = sets.map((s) =>
      s.index === i ? { ...s, editing: false, savedAtISO: nowISO } : s
    );
    setSets(updated);

    // Persist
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

    // ---- Confetti trigger (after save) ----
    if (!isRest) {
      const newCompleted = list.reduce((acc, s) => acc + (s.value ?? 0), 0);
      const newRemaining = Math.max(0, target - newCompleted);

      // Only pop if we *just* hit zero (you can also store a ref to previous remaining if needed)
      if (newRemaining === 0) {
        setShowConfetti(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  };
  const onAddSet = () => {
    if (disableInputs) return;
    setSets((s) => [
      ...s,
      { id: `${s.length}`, index: s.length, value: 0, editing: false },
    ]); // no timestamp yet
  };

  const onDeleteSet = async (i: number) => {
    if (disableInputs) return;
    let nextSets = sets.filter((r) => r.index !== i);
    if (nextSets.length === 0) {
      nextSets = [{ id: "0", index: 0, value: 0, editing: false }]; // no timestamp until saved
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

  // ---- Calendar & Start date state ----
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tempDate, setTempDate] = useState(new Date(data.startDateISO));

  const openCalendar = () => {
    const t = new Date(); // you could also base this on activeIdx
    setCalYear(t.getFullYear());
    setCalMonth(t.getMonth());
    setCalendarOpen(true);
  };

  const gotoPrevMonth = () => {
    const m = calMonth - 1;
    if (m < 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth(m);
    }
  };
  const gotoNextMonth = () => {
    const m = calMonth + 1;
    if (m > 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth(m);
    }
  };

  const monthDays = getMonthMatrix(calYear, calMonth, 0); // Sunday-start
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
  ) : remaining === 0 ? (
    <Text style={styles.congrats}>
      🎉 Congrats! Come back tomorrow for your next challenge.
    </Text>
  ) : (
    <Text style={styles.remaining}>Remaining today: {remaining}</Text>
  );

  // A day is "completed" if rest day (0) OR sum >= target.
  const isDayCompleted = (idx: number): boolean => {
    const p = MY_AWESOME_LIFE_30[idx];
    if (p.isRest) return true;
    const arr = data.setsByDay[idx] ?? [];
    const sum = arr.reduce((acc, s) => acc + (s?.value ?? 0), 0);
    return sum >= p.reps;
  };

  // Changing start date with remap:
  const commitNewStartDate = async (newDate: Date) => {
    const newISO = newDate.toISOString();
    const remapped = remapSetsByDay(data.setsByDay, data.startDateISO, newISO);
    const next: SavedData = { startDateISO: newISO, setsByDay: remapped };
    await save(next);
    setData(next);
    setActiveIdx(dayIndexFrom(newISO)); // jump to new today
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {/* Top controls */}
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

      {/* Your existing list rendering. If you wrapped rows with Swipeable, keep that. */}
      {isRest ? (
        // REST DAY: only footer
        <View style={{ flex: 1, width: "100%", justifyContent: "center" }}>
          <View style={{ paddingTop: 16 }}>
            {footer}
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
      ) : (
        <FlatList
          data={sets}
          keyExtractor={(item) => item.id}
          style={{ flex: 2, width: "100%", marginTop: 25 }}
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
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
                    keyboardType="number-pad"
                    value={item.value === 0 ? "" : String(item.value)}
                    onChangeText={(t) => onChangeValue(item.index, t)}
                    autoFocus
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
                  {/* If you use swipe actions, you can hide these inline buttons */}
                  <Pressable
                    style={[
                      styles.iconBtn,
                      disableInputs && styles.btnDisabled,
                    ]}
                    onPress={() => onToggleEdit(item.index)}
                    disabled={disableInputs}
                    accessibilityLabel="Edit set"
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
                    accessibilityLabel="Delete set"
                  >
                    <Feather name="trash-2" size={20} color="#c0392b" />
                  </Pressable>
                </>
              )}
              <View
                style={{ position: "absolute", left: 12, right: 12, bottom: 8 }}
              >
                {!!item.savedAtISO && (
                  <Text style={styles.timestamp}>
                    completed at {fmtTime(item.savedAtISO)}
                  </Text>
                )}
              </View>
            </View>
          )}
          ListFooterComponent={
            <View style={{ paddingTop: 16 }}>
              {footer}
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
              <StatusBar style="auto" />
            </View>
          }
        />
      )}

      {/* Calendar modal */}
      <Modal
        visible={calendarOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {/* Header: month + year, prev/next arrows */}
            <View style={styles.calHeader}>
              <Pressable style={styles.navBtn} onPress={gotoPrevMonth}>
                <Text style={styles.navText}>‹</Text>
              </Pressable>
              <Text style={styles.calTitle}>
                {new Date(calYear, calMonth, 1).toLocaleString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </Text>
              <Pressable style={styles.navBtn} onPress={gotoNextMonth}>
                <Text style={styles.navText}>›</Text>
              </Pressable>
            </View>

            {/* Weekday labels */}
            <View style={styles.weekHeader}>
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <Text key={d} style={styles.weekHeaderCell}>
                  {d}
                </Text>
              ))}
            </View>

            {/* 6x7 grid */}
            <View style={styles.monthGrid}>
              {monthDays.map((dateObj, i) => {
                const dYear = dateObj.getFullYear();
                const dMonth = dateObj.getMonth();
                const dDate = dateObj.getDate();
                const inThisMonth = dMonth === calMonth;

                // map actual calendar date -> challenge index
                const idxForDate = challengeIndexForDate(
                  data.startDateISO,
                  new Date(dYear, dMonth, dDate)
                );
                const inChallenge = idxForDate >= 0 && idxForDate <= 29;

                // status: is this specific date today?
                const isToday = (() => {
                  const now = new Date();
                  return (
                    dYear === now.getFullYear() &&
                    dMonth === now.getMonth() &&
                    dDate === now.getDate()
                  );
                })();

                // completed?
                let done = false;
                let restDay = false;
                if (inChallenge) {
                  const p = MY_AWESOME_LIFE_30[idxForDate];
                  restDay = p.isRest;
                  const arr = data.setsByDay[idxForDate] ?? [];
                  const sum = arr.reduce((acc, s) => acc + (s?.value ?? 0), 0);
                  done = restDay || sum >= p.reps;
                }

                // Decide styles
                const cellStyles = [
                  styles.monthCell,
                  !inThisMonth && styles.monthCellFaded,
                  isToday && styles.dayToday,
                  inChallenge && (done ? styles.dayDone : styles.dayActive),
                  inChallenge && restDay && styles.dayRest,
                ];

                const onPressCell = () => {
                  if (!inChallenge) return; // lock out dates outside 30-day window
                  // allow any date inside the 30-day window;
                  // if you want to restrict to completed days + today only, add that condition here
                  setActiveIdx(idxForDate);
                  setCalendarOpen(false);
                };

                return (
                  <Pressable key={i} style={cellStyles} onPress={onPressCell}>
                    <Text style={styles.monthCellText}>{dDate}</Text>
                    {inChallenge && (
                      <Text style={styles.miniHint}>
                        {MY_AWESOME_LIFE_30[idxForDate].isRest
                          ? "REST"
                          : MY_AWESOME_LIFE_30[idxForDate].reps}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>

            <View
              style={{
                flexDirection: "row",
                gap: 12,
                justifyContent: "flex-end",
                marginTop: 12,
              }}
            >
              <Pressable
                style={styles.smallBtn}
                onPress={() => setCalendarOpen(false)}
              >
                <Text style={styles.smallBtnText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.pickerModalBackdrop}>
          {/* Bottom sheet-style card */}
          <View style={styles.pickerCard}>
            {Platform.OS === "ios" ? (
              <>
                <DateTimePicker
                  value={new Date(data.startDateISO)}
                  mode="date"
                  display="inline"
                  onChange={(_, d) => {
                    if (!d) return;
                    setTempDate(d); // choose date, confirm below
                  }}
                />
                <View style={styles.pickerActions}>
                  <Pressable
                    style={styles.smallBtn}
                    onPress={() => setPickerOpen(false)}
                  >
                    <Text style={styles.smallBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.smallBtn, { backgroundColor: "#22a447" }]}
                    onPress={async () => {
                      await commitNewStartDate(tempDate);
                      setPickerOpen(false);
                    }}
                  >
                    <Text style={[styles.smallBtnText, { color: "white" }]}>
                      Set start date
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              // ANDROID: native spinner/dialog fires immediately
              <DateTimePicker
                value={new Date(data.startDateISO)}
                mode="date"
                display="default"
                onChange={async (_, d) => {
                  // User canceled → d is undefined
                  if (!d) {
                    setPickerOpen(false);
                    return;
                  }
                  await commitNewStartDate(d);
                  setPickerOpen(false);
                }}
              />
            )}
          </View>
        </View>
      </Modal>
      <View style={styles.stickyControls}>
        <Pressable style={styles.bigBtn} onPress={openCalendar}>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "100%",
    marginBottom: 8,
  },
  pickerModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  pickerCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  pickerActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    // marginBottom: 12,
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
    // borderWidth: 1,
    // borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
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
  editIcon: { fontSize: 16 },
  deleteIcon: { fontSize: 16, color: "#c0392b" },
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
  smallBtn: {
    backgroundColor: "#eee",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
  },
  smallBtnText: { fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: { backgroundColor: "white", borderRadius: 12, padding: 16 },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  dayCell: {
    width: "12.5%",
    aspectRatio: 1, // 8 cells per row (fits 30 nicely across 4 rows)
    marginVertical: 6,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#e5e5e5",
    backgroundColor: "#fafafa",
  },
  dayRest: { backgroundColor: "#1999c45e" },
  dayDone: { backgroundColor: "#e7faef", borderColor: "#b8e6c9" },
  dayToday: { borderColor: "#0f6abf", borderWidth: 2 },
  dayNum: { fontWeight: "700" },
  calHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  calTitle: { fontSize: 18, fontWeight: "700" },
  navBtn: {
    backgroundColor: "#eee",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  navText: { fontSize: 18, fontWeight: "700" },

  weekHeader: { flexDirection: "row", marginBottom: 4 },
  weekHeaderCell: {
    width: `${100 / 7}%`,
    textAlign: "center",
    fontWeight: "700",
    color: "#666",
  },

  monthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },

  monthCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 8,
    marginBottom: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fafafa",
    padding: 2,
  },
  monthCellFaded: { opacity: 0.45 },

  monthCellText: { fontWeight: "700" },
  miniHint: { fontSize: 10, color: "#666" },

  dayActive: { backgroundColor: "#f6fbff", borderColor: "#cfe8ff" },

  // iOS date picker action bar
  pickerBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 12,
    backgroundColor: "rgba(255,255,255,0.9)",
    flexDirection: "row",
    justifyContent: "space-between",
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
    color: "white",
  },
});
