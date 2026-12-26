/**
 * MADE-UP PLACEHOLDER TIMETABLE. None of these times are verified.
 * 15816 is the demo's original train (its times are placeholders too). Every
 * other train is fictional on purpose so nobody mistakes it for a real service.
 */
import { WEEKDAYS, type Weekday } from "./dates";

export type SampleTrain = {
  no: string;
  name: string;
  from: string;
  to: string;
  dep: string; // HH:MM
  depDay: number; // days after the train's start date
  arr: string; // HH:MM
  arrDay: number; // days after the train's start date
  runDays: readonly Weekday[]; // days the train starts from its origin
  delayMin: number;
};

const DAILY = WEEKDAYS;

const train = (
  no: string,
  name: string,
  from: string,
  to: string,
  dep: string,
  arr: string,
  extra: Partial<SampleTrain> = {},
): SampleTrain => ({
  no, name, from, to, dep, arr,
  depDay: 0,
  arrDay: 0,
  runDays: DAILY,
  delayMin: 0,
  ...extra,
});

export const ORIGINAL_NO = "15816";

export const SAMPLE_TRAINS: SampleTrain[] = [
  train(ORIGINAL_NO, "Dekargaon–Guwahati Intercity", "ULG", "GHY", "07:00", "09:45"),

  // Direct
  train("S-101", "Sample Passenger A", "ULG", "GHY", "09:40", "12:55"),
  train("S-102", "Sample Express B", "ULG", "KYQ", "13:15", "16:05"),
  train("S-103", "Sample Night Mail C", "ULG", "GHY", "22:40", "01:50", { arrDay: 1 }),
  train("S-104", "Sample Weekday Local D", "ULG", "GHY", "17:20", "20:35", {
    runDays: ["mon", "tue", "wed", "thu", "fri"],
  }),

  // To Rangiya
  train("S-201", "Sample Local E", "ULG", "RNY", "09:45", "11:00"),
  train("S-202", "Sample Local F", "ULG", "RNY", "11:30", "12:45", { delayMin: 10 }),

  // From Rangiya
  train("S-301", "Sample Shuttle G", "RNY", "GHY", "11:40", "12:40", { delayMin: 5 }),
  train("S-302", "Sample Shuttle H", "RNY", "KYQ", "13:35", "14:35"),
  // Started from its origin the previous day.
  train("S-303", "Sample Long Distance I", "RNY", "GHY", "15:00", "16:10", {
    depDay: 1,
    arrDay: 1,
    runDays: ["mon", "wed", "fri"],
  }),
];
